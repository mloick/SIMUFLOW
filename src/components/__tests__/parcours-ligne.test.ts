import { describe, expect, it } from '@jest/globals';

import { firstRoute, onlyCase, shortTitle } from '@/components/web/parcours-line';
import type { Process } from '@/domain';

const process: Process = {
  id: 'p',
  name: 'Rubrique',
  steps: [
    { id: 's', title: 'Formulaire envoyé', kind: 'start' },
    { id: 'c', title: 'Quelle situation ?', kind: 'decision', shape: 'rounded' },
    { id: 'a1', title: 'Task 1 : Fournir le PV (OLA 1 : 3 JO)', kind: 'task' },
    { id: 'a2', title: 'Réponse dans l’OLA ?', kind: 'decision' },
    { id: 'b1', title: 'Task 1 : Corriger la facture', kind: 'task' },
    { id: 'f', title: 'Ticket clôturé', kind: 'end' },
  ],
  links: [
    { id: 'l1', from: 's', to: 'c' },
    { id: 'la', from: 'c', to: 'a1', label: 'PV de livraison' },
    { id: 'lb', from: 'c', to: 'b1', label: 'Facture' },
    { id: 'l2', from: 'a1', to: 'a2' },
    { id: 'l3', from: 'a2', to: 'f', label: 'Oui' },
    { id: 'l4', from: 'a2', to: 'a1', label: 'Non' },
    { id: 'l5', from: 'b1', to: 'f' },
  ],
} as Process;

describe('Parcours complet en ligne', () => {
  it('trouve le premier aiguillage et ses cas', () => {
    const route = firstRoute(process);
    expect(route?.step.id).toBe('c');
    expect(route?.links.map((link) => link.label)).toEqual(['PV de livraison', 'Facture']);
  });

  it('une décision Oui / Non n’est pas un aiguillage', () => {
    const noRoute = { ...process, links: process.links.filter((link) => link.id !== 'lb') } as Process;
    expect(firstRoute(noRoute)).toBeNull();
  });

  it('garde seulement le cas choisi', () => {
    const one = onlyCase(process, 'c', 'lb');
    expect(one.steps.map((step) => step.id)).toEqual(['s', 'c', 'b1', 'f']);
    expect(one.links.map((link) => link.id)).toEqual(['l1', 'lb', 'l5']);
  });

  it('raccourcit les titres', () => {
    expect(shortTitle('Task 1 : Fournir le PV (OLA 1 : 3 JO)')).toBe('Task 1');
    expect(shortTitle('Ticket créé et attribué au propriétaire (SLA 5 JO)')).toBe('Ticket créé et attribué au propri…');
    expect(shortTitle('Ticket clôturé')).toBe('Ticket clôturé');
  });
});
