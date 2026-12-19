/**
 * Test de composant : l'aperçu en direct de l'éditeur de formulaire (version
 * web, grand écran). Il montre le formulaire comme le demandeur le verra, et on
 * peut l'essayer : une réponse affiche la question qui en dépend.
 */

import { describe, expect, it } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { FormLivePreview } from '@/components/form-live-preview';
import type { FormQuestion, FormTemplate } from '@/import/tableau';

const question = (overrides: Partial<FormQuestion>): FormQuestion => ({
  n: 1,
  label: 'Question',
  type: 'text',
  typeText: '',
  mandatory: false,
  explanation: null,
  options: [],
  fields: [],
  documents: [],
  help: null,
  example: null,
  conditions: [],
  conditionText: null,
  cell: 'C3',
  ...overrides,
});

const form: FormTemplate = {
  name: 'Demande sur un dossier',
  description: null,
  ticketType: null,
  keywords: [],
  tasks: [],
  assignmentGroup: null,
  summary: null,
  warnings: [],
  questions: [
    question({ n: 1, label: 'Êtes-vous le signataire ?', type: 'yesno' }),
    question({ n: 2, label: 'Si NON : signataire', conditions: [{ question: 1, equals: 'Non' }] }),
  ],
};

describe('Aperçu en direct du formulaire', () => {
  it('montre le formulaire comme le demandeur le verra, sans les questions conditionnelles', async () => {
    await render(<FormLivePreview form={form} currentN={1} />);

    expect(screen.getByRole('header', { name: 'Aperçu en direct' })).toBeOnTheScreen();
    expect(screen.getByText('Demande sur un dossier')).toBeOnTheScreen();
    expect(screen.getByText('1 question affichée sur 2')).toBeOnTheScreen();
    expect(screen.queryByText('Si NON : signataire')).toBeNull();
  });

  it('s’essaie : la réponse « Non » affiche la question qui en dépend, puis on efface', async () => {
    await render(<FormLivePreview form={form} currentN={1} />);

    await fireEvent.press(screen.getByText('Non'));
    expect(screen.getByText('Si NON : signataire')).toBeOnTheScreen();
    expect(screen.getByText('2 questions affichées sur 2')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Effacer les réponses' }));
    expect(screen.queryByText('Si NON : signataire')).toBeNull();
  });
});
