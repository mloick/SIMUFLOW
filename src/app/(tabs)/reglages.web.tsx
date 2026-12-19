import { useLocalSearchParams } from 'expo-router';

import SettingsScreen from '@/components/settings-screen';
import { OceanSettings } from '@/components/web/ocean-settings';
import { useOceanFrame } from '@/components/web-shell';

/**
 * Onglet Réglages, version web. Dans le cadre Océan : la page de la maquette
 * (`OceanSettings`) ; « Tous les réglages » (`?tous=1`) et le navigateur d'un
 * téléphone gardent l'écran complet.
 */
export default function SettingsWeb() {
  const { tous } = useLocalSearchParams<{ tous?: string }>();
  if (!useOceanFrame() || tous) return <SettingsScreen />;
  return (
    <div className="scrollv">
      <OceanSettings />
    </div>
  );
}
