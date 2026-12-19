import { useWindowDimensions } from 'react-native';

import ProjectsTabScreen from '@/components/projects-tab-screen';
import { WebProjects } from '@/components/web-projects';
import { WIDE_SCREEN_MIN } from '@/components/web-rail';

/**
 * Onglet Projets, version web (ce fichier ne sert que dans le navigateur ;
 * le téléphone garde `projets.tsx`). Sur grand écran, les projets en grille
 * de cartes ; sinon, la liste du téléphone.
 */
export default function ProjectsTabWeb() {
  const { width } = useWindowDimensions();
  return width >= WIDE_SCREEN_MIN ? <WebProjects /> : <ProjectsTabScreen />;
}
