import { describe, expect, it } from '@jest/globals';

import { fulfillmentCases, fulfillmentProcess, fulfillmentWorkflows, taskGroups } from '../modeles/fulfillment';
import type { FormQuestion, FormTemplate } from '../modeles/formulaire';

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
    const process = fulfillmentProcess(
      form([{ n: 1, description: 'Triage', group: 'Groupe B', sequence: null }], null),
      'flow',
    )!;
    expect(process.steps[1].actor).toBe('Groupe B');
  });

  it('ne fait aucun process sans task', () => {
    expect(fulfillmentProcess(form([]), 'flow')).toBeNull();
  });
});

describe('fulfillmentProcess : délais et tasks en parallèle', () => {
  it('donne à chaque task son OLA et au process son SLA', () => {
    const process = fulfillmentProcess(
      {
        ...form([
          { n: 1, description: 'Triage', group: 'Groupe A', sequence: null, ola: 1 },
          { n: 2, description: 'Diagnostic', group: 'Groupe B', sequence: null, ola: 2.5 },
        ]),
        sla: 5,
      },
      'flow',
    )!;
    expect(process.sla).toBe(5);
    expect(process.steps.filter((step) => step.duration).map(({ title, duration }) => [title, duration])).toEqual([
      ['Task 1 : Triage', 1],
      ['Task 2 : Diagnostic', 2.5],
    ]);
  });

  it('lance ensemble les tasks « 2a » et « 2b », puis attend les deux', () => {
    const process = fulfillmentProcess(
      form([
        { n: 1, description: 'Triage', group: 'Groupe A', sequence: '1' },
        { n: 2, description: 'Matériel', group: 'Groupe B', sequence: '2a' },
        { n: 3, description: 'Accès', group: 'Groupe C', sequence: '2b' },
        { n: 4, description: 'Contrôle', group: 'Groupe A', sequence: '3' },
      ]),
      'flow',
    )!;
    const title = (id: string) => process.steps.find((step) => step.id === id)!.title;
    expect(process.steps.map((step) => step.kind)).toEqual([
      'start',
      'task',
      'task',
      'parallel',
      'task',
      'task',
      'parallel',
      'task',
      'end',
    ]);
    const arrows = process.links.map(({ from, to }) => `${title(from)} → ${title(to)}`);
    expect(arrows).toEqual(
      expect.arrayContaining([
        'Task 1 : Triage → En parallèle',
        'En parallèle → Task 2 : Matériel',
        'En parallèle → Task 3 : Accès',
        'Task 2 : Matériel → Attendre toutes les tasks',
        'Task 3 : Accès → Attendre toutes les tasks',
        'Attendre toutes les tasks → Task 4 : Contrôle',
      ]),
    );
    expect(process.links).toHaveLength(9);
  });

  it('met en parallèle une task dont la séquence le dit, et laisse les autres à la suite', () => {
    expect(
      taskGroups([
        { n: 1, description: 'A', group: null, sequence: 'Sequence' },
        { n: 2, description: 'B', group: null, sequence: 'Sequence' },
        { n: 3, description: 'C', group: null, sequence: 'En parallèle de la task 2' },
      ]).map((group) => group.map((task) => task.n)),
    ).toEqual([[1], [2, 3]]);
  });
});

describe('fulfillmentWorkflows : un flow qui décrit plusieurs cas', () => {
  const choice: FormQuestion = {
    n: 2,
    label: 'Sous-rubrique',
    type: 'select',
    typeText: 'Menu déroulant',
    mandatory: true,
    explanation: null,
    options: ['Pièce manquante', 'Erreur de prix'],
    fields: [],
    documents: [],
    help: null,
    example: null,
    conditions: [],
    conditionText: null,
    cell: 'D3',
  };
  const cases = {
    ...form([
      { n: 1, description: 'Pièce manquante – Fournir le document', group: 'Service client', sequence: '1', ola: 3 },
      { n: 2, description: 'Pièce manquante – Classer le document', group: 'Back-office', sequence: '2', ola: 2 },
      { n: 3, description: 'Erreur de prix – Corriger la facture', group: 'Facturation', sequence: '1', ola: 3 },
      { n: 4, description: 'Erreur de prix – Prévenir le client', group: 'Service client', sequence: '2' },
    ]),
    name: 'Dossier',
    questions: [choice],
  };

  it('range les tasks par cas, sans le nom du cas', () => {
    expect(fulfillmentCases(cases)?.cases.map((item) => [item.label, item.tasks.map((task) => task.description)])).toEqual([
      ['Pièce manquante', ['Fournir le document', 'Classer le document']],
      ['Erreur de prix', ['Corriger la facture', 'Prévenir le client']],
    ]);
  });

  it('fait un seul workflow qui commence par le choix du cas, sans parallèle entre deux cas', () => {
    const [process, ...others] = fulfillmentWorkflows(cases, 'flow');
    expect(others).toHaveLength(0);
    expect(process.name).toBe('Dossier');
    expect(process.steps.some((step) => step.kind === 'parallel')).toBe(false);
    const choice = process.steps.find((step) => step.kind === 'decision')!;
    expect(choice.title).toBe('Sous-rubrique ?');
    const exits = process.links.filter((link) => link.from === choice.id);
    expect(exits.map((link) => link.label)).toEqual(['Pièce manquante', 'Erreur de prix']);
    const titles = (stepId: string): string[] => {
      const step = process.steps.find((item) => item.id === stepId)!;
      if (step.kind === 'end') return [step.title];
      const next = process.links.find((link) => link.from === stepId)!;
      return [step.title, ...titles(next.to)];
    };
    expect(titles(exits[1].to)).toEqual([
      'Ticket créé et attribué',
      'Task 1 : Corriger la facture',
      'Task 2 : Prévenir le client',
      'Ticket clôturé',
    ]);
    // Une seule clôture, commune aux deux cas.
    expect(process.steps.filter((step) => step.kind === 'end')).toHaveLength(1);
  });

  it('trouve le cas même quand son nom contient déjà un tiret', () => {
    const withDash = {
      ...cases,
      questions: [{ ...choice, options: ['Autre(s) - divers', 'Erreur de prix'] }],
      tasks: [
        { n: 1, description: 'Autre(s) - divers – Fournir le document', group: null, sequence: '1' },
        { n: 2, description: 'Erreur de prix – Corriger la facture', group: null, sequence: '1' },
      ],
    };
    expect(fulfillmentCases(withDash)?.cases.map((item) => [item.label, item.tasks[0].description])).toEqual([
      ['Autre(s) - divers', 'Fournir le document'],
      ['Erreur de prix', 'Corriger la facture'],
    ]);
  });

  it('garde un seul workflow quand les tasks ne commencent pas par un choix du formulaire', () => {
    const plain = { ...cases, tasks: cases.tasks.map((task) => ({ ...task, description: `Étape – ${task.n}` })) };
    expect(fulfillmentCases(plain)).toBeNull();
    expect(fulfillmentWorkflows(plain, 'flow')).toHaveLength(1);
  });
});
