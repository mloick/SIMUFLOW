import ProcessListScreen from '@/components/process-list-screen';
import { OceanDashboard } from '@/components/web/ocean-dashboard';
import { useOceanFrame } from '@/components/web-shell';

/**
 * Premier écran de la version web (ce fichier ne sert que dans le navigateur ;
 * le téléphone garde `index.tsx`). Dans le cadre Océan (grand écran), le
 * tableau de bord de la maquette ; la liste des process est dans la rubrique
 * Process (`/process`). Sur le navigateur d'un téléphone, la liste, comme avant.
 */
export default function HomeWeb() {
  return useOceanFrame() ? <OceanDashboard /> : <ProcessListScreen />;
}
