import { Redirect } from 'expo-router';

import { OceanForms } from '@/components/web/ocean-forms';
import { useOceanFrame } from '@/components/web-shell';

/**
 * Rubrique « Formulaires » de la version web : la bibliothèque des
 * formulaires gardés et le formulaire choisi, comme dans la maquette Océan
 * (`OceanForms`). Le navigateur d'un téléphone renvoie au Profil, où sont les
 * formulaires ; l'app utilise `formulaires.tsx` (renvoie aussi au Profil).
 */
export default function FormsScreen() {
  const frame = useOceanFrame();
  if (!frame) return <Redirect href="/profil" />;
  return (
    <div className="scrollv">
      <OceanForms />
    </div>
  );
}
