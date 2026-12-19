/**
 * Test : les réglages de la version web ouvrent le manuel dans la langue de l'app.
 */

import { describe, expect, it } from '@jest/globals';

import { manualUrl } from '@/components/web/ocean-settings';

describe('Réglages, version web', () => {
  it('ouvre le manuel dans la bonne langue', () => {
    expect(manualUrl('fr')).toBe('https://mloick.github.io/SIMUFLOW/manuel/');
    expect(manualUrl('en')).toBe('https://mloick.github.io/SIMUFLOW/en/manual/');
  });
});
