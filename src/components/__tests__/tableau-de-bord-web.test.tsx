/**
 * Test de composant : le tableau de bord de la version web (à droite de la
 * liste sur grand écran). On vérifie les chiffres clés, la demande à reprendre,
 * l'alerte du partage et les projets, puis les liens.
 */

import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { WebDashboard } from '@/components/web-dashboard';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/data/shared-store', () => ({ useSharedProcesses: () => [] }));
jest.mock('@/data/share-alerts-store', () => ({ useShareAlerts: () => ({ alerts: [], unread: 2 }) }));

// Deux process à moi (dont un à corriger, rangé dans un projet), plus un exemple qui ne compte pas.
function mockProcesses() {
  const { copie, demandeMateriel } = jest.requireActual<typeof import('@/domain/exemples')>('@/domain/exemples');
  const { demoProcesses } = jest.requireActual<typeof import('@/data/demo-processes')>('@/data/demo-processes');
  const aCorriger = { ...copie(), id: 'a-corriger', name: 'Commande de badges', projectId: 'p1' };
  aCorriger.steps = [...aCorriger.steps, { id: 'isolee', kind: 'task', title: 'Archiver la demande' }];
  return [demandeMateriel, aCorriger, demoProcesses[0]];
}
jest.mock('@/data/process-list', () => ({
  useProcessList: () => ({ status: 'ready', processes: mockProcesses(), offline: false, reload: () => {} }),
}));
jest.mock('@/data/tracking-store', () => ({
  useTrackings: () => [
    {
      id: 'suivi-1',
      processId: 'demande-materiel',
      label: 'Demande du 14/11',
      startedAt: '2026-11-14T09:00:00.000Z',
      steps: [{ stepId: 'demande', startedAt: '2026-11-14T09:00:00.000Z' }],
    },
  ],
}));
jest.mock('@/data/project-view', () => ({
  useAllProjects: () => [
    { project: { id: 'p1', name: 'Entrepôt Nord', createdAt: '2026-12-01' }, role: 'chef' },
    { project: { id: 'p2', name: 'Accueil des arrivants', createdAt: '2026-12-02' }, role: 'collaborateur' },
  ],
}));

describe('Tableau de bord web', () => {
  beforeEach(() => {
    jest.mocked(router.push).mockClear();
    jest.mocked(router.navigate).mockClear();
  });

  it('donne les chiffres clés, sans compter les exemples', async () => {
    await render(<WebDashboard />);

    expect(screen.getByRole('header', { name: 'Tableau de bord' })).toBeOnTheScreen();
    expect(screen.getByText('process')).toBeOnTheScreen();
    expect(screen.getAllByText('2').length).toBeGreaterThan(0);
    expect(screen.getByText('à corriger')).toBeOnTheScreen();
    expect(screen.getByText('demandes en cours')).toBeOnTheScreen();
  });

  it('ouvre les alertes et la demande à reprendre', async () => {
    await render(<WebDashboard />);

    await fireEvent.press(screen.getByRole('link', { name: '2 nouvelles alertes du partage' }));
    expect(router.push).toHaveBeenCalledWith('/alertes');
    expect(screen.getByRole('button', { name: /^Reprendre\. Demande de matériel/ })).toBeOnTheScreen();
  });

  it('liste les projets avec le rôle et le nombre de process', async () => {
    await render(<WebDashboard />);

    await fireEvent.press(screen.getByRole('link', { name: 'Entrepôt Nord, 1 process · Chef' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/projet/[id]', params: { id: 'p1' } });
    expect(
      screen.getByRole('link', { name: 'Accueil des arrivants, aucun process · Collaborateur' }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('link', { name: 'Tous les projets' }));
    expect(router.navigate).toHaveBeenCalledWith('/projets');
  });
});
