/**
 * Tests de la version web, étape 6 : la recherche de la palette de commandes
 * (Ctrl K), la source d'import d'un fichier déposé sur la fenêtre, et
 * l'entrée Alertes du menu avec son nombre de non lues.
 */

import { describe, expect, it, jest } from '@jest/globals';
import { render, renderHook, screen } from '@testing-library/react-native';

import { normalize, paletteResults, type PaletteEntry } from '@/components/command-palette';
import { RailItem, railIndexFor } from '@/components/web-rail';
import { dropFiles, hasDropTarget, kindOfDroppedFile, useDroppedFiles } from '@/data/dropped-files';

const entry = (key: string, group: PaletteEntry['group'], label: string, detail?: string): PaletteEntry => ({
  key,
  group,
  label,
  detail,
  icon: 'add',
  href: '/',
});

describe('Palette de commandes', () => {
  const entries = [
    entry('a', 'actions', 'Nouveau projet'),
    entry('p1', 'processes', 'Réception des marchandises'),
    entry('p2', 'processes', 'Demande de congés', 'Julie Martin'),
    entry('j1', 'projects', 'Entrepôt Nord', 'Réception, contrôle et expédition'),
  ];

  it('compare sans majuscules ni accents', () => {
    expect(normalize('  Équipe Réception ')).toBe('equipe reception');
  });

  it('garde les entrées qui contiennent tous les mots tapés, dans le libellé ou le détail', () => {
    expect(paletteResults('reception', entries).map((item) => item.key)).toEqual(['p1', 'j1']);
    expect(paletteResults('conges julie', entries).map((item) => item.key)).toEqual(['p2']);
    expect(paletteResults('', entries)).toHaveLength(4);
    expect(paletteResults('introuvable', entries)).toEqual([]);
  });

  it('montre six résultats au plus par groupe', () => {
    const many = Array.from({ length: 10 }, (_, index) => entry(`p${index}`, 'processes', `Process ${index}`));
    expect(paletteResults('process', many)).toHaveLength(6);
  });
});

describe('Fichier déposé sur la fenêtre', () => {
  it('choisit la source d’import d’après l’extension', () => {
    expect(kindOfDroppedFile('achats.drawio')).toBe('drawio');
    expect(kindOfDroppedFile('demande.BPMN')).toBe('bpmn');
    expect(kindOfDroppedFile('conges.vsdx')).toBe('visio');
    expect(kindOfDroppedFile('template.xlsx')).toBe('tableau');
    expect(kindOfDroppedFile('export.json')).toBe('json');
    expect(kindOfDroppedFile('process.txt')).toBe('texte');
    expect(kindOfDroppedFile('photo.png')).toBeNull();
  });

  it('remet les fichiers à l’écran d’import, déposés avant ou après son ouverture', async () => {
    const asset = { name: 'achats.drawio', uri: 'blob:1', lastModified: 0 };
    dropFiles([asset]);
    const onFiles = jest.fn();
    const { unmount } = await renderHook(() => useDroppedFiles(onFiles));
    expect(onFiles).toHaveBeenCalledWith([asset]);
    expect(hasDropTarget()).toBe(true);

    dropFiles([{ name: 'demande.bpmn', uri: 'blob:2', lastModified: 0 }]);
    expect(onFiles).toHaveBeenCalledTimes(2);

    await unmount();
    expect(hasDropTarget()).toBe(false);
  });
});

describe('Entrée Alertes du menu', () => {
  it('allume l’entrée Alertes et affiche le nombre de non lues', async () => {
    expect(railIndexFor('/alertes')).toBe(4);
    await render(<RailItem icon="notifications" label="Alertes" badge={3} />);
    expect(screen.getByRole('tab', { name: 'Alertes, 3' })).toBeOnTheScreen();
    expect(screen.getByText('3')).toBeOnTheScreen();
  });
});
