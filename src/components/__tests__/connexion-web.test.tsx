/**
 * Test de la connexion, version web sur grand écran : le jeton suit bien le
 * chemin en S du logo, du départ à l'arrivée. Sur le téléphone, la connexion
 * ne passe jamais en deux colonnes.
 */

import { describe, expect, it } from '@jest/globals';

import { useWideSignIn } from '@/components/sign-in-hero';
import { pointOnTrail } from '@/components/sign-in-hero.web';

describe('Connexion web : le jeton sur le chemin en S', () => {
  it('part du départ, passe par les deux virages et finit à l’arrivée', () => {
    expect(pointOnTrail(0)).toEqual({ x: 78, y: 120 });
    expect(pointOnTrail(184)).toEqual({ x: 262, y: 120 });
    const rightTurn = pointOnTrail(184 + (Math.PI * 52) / 2);
    expect(rightTurn.x).toBeCloseTo(314);
    expect(rightTurn.y).toBeCloseTo(172);
    const leftTurn = pointOnTrail(184 + Math.PI * 52 + 134 + (Math.PI * 52) / 2);
    expect(leftTurn.x).toBeCloseTo(76);
    expect(leftTurn.y).toBeCloseTo(276);
    expect(pointOnTrail(10000)).toEqual({ x: 330, y: 328 });
  });

  it('garde la connexion du téléphone telle quelle', () => {
    expect(useWideSignIn()).toBe(false);
  });
});
