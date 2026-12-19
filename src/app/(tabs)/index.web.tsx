import { StyleSheet, useWindowDimensions, View } from 'react-native';

import ProcessListScreen from '@/components/process-list-screen';
import { WebDashboard } from '@/components/web-dashboard';

/**
 * Onglet Process, version web (ce fichier ne sert que dans le navigateur ;
 * le téléphone garde `index.tsx`). Sur un écran assez large, le tableau de
 * bord s'affiche à droite de la liste ; sinon, la liste seule, comme avant.
 */

/** Largeur (points) à partir de laquelle la liste et le tableau de bord tiennent côte à côte. */
const SIDE_BY_SIDE_MIN = 1180;

export default function ProcessListWeb() {
  const { width } = useWindowDimensions();
  if (width < SIDE_BY_SIDE_MIN) return <ProcessListScreen />;
  return (
    <View style={styles.row}>
      <View style={styles.list}>
        <ProcessListScreen />
      </View>
      <WebDashboard />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  list: { flex: 1, minWidth: 0 },
});
