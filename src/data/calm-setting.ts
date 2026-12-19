/**
 * Bouton « Animations réduites » de la barre du haut, dans la version web :
 * coupe les reflets animés, les bulles qui flottent au fond, la 3D et les
 * transitions. Gardé dans le navigateur (localStorage). L'app sur téléphone
 * ne l'utilise pas : elle suit le réglage du système.
 */

import { useSyncExternalStore } from 'react';

import '@/backend/local-storage';

const KEY = 'simuflow.animations-reduites';
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return globalThis.localStorage?.getItem(KEY) === 'oui';
  } catch {
    return false;
  }
}

let calm = read();

export function isCalmMode(): boolean {
  return calm;
}

export function setCalmMode(next: boolean) {
  calm = next;
  try {
    if (next) globalThis.localStorage?.setItem(KEY, 'oui');
    else globalThis.localStorage?.removeItem(KEY);
  } catch {
    // Le choix vaut pour cette session seulement.
  }
  listeners.forEach((listener) => listener());
}

export function useCalmMode(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isCalmMode,
    isCalmMode,
  );
}
