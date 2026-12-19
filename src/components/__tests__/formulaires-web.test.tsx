/**
 * Test : la rubrique Formulaires de la version web. La frise du workflow d'un
 * formulaire (situations ou étapes) et le nom court de la source.
 */

import { describe, expect, it } from '@jest/globals';

import { sourceLabel, workflowRows } from '@/components/web/ocean-forms';
import type { LinkedWorkflow } from '@/data/form-store';
import type { Process } from '@/domain';

const days = (n: number) => `${n} j`;

describe('Formulaires, version web', () => {
  it('donne le nom court de la source', () => {
    expect(sourceLabel('demande.xlsx')).toBe('Excel');
    expect(sourceLabel('demande.csv')).toBe('CSV');
    expect(sourceLabel('demande')).toBe('demande');
  });

  it('montre les situations avec leur responsable et leur délai', () => {
    const workflow = {
      kind: 'situations',
      source: 'flux.xlsx',
      situations: [
        { label: 'Cas 1', owner: 'Service A', slaDays: 3 },
        { label: 'Cas 2', owner: null, slaDays: null },
      ],
    } as unknown as LinkedWorkflow;
    expect(workflowRows(workflow, days)).toEqual([
      { title: 'Cas 1', detail: 'Service A · 3 j' },
      { title: 'Cas 2', detail: '' },
    ]);
  });

  it('montre les étapes d’un process sans le début ni la fin', () => {
    const process = {
      id: 'p',
      name: 'Dossier',
      steps: [
        { id: 's', kind: 'start', title: 'Début' },
        { id: 'a', kind: 'task', title: 'Recevoir la demande', actor: 'Accueil' },
        { id: 'e', kind: 'end', title: 'Fin' },
      ],
      links: [],
    } as unknown as Process;
    expect(workflowRows({ kind: 'process', source: 'flux.drawio', process }, days)).toEqual([
      { title: 'Recevoir la demande', detail: 'Accueil' },
    ]);
  });
});
