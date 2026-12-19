/**
 * Règles du menu latéral de la version web sur grand écran : à partir de
 * quelle largeur il s'affiche, ses rubriques, et laquelle allumer selon
 * l'écran ouvert. Le menu lui-même est dessiné par `web-shell.web.tsx`.
 * L'app sur téléphone ne charge pas ce fichier.
 */

/** Largeur d'écran (points) à partir de laquelle le web affiche le menu latéral au lieu de la barre du bas. */
export const WIDE_SCREEN_MIN = 900;

/** Les rubriques du menu, dans l'ordre : chacune avec les débuts de chemin qui l'allument. */
export const RAIL_SECTIONS = [
  { id: 'dashboard', href: '/', prefixes: [] },
  {
    id: 'process',
    href: '/process',
    prefixes: [
      '/process',
      '/simulation',
      '/suivi',
      '/export',
      '/partage',
      '/validation',
      '/ma-partie',
      '/partager-lien',
    ],
  },
  { id: 'projects', href: '/projets', prefixes: ['/projet'] },
  { id: 'forms', href: '/formulaires', prefixes: ['/formulaire', '/parcours'] },
  { id: 'import', href: '/import', prefixes: [] },
  { id: 'scanner', href: '/scanner', prefixes: [] },
  { id: 'settings', href: '/reglages', prefixes: ['/profil', '/mon-profil'] },
] as const;

export type RailSectionId = (typeof RAIL_SECTIONS)[number]['id'];

/**
 * La rubrique à allumer pour un chemin : la rubrique elle-même, ou l'écran
 * ouvert depuis elle (un process ouvre « Process », un projet « Projets »…).
 * -1 quand aucune ne correspond.
 */
export function railIndexFor(pathname: string): number {
  return RAIL_SECTIONS.findIndex(
    (section) =>
      pathname === section.href ||
      section.prefixes.some(
        (prefix: string) =>
          pathname === prefix || pathname.startsWith(prefix + '/') || pathname.startsWith(prefix + '-'),
      ),
  );
}

/** Chemins sans menu : les pages ouvertes par quelqu'un qui n'utilise pas l'app, et l'entrée dans l'app. */
const NO_RAIL_PREFIXES = ['/lien', '/voir', '/connexion', '/bienvenue', '/nouveau-mot-de-passe'];

/** Faut-il afficher le menu latéral sur ce chemin ? */
export function railShownFor(pathname: string): boolean {
  return !NO_RAIL_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));
}

/** Hauteur d'une rubrique (44) et écart entre deux (4) : l'indicateur glisse de cette hauteur par rubrique. */
export const RAIL_STEP = 48;
