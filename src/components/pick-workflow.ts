import * as DocumentPicker from 'expo-document-picker';

import { readWorkflowFile } from '@/data/form-chain';
import type { LinkedWorkflow } from '@/data/form-store';
import { ImportError } from '@/import';
import { findFormLink, type FormTemplate } from '@/import/tableau';

/**
 * Choisit le fichier d'un workflow à lier au formulaire : un classeur SLA / OLA
 * dont les situations sont des choix du formulaire, ou un process. `null` si
 * l'utilisateur annule ; `ImportError` (avec `noLink`) si le lien est impossible.
 */
export async function pickWorkflowFor(form: FormTemplate, noLink: string): Promise<LinkedWorkflow | null> {
  const selection = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
  if (selection.canceled) return null;
  const next = await readWorkflowFile(selection.assets[0]);
  if (next.kind === 'situations' && !findFormLink(form, next.situations)) throw new ImportError(noLink);
  return next;
}
