/**
 * Test : la page d'un lien de consultation, version web, liste le workflow :
 * les situations (avec qui et le délai), ou les étapes avec leurs branches.
 */

import { describe, expect, it } from '@jest/globals';

import { lireExemple } from '../../../jest/lire-exemple';
import { workflowRows } from '@/components/web/ocean-view-link';
import { readTableFile, workbookToSituations } from '@/import/tableau';

const days = (n: number) => `${n} j`;

describe('Lien de consultation, version web', () => {
  it('liste les situations avec leur responsable et leur délai', () => {
    const workbook = readTableFile('formulaire-et-workflow.xlsx', lireExemple('formulaire-et-workflow.xlsx'));
    const { situations } = workbookToSituations(workbook);
    const rows = workflowRows({ kind: 'situations', source: 'f.xlsx', situations }, days);
    expect(rows).toHaveLength(situations.length);
    expect(rows[0].process).not.toBeNull();
    if (situations[0].slaDays) expect(rows[0].detail).toContain(`${situations[0].slaDays} j`);
  });

  it('liste les étapes sans départ ni fin, avec les branches des décisions', () => {
    const process = {
      id: 'p',
      name: 'Demande',
      steps: [
        { id: 's', kind: 'start' as const, title: 'Départ' },
        { id: 'a', kind: 'task' as const, title: 'Recevoir', actor: 'Accueil', duration: 1 },
        { id: 'd', kind: 'decision' as const, title: 'Complet ?' },
        { id: 'b', kind: 'task' as const, title: 'Traiter' },
        { id: 'e', kind: 'end' as const, title: 'Fin' },
      ],
      links: [
        { id: 'l1', from: 's', to: 'a' },
        { id: 'l2', from: 'a', to: 'd' },
        { id: 'l3', from: 'd', to: 'b', label: 'Oui' },
        { id: 'l4', from: 'd', to: 'a', label: 'Non' },
        { id: 'l5', from: 'b', to: 'e' },
      ],
    };
    const rows = workflowRows({ kind: 'process', source: 'p.drawio', process }, days);
    expect(rows.map((row) => row.title)).toEqual(['Recevoir', 'Complet ?', 'Traiter']);
    expect(rows[0].detail).toBe('Accueil · 1 j');
    expect(rows[1].detail).toBe('Oui → Traiter · Non → Recevoir');
  });
});
