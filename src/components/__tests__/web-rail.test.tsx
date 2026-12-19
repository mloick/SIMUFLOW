/**
 * Test : les règles du menu latéral de la version web (grand écran). La bonne
 * rubrique reste allumée sur les écrans ouverts depuis elle, et le menu est
 * caché sur les pages ouvertes par un lien et sur la connexion.
 */

import { describe, expect, it } from '@jest/globals';

import { RAIL_SECTIONS, railIndexFor, railShownFor } from '@/components/web-rail';

describe('Menu latéral web', () => {
  it('a les 7 rubriques de la maquette, dans l’ordre', () => {
    expect(RAIL_SECTIONS.map((section) => section.href)).toEqual([
      '/',
      '/process',
      '/projets',
      '/formulaires',
      '/import',
      '/scanner',
      '/reglages',
    ]);
  });

  it('garde la bonne rubrique allumée sur les écrans d’un process, d’un projet ou d’un formulaire', () => {
    expect(railIndexFor('/')).toBe(0);
    expect(railIndexFor('/process')).toBe(1);
    expect(railIndexFor('/process/gestion-incident')).toBe(1);
    expect(railIndexFor('/simulation/gestion-incident')).toBe(1);
    expect(railIndexFor('/projets')).toBe(2);
    expect(railIndexFor('/projet/abc')).toBe(2);
    expect(railIndexFor('/formulaires')).toBe(3);
    expect(railIndexFor('/formulaire')).toBe(3);
    expect(railIndexFor('/parcours')).toBe(3);
    expect(railIndexFor('/formulaire-modifier')).toBe(3);
    expect(railIndexFor('/import')).toBe(4);
    expect(railIndexFor('/scanner')).toBe(5);
    expect(railIndexFor('/reglages')).toBe(6);
    expect(railIndexFor('/profil')).toBe(6);
    expect(railIndexFor('/alertes')).toBe(-1);
    expect(railIndexFor('/processus-inconnu')).toBe(-1);
  });

  it('cache le menu sur les pages ouvertes par un lien et sur la connexion', () => {
    expect(railShownFor('/process/gestion-incident')).toBe(true);
    expect(railShownFor('/lien/abc')).toBe(false);
    expect(railShownFor('/voir/abc')).toBe(false);
    expect(railShownFor('/connexion')).toBe(false);
    expect(railShownFor('/bienvenue')).toBe(false);
  });
});
