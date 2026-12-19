/**
 * Test de composant : l'onglet Projets de la version web (grille de cartes sur
 * grand écran). On vérifie les cartes, les filtres, l'ouverture d'un projet et
 * le bouton « Nouveau projet » en haut.
 */

import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { layerCount, WebProjects } from '@/components/web-projects';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/data/shared-store', () => ({ useSharedProcesses: () => [] }));

function mockProcesses() {
  const { copie } = jest.requireActual<typeof import('@/domain/exemples')>('@/domain/exemples');
  return [
    { ...copie(), id: 'a', name: 'Réception', projectId: 'p1' },
    { ...copie(), id: 'b', name: 'Expédition', projectId: 'p1' },
  ];
}
jest.mock('@/data/process-list', () => ({
  useProcessList: () => ({ status: 'ready', processes: mockProcesses(), offline: false, reload: () => {} }),
}));
jest.mock('@/data/project-view', () => ({
  useAllProjects: () => [
    { project: { id: 'p1', name: 'Entrepôt Nord', createdAt: '2026-12-01' }, role: 'chef' },
    {
      project: { id: 'p2', name: 'Recrutement saisonnier', createdAt: '2026-12-02' },
      role: 'collaborateur',
      chefName: 'Alex Martin',
    },
  ],
}));

describe('Projets, version web', () => {
  beforeEach(() => {
    jest.mocked(router.push).mockClear();
  });

  it('dessine une couche par process, trois au plus, et une pour un projet vide', () => {
    expect(layerCount(0)).toBe(1);
    expect(layerCount(2)).toBe(2);
    expect(layerCount(9)).toBe(3);
  });

  it('montre chaque projet en carte et ouvre le projet touché', async () => {
    await render(<WebProjects />);

    expect(screen.getByRole('header', { name: 'Projets' })).toBeOnTheScreen();
    const card = screen.getByRole('button', { name: /^Entrepôt Nord, 2 process/ });
    expect(
      screen.getByRole('button', { name: /^Recrutement saisonnier, Aucun process · chef : Alex Martin/ }),
    ).toBeOnTheScreen();

    await fireEvent.press(card);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/projet/[id]', params: { id: 'p1' } });
  });

  it('filtre les projets que je pilote et crée un projet depuis l’en-tête', async () => {
    await render(<WebProjects />);

    await fireEvent.press(screen.getByRole('button', { name: /^Je pilote/ }));
    expect(screen.queryByText('Recrutement saisonnier')).toBeNull();
    expect(screen.getByText('Entrepôt Nord')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Nouveau projet' }));
    expect(router.push).toHaveBeenCalledWith('/projet/nouveau');
  });
});
