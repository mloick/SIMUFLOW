import { Stack, useLocalSearchParams } from 'expo-router';

import ProfileScreen from '@/components/profile-screen';
import { OceanAccount, useAccountEmail } from '@/components/web/ocean-account';
import { useOceanFrame } from '@/components/web-shell';

/**
 * Profil, version web. Dans le cadre Océan et avec un compte : la page
 * « Compte » de la maquette (`OceanAccount`). Sans compte, avec `?tous=1`
 * ou sur le navigateur d'un téléphone : l'écran complet du téléphone.
 */
export default function ProfileWeb() {
  const { tous } = useLocalSearchParams<{ tous?: string }>();
  const email = useAccountEmail();
  const frame = useOceanFrame();
  if (!frame || tous || email === null) return <ProfileScreen />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <div className="scrollv">
        <OceanAccount email={email} />
      </div>
    </>
  );
}
