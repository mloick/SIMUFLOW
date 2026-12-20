import { describe, expect, it } from '@jest/globals';

import { caseView } from '@/components/web/case-view';
import type { Process } from '@/domain';

/** Un départ, un aiguillage à 3 cas, une décision Oui / Non dans le cas A, une fin commune. */
const process: Process = {
  id: 'p',
  name: 'Rubrique',
  steps: [
    { id: 's', title: 'Remplir le formulaire', kind: 'start' },
    { id: 'c', title: 'Quelle situation ?', kind: 'decision', shape: 'rounded' },
    { id: 'a1', title: 'Task 1 du cas A', kind: 'task' },
    { id: 'a2', title: 'Réponse dans l’OLA ?', kind: 'decision' },
    { id: 'a3', title: 'Relance', kind: 'task' },
    { id: 'b1', title: 'Task 1 du cas B', kind: 'task' },
    { id: 'd1', title: 'Task 1 du cas C', kind: 'task' },
    { id: 'f', title: 'Ticket clôturé', kind: 'end' },
  ],
  links: [
    { id: 'l1', from: 's', to: 'c' },
    { id: 'la', from: 'c', to: 'a1', label: 'Cas A' },
    { id: 'lb', from: 'c', to: 'b1', label: 'Cas B' },
    { id: 'lc', from: 'c', to: 'd1', label: 'Cas C' },
    { id: 'l2', from: 'a1', to: 'a2' },
    { id: 'l3', from: 'a2', to: 'f', label: 'Oui' },
    { id: 'l4', from: 'a2', to: 'a3', label: 'Non' },
    { id: 'l5', from: 'a3', to: 'f' },
    { id: 'l6', from: 'b1', to: 'f' },
    { id: 'l7', from: 'd1', to: 'f' },
  ],
} as Process;

const ids = (p: Process) => p.steps.map((step) => step.id);

describe('Vue « Ce cas » de la simulation', () => {
  it('avant le choix : le départ et l’aiguillage seulement', () => {
    const view = caseView(process, [{ stepId: 's' }, { stepId: 'c', linkId: 'l1' }]);
    expect(ids(view.process)).toEqual(['s', 'c']);
    expect(view.waiting).toBe('c');
    expect(view.chosen).toBeNull();
  });

  it('après le choix : seulement le cas pris, avec le Oui et le Non', () => {
    const view = caseView(process, [{ stepId: 's' }, { stepId: 'c', linkId: 'l1' }, { stepId: 'a1', linkId: 'la' }]);
    expect(ids(view.process)).toEqual(['s', 'c', 'a1', 'a2', 'a3', 'f']);
    expect(view.process.links.map((link) => link.id)).not.toContain('lb');
    expect(view.chosen).toEqual({ stepId: 'c', label: 'Cas A', index: 1 });
    expect(view.waiting).toBeNull();
  });
});
