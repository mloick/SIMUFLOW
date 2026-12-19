import type { ReactNode } from 'react';

import type { FormTemplate } from '@/import/tableau';

export type FormEditorLayoutProps = {
  /** Le brouillon du formulaire, tel qu'il est en train d'être modifié. */
  form: FormTemplate;
  /** Le numéro de la question ouverte dans l'éditeur. */
  currentN: number | undefined;
  /** Ouvre une question dans l'éditeur. */
  onSelect: (n: number) => void;
  /** L'éditeur lui-même (une question à la fois). */
  children: ReactNode;
};

/**
 * Autour de l'éditeur de formulaire. Sur le téléphone, rien n'est ajouté :
 * l'éditeur s'affiche seul, comme toujours. La version web
 * (`form-editor-layout.web.tsx`) ajoute sur grand écran la liste des questions
 * à gauche et l'aperçu en direct à droite.
 */
export function FormEditorLayout({ children }: FormEditorLayoutProps) {
  return <>{children}</>;
}
