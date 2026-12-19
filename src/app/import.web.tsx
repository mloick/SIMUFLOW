import { Stack, useLocalSearchParams } from 'expo-router';

import ImportScreen from '@/components/import-screen';
import { OceanImport } from '@/components/web/ocean-import';
import { useOceanFrame } from '@/components/web-shell';

/**
 * Import, version web. Dans le cadre Océan, sans source choisie : la page
 * « Ajouter un process » de la maquette (dépôt, tuiles). Un fichier choisi ou
 * déposé, ou une source (`?source=`), ouvre l'écran d'import qui le lit.
 */
export default function ImportWeb() {
  const { source } = useLocalSearchParams<{ source?: string }>();
  const frame = useOceanFrame();
  if (!frame || source) return <ImportScreen />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <div className="scrollv">
        <OceanImport />
      </div>
    </>
  );
}
