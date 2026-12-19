/**
 * Test : « À valider pour vous » du tableau de bord web. Il reste les étapes
 * de ma partie que je n'ai pas encore relues, et rien quand tout est relu.
 */

import { describe, expect, it } from '@jest/globals';

import type { SharedProcess } from '@/backend/shared';
import { statusChip } from '@/components/web/ocean-dashboard';
import { remainingSteps } from '@/data/pending-parts';
import type { Process } from '@/domain';

const process = {
  id: 'partage-1',
  name: 'Demande d’achat',
  steps: [
    { id: 'a', kind: 'task', title: 'Exprimer le besoin', actor: 'Demandeur' },
    { id: 'b', kind: 'task', title: 'Comparer trois devis', actor: 'Achats' },
    { id: 'c', kind: 'task', title: 'Passer la commande', actor: 'Achats' },
  ],
  links: [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'c' },
  ],
} as unknown as Process;

const shared: SharedProcess = {
  process,
  cloudId: 'srv-1',
  actor: 'Achats',
  ownerName: 'Inès Martin',
  updatedAt: '2026-12-16T09:00:00.000Z',
};

describe('Tableau de bord web', () => {
  it('garde les étapes de ma partie pas encore relues', () => {
    expect(remainingSteps(shared, []).map((step) => step.id)).toEqual(['b', 'c']);
    expect(remainingSteps(shared, [{ stepId: 'b', status: 'valide', comment: null }]).map((s) => s.id)).toEqual(['c']);
  });

  it('ne garde rien quand toute ma partie est relue', () => {
    const reviews = [
      { stepId: 'b', status: 'valide' as const, comment: null },
      { stepId: 'c', status: 'a_revoir' as const, comment: 'Ajouter le bon de commande' },
    ];
    expect(remainingSteps(shared, reviews)).toEqual([]);
  });

  it('colore l’état d’un process du projet comme la maquette', () => {
    expect(statusChip('a_revoir')).toBe('chip w');
    expect(statusChip('valide')).toBe('chip o');
    expect(statusChip('en_relecture')).toBe('chip n');
  });
});
