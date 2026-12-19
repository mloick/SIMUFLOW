/**
 * Test d'écran : remplir le formulaire d'un template, voir les questions
 * conditionnelles apparaître, être arrêté par une réponse manquante, puis
 * obtenir le récapitulatif de la demande.
 */

import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import FormScreen from '@/app/formulaire';
import { getSentAnswers, showForm } from '@/data/form-store';
import { getProcess } from '@/data/process-store';
import { sharePdf, shareTextFile } from '@/utils/share-file';
import { readFormTemplate, readTableFile, workbookToSituations } from '@/import/tableau';

import { lireExemple } from '../../../jest/lire-exemple';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  // Le focus n'existe pas hors navigation : l'effet tourne une fois, au montage.
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));
// La suite du formulaire écrit dans les process et les suivis : en mémoire pour le test.
jest.mock('@/data/saved-file', () => ({ readSaved: () => null, writeSaved: () => {} }));
jest.mock('@/data/tracking-store', () => ({ saveTracking: jest.fn() }));
jest.mock('@/utils/share-file', () => ({ sharePdf: jest.fn(async () => {}), shareTextFile: jest.fn(async () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const template = readFormTemplate(readTableFile('template-formulaire.xlsx', lireExemple('template-formulaire.xlsx')))!;

describe('FormScreen', () => {
  it('fait apparaître une question selon la réponse et vérifie avant l’envoi', async () => {
    showForm(template);
    await render(<FormScreen />);
    const signataire = template.questions[3].label.split('\n')[0];
    expect(screen.queryByText(signataire, { exact: false })).toBeNull();
    await fireEvent.press(screen.getByText('Non'));
    expect(screen.getByText(signataire, { exact: false })).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Envoyer la demande'));
    expect(screen.getByText('6 réponses à corriger avant l’envoi.')).toBeOnTheScreen();
    expect(screen.getByText('Remplissez les champs, dont au moins l’un de ceux-ci : N° de dossier ou N° de contrat.')).toBeOnTheScreen();
    expect(screen.getByText('Remplissez tous les champs.')).toBeOnTheScreen();
    expect(getSentAnswers()).toBeNull();
  });

  it('montre le récapitulatif quand la demande est complète', async () => {
    showForm({ ...template, questions: template.questions.slice(1, 3) });
    await render(<FormScreen />);
    await fireEvent.press(screen.getByLabelText(template.questions[1].label.split('\n')[0]));
    await fireEvent.press(screen.getByText('Cas 2'));
    await fireEvent.press(screen.getByText('Oui'));
    await fireEvent.press(screen.getByText('Envoyer la demande'));
    expect(screen.getByText('Demande prête')).toBeOnTheScreen();
    expect(screen.getByText('Cas 2')).toBeOnTheScreen();
    expect(getSentAnswers()).toEqual({ 2: 'Cas 2', 3: 'Oui' });
  });

  it('mène la situation choisie à son process quand le workflow est lié', async () => {
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    const linked = readTableFile('formulaire-et-workflow.xlsx', lireExemple('formulaire-et-workflow.xlsx'));
    const form = readFormTemplate(linked)!;
    const { situations } = workbookToSituations(linked);
    showForm({ ...form, questions: form.questions.slice(1, 3) }, { source: 'f.xlsx', workflow: { kind: 'situations', source: 'f.xlsx', situations } });
    await render(<FormScreen />);
    expect(screen.getByText('Workflow · 6 situations')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Situation'));
    await fireEvent.press(screen.getByText('Cas 3'));
    await fireEvent.press(screen.getByText('Oui'));
    await fireEvent.press(screen.getByText('Envoyer la demande'));
    expect(screen.getByText('Famille X · Cas 3')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Simuler le parcours'));
    const id = (router.push.mock.calls.at(-1)?.[0] as { params: { id: string } }).params.id;
    expect(getProcess(id)?.name).toBe('Famille X · Cas 3');
  });

  it('un formulaire seul s’arrête à l’envoi', async () => {
    showForm({ ...template, questions: template.questions.slice(1, 3) });
    await render(<FormScreen />);
    expect(screen.getByText('Sans workflow')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Situation'));
    await fireEvent.press(screen.getByText('Cas 1'));
    await fireEvent.press(screen.getByText('Oui'));
    await fireEvent.press(screen.getByText('Envoyer la demande'));
    expect(screen.getByText(/la simulation s’arrête ici/)).toBeOnTheScreen();
    expect(screen.queryByText('Simuler le parcours')).toBeNull();
  });

  it('exporte la fiche Catalog Builder en PDF, ou en texte par le lien', async () => {
    showForm(template);
    await render(<FormScreen />);
    await fireEvent.press(screen.getByLabelText('Plus'));
    expect(screen.getByText('Fiche Catalog Builder')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Fiche Catalog Builder'));
    await waitFor(() => expect(sharePdf).toHaveBeenCalled());
    const [pdfName, html] = jest.mocked(sharePdf).mock.calls[0];
    expect(pdfName).toBe('fiche-catalog-builder-demande-sur-un-dossier.pdf');
    expect(html).toContain('<h1>Fiche Catalog Builder : Demande sur un dossier</h1>');

    await fireEvent.press(screen.getByLabelText('Plus'));
    await fireEvent.press(screen.getByText('Ou en texte (.md)'));
    await waitFor(() => expect(shareTextFile).toHaveBeenCalled());
    const [fileName, content, mimeType] = jest.mocked(shareTextFile).mock.calls[0];
    expect(fileName).toBe('fiche-catalog-builder-demande-sur-un-dossier.md');
    expect(mimeType).toBe('text/markdown');
    expect(content).toContain('# Fiche Catalog Builder : Demande sur un dossier');
  });

  it('un seul bouton « Modifier » propose de changer de workflow ou de le délier', async () => {
    const linked = readTableFile('formulaire-et-workflow.xlsx', lireExemple('formulaire-et-workflow.xlsx'));
    const form = readFormTemplate(linked)!;
    const { situations } = workbookToSituations(linked);
    showForm(form, { source: 'f.xlsx', workflow: { kind: 'situations', source: 'f.xlsx', situations } });
    await render(<FormScreen />);
    await fireEvent.press(screen.getByLabelText('Plus'));
    expect(screen.queryByText('Délier')).toBeNull();
    await fireEvent.press(screen.getAllByLabelText('Modifier le workflow lié : en changer ou le délier')[0]);
    expect(screen.getByText('Changer de workflow')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Délier'));
    expect(screen.getAllByText('Aucun workflow').length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText('Lier un workflow').length).toBeGreaterThan(0);
    expect(screen.queryByText('Délier')).toBeNull();
  });

  it('range le workflow, l’anonymisation et « Garder » dans la feuille « Plus »', async () => {
    showForm({ ...template, questions: template.questions.slice(1, 3) });
    await render(<FormScreen />);
    expect(screen.queryByText('Anonymiser le formulaire')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Plus'));
    expect(screen.getByText('Aucun workflow')).toBeOnTheScreen();
    expect(screen.getByText('Anonymiser le formulaire')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Garder ce formulaire'));
    expect(screen.getByText('Gardé : retrouvez-le dans Profil, « Mes formulaires ».')).toBeOnTheScreen();
  });

  it('range les points à vérifier et la suite de l’envoi dans « Plus », dépliables', async () => {
    showForm(template);
    await render(<FormScreen />);
    expect(screen.queryByText('Après l’envoi')).toBeNull();
    const points = template.warnings.length;
    await fireEvent.press(screen.getByText(`${points} point${points > 1 ? 's' : ''} à vérifier`));
    expect(screen.getByText(template.warnings[0].message)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Après l’envoi'));
    expect(screen.queryByText(template.warnings[0].message)).toBeNull();
    expect(screen.getByText(`Ticket attribué à ${template.assignmentGroup}`)).toBeOnTheScreen();
  });
});
