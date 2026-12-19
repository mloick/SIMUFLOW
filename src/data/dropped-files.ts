import type { DocumentPickerAsset } from 'expo-document-picker';
import { useEffect, useRef } from 'react';

/**
 * Fichiers déposés sur la fenêtre de la version web (refonte web, étape 6).
 * Le cadre web (`web-shell.web.tsx`) les dépose ici puis ouvre l'import ;
 * l'écran d'import les lit comme s'ils venaient du sélecteur de fichiers.
 * Sur le téléphone, rien ne dépose de fichier : la liste reste vide.
 */

type Listener = (assets: DocumentPickerAsset[]) => void;

let pending: DocumentPickerAsset[] = [];
let listener: Listener | null = null;

/** Dépose des fichiers : l'écran d'import ouvert les reçoit tout de suite, sinon à son ouverture. */
export function dropFiles(assets: DocumentPickerAsset[]): void {
  if (assets.length === 0) return;
  if (listener) listener(assets);
  else pending = assets;
}

/** Les fichiers déposés avant l'ouverture de l'écran d'import, une seule fois. */
function takePending(): DocumentPickerAsset[] {
  const waiting = pending;
  pending = [];
  return waiting;
}

/** Y a-t-il un écran d'import ouvert pour recevoir les fichiers ? */
export function hasDropTarget(): boolean {
  return listener !== null;
}

/** L'écran d'import reçoit les fichiers déposés, ceux d'avant son ouverture compris. */
export function useDroppedFiles(onFiles: Listener): void {
  const latest = useRef(onFiles);
  useEffect(() => {
    latest.current = onFiles;
  });
  useEffect(() => {
    const receive: Listener = (assets) => latest.current(assets);
    listener = receive;
    const waiting = takePending();
    if (waiting.length > 0) receive(waiting);
    return () => {
      if (listener === receive) listener = null;
    };
  }, []);
}

/** Un fichier du navigateur, sous la forme que donne le sélecteur de fichiers. */
export function assetFromFile(file: File): DocumentPickerAsset {
  return {
    name: file.name,
    uri: URL.createObjectURL(file),
    size: file.size,
    mimeType: file.type || undefined,
    lastModified: file.lastModified,
    file,
  };
}

/** La source d'import qui lit ce fichier, d'après son extension ; `null` si aucune. */
export function kindOfDroppedFile(name: string): 'drawio' | 'bpmn' | 'visio' | 'json' | 'tableau' | 'texte' | null {
  const extension = name.toLowerCase().split('.').pop() ?? '';
  if (['drawio', 'xml'].includes(extension)) return 'drawio';
  if (extension === 'bpmn') return 'bpmn';
  if (extension === 'vsdx') return 'visio';
  if (extension === 'json') return 'json';
  if (['xlsx', 'xls', 'csv'].includes(extension)) return 'tableau';
  if (extension === 'txt') return 'texte';
  return null;
}
