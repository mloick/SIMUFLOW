/**
 * Test : les projets de la version web. La colonne de chaque process (À relire,
 * Correction, Validé), les acteurs du projet et les cases de la matrice
 * process × acteur.
 */

import { describe, expect, it } from '@jest/globals';

import { columnOf, cubeOf, projectActors } from '@/components/web/ocean-projects';
import type { DashboardProcess, MemberProgress, Process } from '@/domain';

const process = {
  id: 'p',
  name: 'Expédition',
  steps: [
    { id: 'a', kind: 'task', title: 'Préparer le colis', actor: 'Préparateur' },
    { id: 'b', kind: 'task', title: 'Remettre au transporteur', actor: 'Expéditeur' },
  ],
  links: [{ from: 'a', to: 'b' }],
} as unknown as Process;

function member(actor: string, state: MemberProgress['state'], toRevise = 0): MemberProgress {
  return {
    member: { id: actor, name: `Camille ${actor}`, actor },
    total: 1,
    validated: 0,
    toRevise,
    pending: 0,
    state,
  };
}

function item(members: MemberProgress[]): DashboardProcess {
  return {
    process,
    status: 'en_relecture',
    overview: { members, steps: [], doneCount: 0, toReviseCount: 0, fullyValidated: false },
    reviewed: 0,
    expected: 2,
  };
}

describe('Projets, version web', () => {
  it('range chaque process dans sa colonne', () => {
    expect(columnOf('a_revoir')).toBe('correction');
    expect(columnOf('valide')).toBe('valide');
    expect(columnOf('en_relecture')).toBe('relire');
    expect(columnOf('pas_partage')).toBe('relire');
  });

  it('liste les acteurs du projet sans doublon', () => {
    expect(projectActors([process, process])).toEqual(['Préparateur', 'Expéditeur']);
  });

  it('remplit la matrice process × acteur', () => {
    const board = item([member('Préparateur', 'termine'), member('Expéditeur', 'en_cours', 1)]);
    expect(cubeOf(board, 'Préparateur')).toBe('ok');
    expect(cubeOf(board, 'Expéditeur')).toBe('wr');
    expect(cubeOf(board, 'Acheteur')).toBe('no');
    expect(cubeOf(item([member('Préparateur', 'en_cours')]), 'Préparateur')).toBe('rd');
    expect(cubeOf(item([]), 'Préparateur')).toBe('no');
  });
});
