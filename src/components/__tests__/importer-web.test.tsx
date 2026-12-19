/**
 * Test : le scanner de la version web résume le tableau lu (les étapes dans
 * l'ordre, les acteurs sans doublon).
 */

import { describe, expect, it } from '@jest/globals';

import { tableSummary } from '@/components/web/ocean-import';
import type { ScannedTable } from '@/scan/table';

describe('Scanner, version web', () => {
  it('résume les étapes et les acteurs du tableau', () => {
    const table: ScannedTable = {
      columns: [
        { kind: 'step', label: 'Étape' },
        { kind: 'actor', label: 'Qui' },
      ],
      rows: [
        ['Recevoir le colis', 'Quai'],
        ['Contrôler', 'Qualité'],
        ['Ranger', 'Quai'],
      ],
      ignored: 0,
    };
    expect(tableSummary(table)).toEqual({
      steps: ['Recevoir le colis', 'Contrôler', 'Ranger'],
      actors: ['Quai', 'Qualité'],
    });
  });
});
