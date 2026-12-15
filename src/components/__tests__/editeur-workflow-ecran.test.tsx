/**
 * Test d'écran : l'éditeur de workflow en frise. On touche une étape, la barre
 * d'actions apparaît ; « Plus d'infos » ouvre ses réglages ; « Après » ajoute une
 * étape ; « Enregistrer » garde le brouillon.
 */

import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import EditProcessScreen from '@/app/process/modifier/[id]';
import { updateImportedProcess } from '@/data/process-store';
import type { Process } from '@/domain';

const process: Process = {
  id: 'demande-materiel',
  name: 'Demande de matériel',
  steps: [
    { id: 'a', kind: 'start', title: 'Remplir la demande', actor: 'Demandeur' },
    { id: 'b', kind: 'decision', title: 'Le responsable est d’accord ?', actor: 'Responsable' },
    { id: 'c', kind: 'task', title: 'Commander le matériel', actor: 'Achats' },
    { id: 'd', kind: 'end', title: 'Prévenir le demandeur', actor: 'Responsable' },
  ],
  links: [
    { id: 'l1', from: 'a', to: 'b' },
    { id: 'l2', from: 'b', to: 'c', label: 'oui' },
    { id: 'l3', from: 'b', to: 'd', label: 'non' },
    { id: 'l4', from: 'c', to: 'd' },
  ],
};

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ id: 'demande-materiel' }),
  Stack: {
    Screen: ({ options }: { options: { headerLeft?: () => ReactNode; headerRight?: () => ReactNode } }) => (
      <>
        {options.headerLeft?.()}
        {options.headerRight?.()}
      </>
    ),
  },
}));
jest.mock('@/data/process-store', () => ({
  getProcess: () => process,
  isImported: () => true,
  updateImportedProcess: jest.fn(),
}));
// Le vrai schéma a besoin des gestes natifs : on le remplace par une étape à toucher.
jest.mock('@/components/process-diagram', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    ProcessDiagram: ({
      accessibilityLabel,
      onPressStep,
    }: {
      accessibilityLabel: string;
      onPressStep?: (id: string) => void;
    }) => (
      <View accessibilityLabel={accessibilityLabel}>
        <Pressable onPress={() => onPressStep?.('c')}>
          <Text>étape c du schéma</Text>
        </Pressable>
      </View>
    ),
  };
});
jest.mock('@/data/rules-store', () => ({ learnFromCorrection: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('Éditeur de workflow en frise', () => {
  beforeEach(() => {
    jest.mocked(updateImportedProcess).mockClear();
  });

  it('montre la frise avec les suites d’une décision, sans barre d’actions au départ', async () => {
    await render(<EditProcessScreen />);
    expect(screen.getByText('Remplir la demande')).toBeOnTheScreen();
    expect(screen.getByText('oui')).toBeOnTheScreen();
    expect(screen.getByText('non')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Plus d’infos' })).toBeNull();
  });

  it('renomme une étape depuis le panneau « Plus d’infos », puis enregistre', async () => {
    await render(<EditProcessScreen />);
    await fireEvent.press(screen.getByRole('button', { name: '3. Commander le matériel' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Plus d’infos' }));
    expect(screen.getByText('Qui s’en occupe ?')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Titre de l’étape'), 'Commander le nouvel ordinateur');
    await fireEvent.press(screen.getByRole('button', { name: 'C’est bon' }));
    await fireEvent.press(screen.getByText('Enregistrer'));
    const saved = jest.mocked(updateImportedProcess).mock.calls[0][0] as Process;
    expect(saved.steps.find((step) => step.id === 'c')?.title).toBe('Commander le nouvel ordinateur');
  });

  it('« Après » ajoute une étape juste après celle choisie', async () => {
    await render(<EditProcessScreen />);
    await fireEvent.press(screen.getByRole('button', { name: '1. Remplir la demande' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Après' }));
    await fireEvent.press(screen.getByRole('button', { name: 'C’est bon' }));
    await fireEvent.press(screen.getByText('Enregistrer'));
    const saved = jest.mocked(updateImportedProcess).mock.calls[0][0] as Process;
    expect(saved.steps).toHaveLength(5);
    expect(saved.steps[1].kind).toBe('task');
  });

  it('passe au schéma, y choisit une étape, puis revient à la frise', async () => {
    await render(<EditProcessScreen />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Schéma' }));
    expect(screen.getByRole('tab', { name: 'Schéma' })).toBeSelected();
    expect(screen.getByText('Touchez une étape du schéma', { exact: false })).toBeOnTheScreen();
    expect(screen.getByLabelText('Schéma de', { exact: false })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Plus d’infos' })).toBeNull();
    // Toucher une étape du schéma la choisit : la barre d'actions apparaît.
    await fireEvent.press(screen.getByText('étape c du schéma'));
    await fireEvent.press(screen.getByRole('button', { name: 'Plus d’infos' }));
    expect(screen.getByDisplayValue('Commander le matériel')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'C’est bon' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Frise' }));
    expect(screen.getByRole('tab', { name: 'Frise' })).toBeSelected();
  });
});
