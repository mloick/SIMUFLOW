import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { openViewLink, type ViewLinkView } from '@/backend/view-links';
import { useWideSignIn } from '@/components/sign-in-hero';
import ViewLinkScreen from '@/components/view-link-screen';
import { OceanViewLink } from '@/components/web/ocean-view-link';

/**
 * Lien de consultation, version web. Sur grand écran : la page Océan de la
 * maquette (`OceanViewLink`). Sur un écran étroit, ou si le lien ne s'ouvre
 * pas (introuvable, expiré) : l'écran du téléphone, qui affiche aussi l'erreur.
 */
export default function ViewLinkWeb() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const wide = useWideSignIn();
  const [view, setView] = useState<ViewLinkView | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!wide) return;
    openViewLink(token ?? '').then(setView, () => setFailed(true));
  }, [token, wide]);

  if (!wide || failed) return <ViewLinkScreen />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: view?.title }} />
      {view ? <OceanViewLink view={view} /> : <div className="sfw" aria-busy="true" />}
    </>
  );
}
