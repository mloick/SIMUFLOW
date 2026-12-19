import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import FormEditorScreen from '@/components/form-editor-screen';
import { OceanFormEditor } from '@/components/web/ocean-form-editor';
import { useOceanFrame } from '@/components/web-shell';
import { getShownForm } from '@/data/form-store';

/**
 * « Modifier le formulaire », version web. Dans le cadre Océan : l'éditeur de
 * la maquette (`OceanFormEditor`, onglets La question / Quand l'afficher /
 * Workflow, aperçu en direct). Avec `?tous=1`, sans formulaire ou sur le
 * navigateur d'un téléphone : l'écran du téléphone, avec toutes les options.
 */
export default function FormEditorWeb() {
  const { tous } = useLocalSearchParams<{ tous?: string }>();
  const frame = useOceanFrame();
  const [shown] = useState(getShownForm);
  if (!frame || tous || !shown) return <FormEditorScreen />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <div className="scrollv">
        <OceanFormEditor shown={shown} />
      </div>
    </>
  );
}
