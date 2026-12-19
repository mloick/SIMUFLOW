import type { ReactNode } from 'react';

/**
 * Cadre de l'app autour de tous les écrans. Sur le téléphone, il ne fait rien :
 * les écrans s'affichent exactement comme avant. La version navigateur
 * (`web-shell.web.tsx`) y ajoute le menu latéral sur grand écran.
 */
export function WebShell({ children }: { children: ReactNode }) {
  return children;
}
