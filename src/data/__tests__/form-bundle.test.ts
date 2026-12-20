import { describe, expect, it, jest } from '@jest/globals';

import { keepFormWorkflow, processForForm, readFormBundle, syncShownWorkflowEdits } from '@/data/form-chain';
import { getSavedForm, getShownForm, saveForm, showForm } from '@/data/form-store';
import { getImportEntries, getProcess, updateImportedProcess } from '@/data/process-store';

jest.mock('@/data/tracking-store', () => ({ saveTracking: () => undefined }));
jest.mock('@/data/saved-file', () => ({ readSaved: () => null, writeSaved: () => undefined }));
jest.mock('@/utils/read-file', () => ({
  readPickedBytes: async (asset: { name: string }) => jest.requireActual<{ lireExemple: (name: string) => Uint8Array }>('../../../jest/lire-exemple').lireExemple(asset.name),
  readPickedFile: async (asset: { name: string }) =>
    new TextDecoder().decode(
      jest.requireActual<{ lireExemple: (name: string) => Uint8Array }>('../../../jest/lire-exemple').lireExemple(asset.name),
    ),
}));

const file = (name: string) => ({ name, uri: name, lastModified: 0 }) as never;

describe('readFormBundle', () => {
  it('lit un formulaire et son workflow venus de deux fichiers, dans n’importe quel ordre', async () => {
    const bundle = await readFormBundle([file('workflow-sla-ola.xlsx'), file('template-formulaire.xlsx')]);
    expect(bundle.source).toBe('template-formulaire.xlsx');
    expect(bundle.workflow?.kind).toBe('situations');
    expect(bundle.workflow?.source).toBe('workflow-sla-ola.xlsx');
  });

  it('lit un classeur qui contient les deux', async () => {
    const bundle = await readFormBundle([file('formulaire-et-workflow.xlsx')]);
    expect(bundle.workflow?.kind).toBe('situations');
  });

  it('fait des tasks du « Fulfillment flow » le workflow d’un template seul', async () => {
    const bundle = await readFormBundle([file('template-formulaire.xlsx')]);
    expect(bundle.workflow?.kind).toBe('process');
    if (bundle.workflow?.kind !== 'process') return;
    expect(bundle.workflow.process.steps.map((step) => step.title)).toEqual([
      'Remplir et envoyer le formulaire',
      'Ticket créé et attribué',
      'Task 1 : Fournir le document',
      'Task 2 : Fournir le document',
      'Ticket clôturé',
    ]);
  });

  it('accepte un schéma draw.io comme workflow', async () => {
    const bundle = await readFormBundle([file('template-formulaire.xlsx'), file('validation-facture.drawio')]);
    expect(bundle.workflow?.kind).toBe('process');
  });

  it('refuse des fichiers sans template de formulaire', async () => {
    await expect(readFormBundle([file('workflow-sla-ola.xlsx')])).rejects.toThrow('template de formulaire');
  });
});

describe('schéma de plusieurs pages lié à un formulaire', () => {
  it('garde toutes les pages, et crée le process de la page choisie', async () => {
    const bundle = await readFormBundle([file('template-formulaire.xlsx'), file('demandes-rh.drawio')]);
    expect(bundle.workflow?.kind).toBe('process');
    if (bundle.workflow?.kind !== 'process') return;
    expect(bundle.workflow.pages?.map((page) => page.name)).toEqual(['demandes-rh · Congés', 'demandes-rh · Note de frais']);
    showForm(bundle.form, { source: bundle.source, workflow: bundle.workflow });
    const second = processForForm(getShownForm()!, 1)!;
    expect(second.name).toBe('demandes-rh · Note de frais');
    expect(second.id).toMatch(/-process-2$/);
    // Rien de choisi : la première page.
    expect(processForForm(getShownForm()!, null)!.name).toBe('demandes-rh · Congés');
  });
});

describe('keepFormWorkflow', () => {
  it('range chaque page du workflow dans les process, sans doublon', async () => {
    const bundle = await readFormBundle([file('template-formulaire.xlsx'), file('demandes-rh.drawio')]);
    showForm(bundle.form, { source: bundle.source, workflow: bundle.workflow });
    const shown = getShownForm()!;
    const before = getImportEntries().length;
    processForForm(shown, 0);
    expect(keepFormWorkflow(shown)).toBe(2);
    const added = getImportEntries().slice(0, getImportEntries().length - before);
    expect(added.map((entry) => entry.process.name).sort()).toEqual(['demandes-rh · Congés', 'demandes-rh · Note de frais']);
  });
});

describe('syncShownWorkflowEdits', () => {
  it('garde dans le formulaire le workflow corrigé pendant la simulation', async () => {
    const bundle = await readFormBundle([file('template-formulaire.xlsx')]);
    const savedId = saveForm(bundle.form, bundle.source, bundle.workflow);
    showForm(bundle.form, { source: bundle.source, workflow: bundle.workflow, savedId });
    const shown = getShownForm()!;
    const process = processForForm(shown, null)!;
    // Rien de corrigé : rien ne change.
    syncShownWorkflowEdits();
    expect(getShownForm()!.workflow).toBe(shown.workflow);

    updateImportedProcess({ ...process, steps: process.steps.map((step, index) => (index === 1 ? { ...step, title: 'Ticket créé' } : step)) });
    syncShownWorkflowEdits();
    const workflow = getShownForm()!.workflow;
    expect(workflow?.kind === 'process' && workflow.process.steps[1].title).toBe('Ticket créé');
    // Le formulaire gardé est mis à jour, avec l'identifiant d'origine du workflow.
    const saved = getSavedForm(savedId)!.workflow;
    expect(saved?.kind === 'process' && saved.process.steps[1].title).toBe('Ticket créé');
    expect(saved?.kind === 'process' && saved.process.id).not.toBe(getProcess(process.id)?.id);
  });
});
