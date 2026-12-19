import { Stack, useLocalSearchParams } from 'expo-router';

import ProjectScreen from '@/components/project-screen';
import { OceanProject } from '@/components/web/ocean-projects';
import { useOceanFrame } from '@/components/web-shell';
import { useAllProjects } from '@/data/project-view';

/**
 * Écran d'un projet, version web. Dans le cadre Océan : la page de la maquette
 * (colonnes À relire / Correction / Validé, matrice process × acteur, équipe).
 * Sinon, ou si le projet est introuvable, l'écran du téléphone.
 */
export default function ProjectWeb() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const view = useAllProjects().find((item) => item.project.id === id);
  const frame = useOceanFrame();
  if (!frame || !view) return <ProjectScreen />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <div className="scrollv">
        <OceanProject key={view.project.id} view={view} />
      </div>
    </>
  );
}
