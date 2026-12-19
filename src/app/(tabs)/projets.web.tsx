import ProjectsTabScreen from '@/components/projects-tab-screen';
import { OceanProjects } from '@/components/web/ocean-projects';
import { useOceanFrame } from '@/components/web-shell';

/**
 * Onglet Projets, version web (ce fichier ne sert que dans le navigateur ;
 * le téléphone garde `projets.tsx`). Dans le cadre Océan, la grille de cartes
 * de la maquette ; sinon, la liste du téléphone.
 */
export default function ProjectsTabWeb() {
  return useOceanFrame() ? (
    <div className="scrollv">
      <OceanProjects />
    </div>
  ) : (
    <ProjectsTabScreen />
  );
}
