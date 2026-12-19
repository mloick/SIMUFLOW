/**
 * Test de composant : les pièces du menu latéral de la version web (grand
 * écran). Le logo ramène à la liste, « Nouveau » ouvre l'import, et l'onglet
 * ouvert est annoncé comme sélectionné.
 */

import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { RailBrand, RailIndicator, RailItem, RailNewButton, railIndexFor, railShownFor } from '@/components/web-rail';

describe('Menu latéral web', () => {
  it('le logo et le nom sont un lien qui ramène à la liste', async () => {
    const onPress = jest.fn();
    await render(<RailBrand label="SimuFlow, retour à la liste des process" onPress={onPress} />);

    expect(screen.getByText('SimuFlow')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'SimuFlow, retour à la liste des process' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('le bouton « Nouveau » lance son action', async () => {
    const onPress = jest.fn();
    await render(<RailNewButton label="Nouveau" hint="Importer un fichier" onPress={onPress} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Nouveau' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('annonce l’onglet ouvert comme sélectionné, pas les autres', async () => {
    await render(
      <>
        <RailIndicator index={1} top={0} />
        <RailItem icon="account_tree" label="Process" />
        <RailItem icon="folder" label="Projets" isFocused />
      </>,
    );

    expect(screen.getByRole('tab', { name: 'Projets' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Process' })).not.toBeSelected();
  });

  it('garde la bonne rubrique allumée sur les écrans d’un process ou d’un projet', () => {
    expect(railIndexFor('/')).toBe(0);
    expect(railIndexFor('/process/gestion-incident')).toBe(0);
    expect(railIndexFor('/simulation/gestion-incident')).toBe(0);
    expect(railIndexFor('/projets')).toBe(1);
    expect(railIndexFor('/projet/abc')).toBe(1);
    expect(railIndexFor('/scanner')).toBe(2);
    expect(railIndexFor('/reglages')).toBe(3);
    expect(railIndexFor('/profil')).toBe(3);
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
