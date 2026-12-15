/**
 * Test de composant : une question du formulaire, dessinée selon son type
 * (aperçu d'un template de formulaire).
 */

import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { conditionText, FormField } from '@/components/form-field';
import type { FormQuestion } from '@/import/tableau';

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

describe('FormField', () => {
  it('n’écrit pas deux fois « Plusieurs choix possibles » quand l’aide du template le dit déjà', async () => {
    await render(
      <FormField
        question={question({ type: 'checkbox', options: ['A', 'B'], help: 'Plusieurs choix possibles.' })}
        questions={[]}
        value={undefined}
        onChange={() => {}}
      />,
    );
    expect(screen.getAllByText(/Plusieurs choix possibles/)).toHaveLength(1);
  });

  it('marque une question obligatoire et écrit son aide', async () => {
    await render(
      <FormField
        question={question({ label: 'Nom', mandatory: true, help: 'Votre nom complet', example: 'Dupont' })}
        questions={[]}
        value={undefined}
        onChange={() => {}}
      />,
    );
    expect(screen.getByText('Votre nom complet')).toBeOnTheScreen();
    expect(screen.getByText('*', { exact: false })).toBeOnTheScreen();
    expect(screen.getByPlaceholderText('Dupont')).toBeOnTheScreen();
  });

  it('ouvre un menu déroulant et choisit une réponse', async () => {
    const onChange = jest.fn();
    await render(
      <FormField question={question({ label: 'Situation', type: 'select', options: ['Cas 1', 'Cas 2'] })} questions={[]} value={undefined} onChange={onChange} />,
    );
    await fireEvent.press(screen.getByLabelText('Situation'));
    await fireEvent.press(screen.getByText('Cas 2'));
    expect(onChange).toHaveBeenCalledWith('Cas 2');
  });

  it('ne garde qu’un choix quand une seule case peut être cochée', async () => {
    const onChange = jest.fn();
    await render(
      <FormField
        question={question({ label: 'Lien', type: 'checkbox', single: true, options: ['Filiale', 'Fusion', 'Autre'] })}
        questions={[]}
        value={['Filiale']}
        onChange={onChange}
      />,
    );
    expect(screen.getByText('Un seul choix possible')).toBeOnTheScreen();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    await fireEvent.press(screen.getByText('Fusion'));
    expect(onChange).toHaveBeenLastCalledWith(['Fusion']);
    await fireEvent.press(screen.getByText('Filiale'));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('coche et décoche des cases', async () => {
    const onChange = jest.fn();
    await render(
      <FormField
        question={question({ label: 'Changement', type: 'checkbox', options: ['MOTIF 1 : Adresse', 'MOTIF 2 : Contact'] })}
        questions={[]}
        value={['MOTIF 1 : Adresse']}
        onChange={onChange}
      />,
    );
    await fireEvent.press(screen.getByText('MOTIF 2 : Contact'));
    expect(onChange).toHaveBeenCalledWith(['MOTIF 1 : Adresse', 'MOTIF 2 : Contact']);
    await fireEvent.press(screen.getByText('MOTIF 1 : Adresse'));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('montre les champs d’un libellé et les documents d’une pièce jointe', async () => {
    await render(
      <>
        <FormField question={question({ label: 'Contact', type: 'label', fields: ['Nom', 'Téléphone'] })} questions={[]} value={undefined} onChange={() => {}} />
        <FormField
          question={question({ n: 2, label: 'Justificatif', type: 'attachment', documents: ['Pièce d’identité'] })}
          questions={[]}
          value={undefined}
          onChange={() => {}}
        />
      </>,
    );
    expect(screen.getByLabelText('Contact : Téléphone')).toBeOnTheScreen();
    expect(screen.getByText('Ajouter un fichier')).toBeOnTheScreen();
    expect(screen.getByText('• Pièce d’identité')).toBeOnTheScreen();
  });

  it('demande au moins l’un des champs « et/ou » et rend l’autre facultatif', async () => {
    const coordonnees = question({ label: 'Coordonnées', type: 'label', mandatory: true, fields: ['N° client', 'N° de contrat', 'Nom'], atLeastOne: [['N° client', 'N° de contrat']] });
    const view = await render(<FormField question={coordonnees} questions={[]} value={{}} onChange={() => {}} />);
    expect(screen.getByText('Remplissez au moins l’un des deux : N° client ou N° de contrat.')).toBeOnTheScreen();
    // L'astérisque de la question, puis un par champ.
    expect(screen.getAllByText(' *')).toHaveLength(4);
    expect(screen.queryByText(' (facultatif)')).toBeNull();
    await view.rerender(<FormField question={coordonnees} questions={[]} value={{ 'N° client': 'C-1' }} onChange={() => {}} />);
    expect(screen.getByText(' (facultatif)')).toBeOnTheScreen();
    // Le champ resté vide du groupe perd son astérisque.
    expect(screen.getAllByText(' *')).toHaveLength(3);
  });

  it('dit quand une question ne s’affiche que sous condition', async () => {
    const questions = [
      question({ n: 1, label: 'Êtes-vous le signataire ?', type: 'yesno' }),
      question({ n: 2, label: 'Si NON : signataire', conditions: [{ question: 1, equals: 'Non' }] }),
    ];
    expect(conditionText(questions[1], questions)).toBe('« Êtes-vous le signataire ? » = Non');
    expect(conditionText(questions[0], questions)).toBeNull();
    await render(<FormField question={questions[1]} questions={questions} value={undefined} onChange={() => {}} />);
    expect(screen.getByText('S’affiche si « Êtes-vous le signataire ? » = Non')).toBeOnTheScreen();
  });

  it('écrit l’erreur d’une réponse et retire un fichier joint', async () => {
    const onChange = jest.fn();
    await render(
      <FormField
        question={question({ label: 'Justificatif', type: 'attachment', mandatory: true })}
        questions={[]}
        value={['facture.pdf', 'photo.jpg']}
        onChange={onChange}
        error="Ajoutez au moins un fichier."
      />,
    );
    expect(screen.getByText('Ajoutez au moins un fichier.')).toBeOnTheScreen();
    expect(screen.getByText('Ajouter un autre fichier')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Retirer facture.pdf'));
    expect(onChange).toHaveBeenCalledWith(['photo.jpg']);
  });

  it('montre un texte d’information sans champ, avec un lien qui s’ouvre d’un toucher', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(
      <FormField
        question={question({
          type: 'info',
          label: 'Relevé de compteurs\nCe lien vous permet de relever vos compteurs : https://exemple.fr/releve.',
        })}
        questions={[]}
        value={undefined}
        onChange={() => {}}
      />,
    );
    expect(screen.getByText('Relevé de compteurs')).toBeOnTheScreen();
    const link = screen.getByRole('link');
    expect(link).toHaveTextContent('https://exemple.fr/releve');
    await fireEvent.press(link);
    expect(openURL).toHaveBeenCalledWith('https://exemple.fr/releve');
    openURL.mockRestore();
  });

  it('rend touchable le lien d’un libellé RTF lu dans un template', async () => {
    await render(
      <FormField
        question={question({ type: 'richlabel', label: 'Vidéo', explanation: 'Regardez la vidéo : https://exemple.fr/video' })}
        questions={[]}
        value={undefined}
        onChange={() => {}}
      />,
    );
    expect(screen.getByRole('link')).toHaveTextContent('https://exemple.fr/video');
  });
});
