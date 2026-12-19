/**
 * Panneau de gauche de la connexion, version web sur grand écran
 * (`sign-in-hero.web.tsx`). Sur le téléphone, la connexion garde son
 * illustration en haut : ce panneau n'existe pas et l'écran ne change pas.
 */

/** La connexion s'affiche-t-elle en deux colonnes ? Jamais sur le téléphone. */
export function useWideSignIn(): boolean {
  return false;
}

export function SignInHero() {
  return null;
}
