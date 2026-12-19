/**
 * Test : l'éditeur de formulaire de la version web trouve la question qui
 * choisit le chemin du workflow, et ce que chacun de ses choix déclenche.
 */

import { describe, expect, it } from '@jest/globals';

import { lireExemple } from '../../../jest/lire-exemple';
import { workflowChooser } from '@/components/web/ocean-form-editor';
import { readFormTemplate, readTableFile, workbookToSituations } from '@/import/tableau';

const workbook = readTableFile('formulaire-et-workflow.xlsx', lireExemple('formulaire-et-workflow.xlsx'));
const form = readFormTemplate(workbook)!;
const { situations } = workbookToSituations(workbook);

describe('Éditeur de formulaire, version web', () => {
  it('relie la question « Situation » aux six chemins', () => {
    const chooser = workflowChooser(form, { kind: 'situations', source: 'f.xlsx', situations })!;
    expect(form.questions.find((question) => question.n === chooser.n)?.label).toBe('Situation');
    expect(chooser.rows).toHaveLength(6);
    expect(chooser.rows[0]).toMatchObject({ option: 'Cas 1', path: situations[0].label });
  });

  it("ne relie rien sans workflow, ni avec un process d'une seule page", () => {
    expect(workflowChooser(form, null)).toBeNull();
    const process = { id: 'p', name: 'P', steps: [], links: [] };
    expect(workflowChooser(form, { kind: 'process', source: 's.drawio', process })).toBeNull();
  });
});
