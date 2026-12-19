import { router, Stack, useLocalSearchParams } from 'expo-router';

import { useWideSignIn } from '@/components/sign-in-hero';
import SignInScreen from '@/components/sign-in-screen';
import { OceanSignIn } from '@/components/web/ocean-sign-in';

/**
 * Connexion, version web. Sur grand écran : la page Océan de la maquette
 * (`OceanSignIn`). Sur un écran étroit : l'écran du téléphone.
 */
export default function SignInWeb() {
  const wide = useWideSignIn();
  const launch = useLocalSearchParams<{ lancement?: string }>().lancement === '1';
  if (!wide) return <SignInScreen />;
  // Après la connexion, ou sans compte : la présentation au premier lancement, sinon l'écran d'avant.
  const leave = () => {
    if (launch) router.replace('/bienvenue');
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <OceanSignIn onDone={leave} />
    </>
  );
}
