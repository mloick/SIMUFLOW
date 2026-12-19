import { describe, expect, it } from '@jest/globals';

import { lireExemple } from '../../../../jest/lire-exemple';
import {
  chosenPage,
  chosenSituation,
  describeWorkbook,
  findFormLink,
  pageLabel,
  readFormTemplate,
  readTableFile,
  situationOfOption,
  workbookToSituations,
} from '..';
import type { FormTemplate } from '../modeles/formulaire';

const workbook = readTableFile('formulaire-et-workflow.xlsx', lireExemple('formulaire-et-workflow.xlsx'));
const form = readFormTemplate(workbook)!;
const { situations } = workbookToSituations(workbook);

describe('formulaire et workflow dans un même classeur', () => {
  it('reconnaît le classeur comme un formulaire avec son workflow', () => {
    expect(describeWorkbook(workbook).kind).toBe('formulaire-workflow');
    expect(form.questions).toHaveLength(21);
    expect(situations).toHaveLength(6);
  });

  it('trouve la question dont les choix sont les situations', () => {
    const link = findFormLink(form, situations)!;
    expect(link.question.label).toBe('Situation');
    expect(link.matches).toEqual([0, 1, 2, 3, 4, 5]);
    expect(link.linked).toBe(6);
  });

  it('donne la situation choisie dans les réponses', () => {
    expect(chosenSituation(form, situations, { 2: 'Cas 3' })).toEqual({ kind: 'situation', index: 2, option: 'Cas 3' });
    expect(chosenSituation(form, situations, {})).toEqual({ kind: 'unanswered' });
    expect(chosenSituation(form, situations.slice(0, 2), { 2: 'Cas 5' })).toEqual({ kind: 'unmatched', option: 'Cas 5' });
    expect(chosenSituation(form, [], { 2: 'Cas 1' })).toEqual({ kind: 'no-link' });
  });
});

describe('correspondance d’un choix et d’une situation', () => {
  it('ignore accents, majuscules et ce qui suit « : »', () => {
    expect(situationOfOption('cas 2', situations)).toBe(1);
    expect(situationOfOption('Cas 4 : montant', situations)).toBe(3);
    expect(situationOfOption('Autre', situations)).toBe(-1);
    expect(situationOfOption('', situations)).toBe(-1);
  });

  it('un template seul n’est lié à rien', () => {
    const alone = readTableFile('template-formulaire.xlsx', lireExemple('template-formulaire.xlsx'));
    expect(describeWorkbook(alone).kind).toBe('formulaire');
    expect(workbookToSituations(alone).situations).toEqual([]);
  });
});

describe('schéma de plusieurs pages lié à un formulaire', () => {
  const pages = ['Pièces manquantes', 'Facturation', 'Contrat'];
  const base: FormTemplate = {
    name: 'Demande',
    description: null,
    ticketType: null,
    keywords: [],
    questions: [],
    tasks: [],
    assignmentGroup: null,
    summary: null,
    warnings: [],
  };
  const choice: FormTemplate['questions'][number] = {
    n: 1,
    label: 'Motif',
    type: 'select',
    typeText: 'Liste',
    mandatory: true,
    explanation: null,
    options: ['Pieces manquantes', 'Facturation', 'Autre'],
    fields: [],
    documents: [],
    help: null,
    example: null,
    conditions: [],
    conditionText: null,
    cell: 'C3',
  };

  it('garde le nom de la page d’un process « Fichier · Page »', () => {
    expect(pageLabel('dossier · Pièce(s) manquante(s)')).toBe('Pièce(s) manquante(s)');
    expect(pageLabel('Un seul process')).toBe('Un seul process');
  });

  it('choisit la page désignée par la réponse', () => {
    const form = { ...base, questions: [choice] };
    expect(chosenPage(form, pages, { 1: 'Facturation' })).toEqual({ index: 1, by: 'answer', option: 'Facturation' });
    expect(chosenPage(form, pages, { 1: 'Pieces manquantes' }).index).toBe(0);
    expect(chosenPage(form, pages, {})).toEqual({ index: null, by: 'unanswered' });
    expect(chosenPage(form, pages, { 1: 'Autre' })).toEqual({ index: null, by: 'unmatched', option: 'Autre' });
  });

  it('sans question de lien, prend la page qui porte le nom du formulaire, sinon la première', () => {
    expect(chosenPage({ ...base, name: 'Missing documents\nPièces manquantes - Signaler un problème' }, pages, {})).toEqual({
      index: 0,
      by: 'name',
    });
    expect(chosenPage({ ...base, name: 'Problème de contrat' }, pages, {})).toEqual({ index: 2, by: 'name' });
    expect(chosenPage(base, pages, {})).toEqual({ index: 0, by: 'first' });
    expect(chosenPage(base, ['Seule page'], {})).toEqual({ index: 0, by: 'first' });
  });
});
