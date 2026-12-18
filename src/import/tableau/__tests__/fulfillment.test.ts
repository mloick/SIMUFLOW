import { describe, expect, it } from '@jest/globals';

import { fulfillmentProcess } from '../modeles/fulfillment';
import type { FormTemplate } from '../modeles/formulaire';

const form = (tasks: FormTemplate['tasks'], assignmentGroup: string | null = 'Groupe A'): FormTemplate => ({
  name: 'Mot de passe oublié',
  description: null,
  ticketType: 'Incident',
  keywords: [],
  questions: [],
  tasks,
  assignmentGroup,
  summary: null,
  warnings: [],
});

describe('fulfillmentProcess', () => {
  it('enchaîne la demande, le ticket, chaque task avec son groupe, puis la clôture', () => {
    const process = fulfillmentProcess(
      form([
        { n: 1, description: 'Triage', group: 'Groupe A', sequence: 'Sequence' },
        { n: 2, description: 'Diagnostic', group: 'Groupe B', sequence: 'Sequence' },
        { n: 3, description: null, group: 'Groupe A', sequence: null },
      ]),
      'flow',
    )!;
    expect(process.name).toBe('Mot de passe oublié');
    expect(process.source).toBe('tableau');
    expect(process.steps.map(({ kind, title, actor }) => [kind, title, actor])).toEqual([
      ['start', 'Remplir et envoyer le formulaire', 'Demandeur'],
      ['task', 'Ticket créé et attribué', 'Groupe A'],
      ['task', 'Task 1 : Triage', 'Groupe A'],
      ['task', 'Task 2 : Diagnostic', 'Groupe B'],
      ['task', 'Task 3', 'Groupe A'],
      ['end', 'Ticket clôturé', 'Groupe A'],
    ]);
    // Une seule chaîne, de la première étape à la dernière.
    expect(process.links.map(({ from, to }) => [from, to])).toEqual(
      process.steps.slice(1).map((step, index) => [process.steps[index].id, step.id]),
    );
  });

  it('prend le groupe de la première task quand le template ne donne pas de groupe propriétaire', () => {
    const process = fulfillmentProcess(form([{ n: 1, description: 'Triage', group: 'Groupe B', sequence: null }], null), 'flow')!;
    expect(process.steps[1].actor).toBe('Groupe B');
  });

  it('ne fait aucun process sans task', () => {
    expect(fulfillmentProcess(form([]), 'flow')).toBeNull();
  });
});
