/**
 * Test : la carte du « Parcours complet » (version web) montre tout le
 * workflow, avec ses décisions, ses aiguillages et ses parallèles, sans les
 * confondre.
 */

import { describe, expect, it } from '@jest/globals';

import { buildParcoursMap, stepsAtLevel, type MapNode } from '@/components/web/parcours-map';
import type { Process, StepKind } from '@/domain';

function process(steps: [string, StepKind][], links: [string, string, string?][]): Process {
  return {
    id: 'p',
    name: 'Exemple',
    steps: steps.map(([id, kind]) => ({ id, kind, title: id })),
    links: links.map(([from, to, label], i) => ({
      id: `l${i}`,
      from,
      to,
      label,
    })),
  };
}

const forks = (nodes: MapNode[]) => nodes.filter((node) => node.type === 'fork');

describe('Carte du parcours complet', () => {
  it('déroule un process simple sans embranchement', () => {
    const map = buildParcoursMap(
      process(
        [
          ['debut', 'start'],
          ['A', 'task'],
          ['B', 'task'],
          ['fin', 'end'],
        ],
        [
          ['debut', 'A'],
          ['A', 'B'],
          ['B', 'fin'],
        ],
      ),
    );
    expect(map.nodes.map((node) => node.type)).toEqual(['step', 'step', 'end']);
    expect(map.levels).toBe(3);
    expect(map.stepCount).toBe(2);
  });

  it('montre les deux branches d’une décision, puis l’étape où elles se rejoignent', () => {
    const map = buildParcoursMap(
      process(
        [
          ['debut', 'start'],
          ['D', 'decision'],
          ['O', 'task'],
          ['N', 'task'],
          ['S', 'task'],
          ['fin', 'end'],
        ],
        [
          ['debut', 'D'],
          ['D', 'O', 'Oui'],
          ['D', 'N', 'Non'],
          ['O', 'S'],
          ['N', 'S'],
          ['S', 'fin'],
        ],
      ),
    );
    const [fork] = forks(map.nodes);
    expect(fork).toMatchObject({
      kind: 'decision',
      title: 'D',
      level: 1,
      joined: true,
    });
    if (fork.type !== 'fork') throw new Error();
    expect(fork.branches.map((branch) => branch.label)).toEqual(['Oui', 'Non']);
    expect(fork.branches.map((branch) => branch.nodes.map((node) => node.id))).toEqual([['O'], ['N']]);
    expect(map.nodes.at(-2)).toMatchObject({ type: 'step', id: 'S', level: 3 });
    expect(stepsAtLevel(map.nodes, 2).map((item) => `${item.branch} ${item.title}`)).toEqual(['Oui O', 'Non N']);
  });

  it('une boucle devient « revient à… »', () => {
    const map = buildParcoursMap(
      process(
        [
          ['debut', 'start'],
          ['D', 'decision'],
          ['R', 'task'],
          ['fin', 'end'],
        ],
        [
          ['debut', 'D'],
          ['D', 'fin', 'Oui'],
          ['D', 'R', 'Non'],
          ['R', 'D'],
        ],
      ),
    );
    const [fork] = forks(map.nodes);
    if (fork.type !== 'fork') throw new Error();
    expect(fork.joined).toBe(false);
    expect(fork.branches[1].nodes).toEqual([
      expect.objectContaining({ type: 'step', id: 'R' }),
      { type: 'goto', id: 'D', title: 'D', loop: true },
    ]);
  });

  it('une tâche à plusieurs sorties est un aiguillage, jamais un parallèle', () => {
    const map = buildParcoursMap(
      process(
        [
          ['debut', 'start'],
          ['INC', 'task'],
          ['G1', 'task'],
          ['G2', 'task'],
          ['fin', 'end'],
        ],
        [
          ['debut', 'INC'],
          ['INC', 'G1', 'Montant erroné'],
          ['INC', 'G2', 'Autre'],
          ['G1', 'fin'],
          ['G2', 'fin'],
        ],
      ),
      ['montant errone'],
    );
    expect(map.nodes[0]).toMatchObject({ type: 'step', id: 'INC' });
    const [fork] = forks(map.nodes);
    if (fork.type !== 'fork') throw new Error();
    expect(fork.kind).toBe('route');
    expect(fork.branches.map((branch) => branch.chosen)).toEqual([true, false]);
  });

  it('une étape rectangulaire lue comme décision reste un aiguillage', () => {
    const base = process(
      [
        ['debut', 'start'],
        ['T', 'decision'],
        ['A', 'task'],
        ['B', 'task'],
        ['fin', 'end'],
      ],
      [
        ['debut', 'T'],
        ['T', 'A', 'Cas A'],
        ['T', 'B', 'Cas B'],
        ['A', 'fin'],
        ['B', 'fin'],
      ],
    );
    base.steps[1].shape = 'rounded';
    const map = buildParcoursMap(base);
    expect(map.nodes[0]).toMatchObject({ type: 'step', id: 'T' });
    expect(forks(map.nodes)[0]).toMatchObject({ kind: 'route' });
  });

  it('le parallèle vient seulement d’une étape marquée « en parallèle », sans dessiner la jonction', () => {
    const map = buildParcoursMap(
      process(
        [
          ['debut', 'start'],
          ['P', 'parallel'],
          ['RH', 'task'],
          ['LOG', 'task'],
          ['J', 'parallel'],
          ['S', 'task'],
          ['fin', 'end'],
        ],
        [
          ['debut', 'P'],
          ['P', 'RH'],
          ['P', 'LOG'],
          ['RH', 'J'],
          ['LOG', 'J'],
          ['J', 'S'],
          ['S', 'fin'],
        ],
      ),
    );
    const [fork] = forks(map.nodes);
    expect(fork).toMatchObject({ kind: 'parallel', level: null, joined: true });
    expect(map.nodes.map((node) => node.id)).toEqual(['P', 'S', 'fin']);
    expect(stepsAtLevel(map.nodes, 1).map((item) => item.title)).toEqual(['RH', 'LOG']);
  });

  it('une décision dont une branche saute directement à la suite', () => {
    const map = buildParcoursMap(
      process(
        [
          ['debut', 'start'],
          ['D', 'decision'],
          ['X', 'task'],
          ['S', 'task'],
          ['fin', 'end'],
        ],
        [
          ['debut', 'D'],
          ['D', 'X', 'Oui'],
          ['D', 'S', 'Non'],
          ['X', 'S'],
          ['S', 'fin'],
        ],
      ),
    );
    const [fork] = forks(map.nodes);
    if (fork.type !== 'fork') throw new Error();
    expect(fork.branches.map((branch) => branch.nodes.length)).toEqual([1, 0]);
    expect(map.nodes.at(-2)).toMatchObject({ id: 'S' });
  });
});
