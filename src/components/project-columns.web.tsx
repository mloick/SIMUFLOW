import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { Spacing } from '@/constants/theme';

/**
 * Écran d'un projet, version web (refonte web, étape 4) : à partir de
 * `TWO_COLUMNS_MIN`, les process du projet à gauche et l'équipe à droite ;
 * en dessous, l'un sous l'autre, comme sur le téléphone.
 */

/** Largeur de la fenêtre (points) à partir de laquelle l'équipe passe à droite. */
export const TWO_COLUMNS_MIN = 1180;
/** Largeur de la colonne de l'équipe. */
const SIDE_WIDTH = 380;
/** Largeur maximale du contenu sur deux colonnes. */
const WIDE_CONTENT_MAX = 1240;

export function ProjectColumns({ main, side }: { main: ReactNode; side: ReactNode }) {
  const { width } = useWindowDimensions();
  if (width < TWO_COLUMNS_MIN) {
    return (
      <>
        {main}
        {side}
      </>
    );
  }
  return (
    <View style={styles.row}>
      <View style={styles.main}>{main}</View>
      <View style={styles.side}>{side}</View>
    </View>
  );
}

export function useProjectContentStyle(): ViewStyle | undefined {
  const { width } = useWindowDimensions();
  return width >= TWO_COLUMNS_MIN ? styles.wide : undefined;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.four },
  main: { flex: 1, minWidth: 0, gap: Spacing.three - Spacing.one },
  side: { width: SIDE_WIDTH, gap: Spacing.three - Spacing.one },
  wide: { maxWidth: WIDE_CONTENT_MAX, paddingHorizontal: Spacing.four },
});
