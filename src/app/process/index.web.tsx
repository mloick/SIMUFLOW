import ProcessListScreen from '@/components/process-list-screen';
import { OceanProcessList } from '@/components/web/ocean-process-list';
import { useOceanFrame } from '@/components/web-shell';

/**
 * Rubrique « Process » de la version web. Dans le cadre Océan : la grille de
 * cartes de la maquette ; sinon, la liste du téléphone.
 */
export default function ProcessListWeb() {
  return useOceanFrame() ? (
    <div className="scrollv">
      <OceanProcessList />
    </div>
  ) : (
    <ProcessListScreen />
  );
}
