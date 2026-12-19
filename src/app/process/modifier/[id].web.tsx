import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import ProcessEditorScreen from '@/components/process-editor-screen';
import { OceanProcessEditor } from '@/components/web/ocean-process-editor';
import { useOceanFrame } from '@/components/web-shell';
import { getProcess, isImported } from '@/data/process-store';

/**
 * « Modifier le process », version web. Dans le cadre Océan : l'éditeur
 * organisé comme celui des formulaires (`OceanProcessEditor` : liste des
 * étapes, onglets L'étape / Après / Délais, schéma en direct, Essayer). Sur
 * le navigateur d'un téléphone, ou pour un process qui n'est pas à vous :
 * l'écran du téléphone.
 */
export default function ProcessEditorWeb() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const frame = useOceanFrame();
  // Lu une fois : le brouillon part de la version enregistrée à l'ouverture.
  const [process] = useState(() => getProcess(id));
  if (!frame || !process || !isImported(id)) return <ProcessEditorScreen />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: process.name }} />
      <div className="scrollv">
        <OceanProcessEditor process={process} />
      </div>
    </>
  );
}
