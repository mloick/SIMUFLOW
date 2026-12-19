import type { ReactNode } from 'react';

/**
 * Cadre de l'app autour de tous les écrans. Sur le téléphone, il ne fait rien :
 * les écrans s'affichent exactement comme avant. La version navigateur
 * (`web-shell.web.tsx`) y ajoute le menu latéral sur grand écran.
 */
export function WebShell({ children }: { children: ReactNode }) {
  return children;
}

/** Fond des écrans de la pile de navigation : sur le téléphone, celui du thème (rien ne change). */
export function useScreenBackground(color: string): string {
  return color;
}

/** Le cadre Océan est-il affiché (grand écran du navigateur) ? Jamais sur le téléphone. */
export function useOceanFrame(): boolean {
  return false;
}
