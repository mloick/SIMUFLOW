import { Stack, useLocalSearchParams } from 'expo-router';

import ProcessDetailScreen from '@/components/process-detail-screen';
import { OceanWorkspace } from '@/components/web/ocean-workspace';
import { useOceanFrame } from '@/components/web-shell';
import { getProcess, useImportedProcesses } from '@/data/process-store';
import { useT } from '@/i18n';

/**
 * Écran d'un process dans le navigateur. Dans le cadre Océan (grand écran),
 * l'espace de travail à onglets de la maquette ; sinon l'écran du téléphone.
 */
export default function ProcessScreenWeb() {
  const frame = useOceanFrame();
  const { id } = useLocalSearchParams<{ id: string }>();
  // Lu dans la liste du hook : après une modification, le process affiché suit.
  const imported = useImportedProcesses();
  const process = imported.find((item) => item.id === id) ?? getProcess(id);
  const t = useT();
  if (!frame) return <ProcessDetailScreen />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: process?.name ?? '' }} />
      {process ? (
        <OceanWorkspace key={process.id} process={process} />
      ) : (
        <div className="scrollv">
          <p className="p">{t.webProcess.notFound}</p>
        </div>
      )}
    </>
  );
}
