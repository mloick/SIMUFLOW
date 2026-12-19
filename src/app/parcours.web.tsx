import { Redirect, Stack } from 'expo-router';

import { OceanParcours } from '@/components/web/ocean-parcours';
import { useOceanFrame } from '@/components/web-shell';

/**
 * « Parcours complet » d'une demande, version web : la vue « parcours » de la
 * maquette, dans le cadre Océan. Sur le navigateur d'un téléphone, le
 * formulaire affiché, comme dans l'app.
 */
export default function ParcoursWeb() {
  const frame = useOceanFrame();
  if (!frame) return <Redirect href="/formulaire" />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <div className="scrollv">
        <OceanParcours />
      </div>
    </>
  );
}
