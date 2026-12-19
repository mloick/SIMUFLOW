import type { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';

/**
 * Mise en page de l'écran d'un projet. Sur le téléphone, la partie principale
 * puis l'équipe, l'une sous l'autre, comme toujours. La version web
 * (`project-columns.web.tsx`) les met côte à côte sur grand écran.
 */
export function ProjectColumns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <>
      {main}
      {side}
    </>
  );
}

/** Style en plus du contenu de l'écran : rien sur le téléphone. */
export function useProjectContentStyle(): ViewStyle | undefined {
  return undefined;
}
