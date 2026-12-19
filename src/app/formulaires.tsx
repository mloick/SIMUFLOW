import { Redirect } from 'expo-router';

/**
 * Rubrique « Formulaires » de la version web (`formulaires.web.tsx`). Sur le
 * téléphone, les formulaires gardés sont dans le Profil : ce chemin y mène.
 */
export default function FormsScreen() {
  return <Redirect href="/profil" />;
}
