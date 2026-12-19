import { describe, expect, it } from '@jest/globals';

import { longestPath, shortestPath } from '@/domain';
import { copie, demandeMateriel } from '@/domain/exemples';

import { createSimulation } from '../engine';

const sim = () => createSimulation(demandeMateriel);

describe('simulation pas à pas', () => {
  it('commence au départ', () => {
    const s = sim();
    const state = s.start();
    expect(state.status).toBe('running');
    expect(s.current(state)?.kind).toBe('start');
    expect(state.trail[0].linkId).toBeUndefined();
  });

  it('avance par la sortie choisie et cumule les délais', () => {
    const s = sim();
    let state = s.start();
    while (state.status === 'running') state = s.step(state, s.choices(state)[0].id);
    expect(['finished', 'stuck']).toContain(state.status);
    const total = state.trail.reduce((sum, { stepId }) => sum + (s.graph.steps.get(stepId)?.duration ?? 0), 0);
    expect(state.days).toBe(total);
    expect(s.choices(state)).toEqual([]);
  });

  it('ignore une sortie qui ne part pas de l’étape courante', () => {
    const s = sim();
    const state = s.start();
    expect(s.step(state, 'inconnu')).toBe(state);
  });

  it('reprend au même endroit sur le process corrigé, avec la nouvelle étape et son délai', () => {
    let state = sim().start();
    state = sim().step(state, 'l1');
    state = sim().step(state, 'l2');
    // Corrigé pendant la simulation : une étape « Vérifier le budget » (3 jours) entre la validation et la commande.
    const corrected = {
      ...demandeMateriel,
      steps: [...demandeMateriel.steps, { id: 'budget', kind: 'task' as const, title: 'Vérifier le budget', duration: 3 }],
      links: [
        ...demandeMateriel.links.filter((link) => link.id !== 'l4'),
        { id: 'l7', from: 'commande', to: 'budget' },
        { id: 'l8', from: 'budget', to: 'livraison' },
      ],
    };
    const next = createSimulation(corrected);
    const resumed = next.resume(state);
    expect(next.current(resumed)?.id).toBe('commande');
    expect(next.choices(resumed).map((link) => link.to)).toEqual(['budget']);
    expect(next.current(next.step(resumed, 'l7'))?.title).toBe('Vérifier le budget');
  });

  it('repart du départ quand l’étape de départ a disparu', () => {
    const state = sim().step(sim().start(), 'l1');
    const other = createSimulation({
      ...demandeMateriel,
      steps: demandeMateriel.steps.map((step) => (step.id === 'demande' ? { ...step, id: 'nouvelle-demande' } : step)),
      links: demandeMateriel.links.map((link) => (link.from === 'demande' ? { ...link, from: 'nouvelle-demande' } : link)),
    });
    const resumed = other.resume(state);
    expect(resumed.trail.map((item) => item.stepId)).toEqual(['nouvelle-demande']);
  });

  it('revient en arrière, sans dépasser le départ', () => {
    const s = sim();
    const start = s.start();
    const next = s.step(start, s.choices(start)[0].id);
    expect(s.back(next).trail).toEqual(start.trail);
    expect(s.back(start)).toBe(start);
  });

  it('rejoue le cas simple et le cas complexe jusqu’à une fin', () => {
    const s = sim();
    const simple = s.replay(shortestPath(demandeMateriel)!.steps);
    const complexe = s.replay(longestPath(demandeMateriel)!.steps);
    expect(simple.status).toBe('finished');
    expect(complexe.trail.length).toBeGreaterThanOrEqual(simple.trail.length);
  });

  it('signale une impasse et un process sans départ', () => {
    const impasse = copie();
    const start = impasse.steps.find((step) => step.kind === 'start')!;
    impasse.links = impasse.links.filter((link) => link.from !== start.id);
    impasse.steps.push({ id: 'seule', kind: 'task', title: 'Seule' });
    impasse.links.push({ id: 'vers-seule', from: start.id, to: 'seule' });
    const s = createSimulation(impasse);
    expect(s.step(s.start(), 'vers-seule').status).toBe('stuck');

    expect(createSimulation({ id: 'vide', name: 'Vide', steps: [], links: [] }).start().status).toBe('no-start');
  });
});
