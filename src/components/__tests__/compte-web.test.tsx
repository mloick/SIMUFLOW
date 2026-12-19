/**
 * Test : la page Compte de la version web affiche le nom du profil, sinon l'e-mail.
 */

import { describe, expect, it } from '@jest/globals';

import { accountName } from '@/components/web/ocean-account';

describe('Compte, version web', () => {
  it("affiche l'e-mail tant que le profil n'est pas lu", () => {
    expect(accountName(null, 'camille@exemple.fr')).toBe('camille@exemple.fr');
  });

  it('affiche le prénom et le nom du profil', () => {
    const profile = { firstName: 'Camille', lastName: 'Martin', role: 'collaborateur' } as never;
    expect(accountName(profile, 'camille@exemple.fr')).toContain('Camille');
  });
});
