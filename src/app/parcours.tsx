import { Redirect } from 'expo-router';

/**
 * « Parcours complet » : écran de la version web seulement (`parcours.web.tsx`).
 * Sur le téléphone, le chemin mène au formulaire affiché.
 */
export default function ParcoursNative() {
  return <Redirect href="/formulaire" />;
}
