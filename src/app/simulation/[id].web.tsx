import { Redirect, useLocalSearchParams } from 'expo-router';

import SimulationScreen from '@/components/simulation-screen';
import { useOceanFrame } from '@/components/web-shell';

/**
 * Simulation, version web. Dans le cadre Océan (grand écran), une seule carte
 * de simulation : l'onglet « Simuler » de l'espace de travail du process, avec
 * le suivi auto et l'étape à modifier d'un clic. Sinon, l'écran du téléphone.
 */
export default function SimulationWeb() {
  const frame = useOceanFrame();
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!frame) return <SimulationScreen />;
  return <Redirect href={{ pathname: '/process/[id]', params: { id, tab: 'simuler' } }} />;
}
