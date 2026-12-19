/**
 * Test : le « Parcours complet » de la version web se calcule à partir du vrai
 * formulaire et de son workflow (réponses d'exemple, chemin choisi, étapes).
 */

import { describe, expect, it } from '@jest/globals';

import { lireExemple } from '../../../jest/lire-exemple';
import { buildParcours, elapsedDays } from '@/components/web/parcours-model';
import { readFormTemplate, readTableFile, workbookToSituations } from '@/import/tableau';

const workbook = readTableFile('formulaire-et-workflow.xlsx', lireExemple('formulaire-et-workflow.xlsx'));
const form = readFormTemplate(workbook)!;
const { situations } = workbookToSituations(workbook);
const workflow = { kind: 'situations' as const, source: 'f.xlsx', situations };
const sample = { text: 'Exemple', email: 'camille@exemple.fr', date: '12/12/2026', file: 'justificatif.pdf' };

describe('Parcours complet, version web', () => {
  it('répond à la question qui choisit le chemin et suit la situation choisie', () => {
    const parcours = buildParcours(form, workflow, 2, sample);
    expect(parcours.choices).toHaveLength(6);
    expect(parcours.chooserLabel).toBe('Situation');
    expect(parcours.fields.find((field) => field.chooses)?.value).toBe('Cas 3');
    expect(parcours.pathLabel).toBe(situations[2].label);
    expect(parcours.stations.length).toBeGreaterThan(0);
  });

  it('montre les questions affichées grâce à une condition', () => {
    const parcours = buildParcours(form, workflow, 0, sample);
    expect(parcours.fields.some((field) => field.byCondition)).toBe(true);
  });

  it('passe au cas suivant, et revient au premier après le dernier', () => {
    expect(buildParcours(form, workflow, 6, sample).choice).toBe(0);
  });

  it('sans workflow, garde le formulaire sans étapes', () => {
    const parcours = buildParcours(form, null, 0, sample);
    expect(parcours.stations).toEqual([]);
    expect(parcours.fields.length).toBeGreaterThan(0);
  });

  it('additionne les délais des étapes passées', () => {
    const stations = [
      { id: 'a', title: 'A', kind: 'task' as const, actor: null, duration: 2, branch: null },
      { id: 'b', title: 'B', kind: 'task' as const, actor: null, duration: null, branch: null },
      { id: 'c', title: 'C', kind: 'task' as const, actor: null, duration: 3, branch: null },
    ];
    expect(elapsedDays(stations, 2)).toBe(2);
    expect(elapsedDays(stations, 3)).toBe(5);
  });
});
