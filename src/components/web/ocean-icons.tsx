/**
 * Icônes de la version web, dessinées comme dans la maquette « Océan » (traits
 * arrondis de 2 px sur une grille de 24). Éléments du navigateur (`<svg>`) :
 * ce fichier n'est importé que par des fichiers `.web.tsx`.
 */

const PATHS = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="2" />
      <rect x="14" y="3" width="7" height="5" rx="2" />
      <rect x="14" y="12" width="7" height="9" rx="2" />
      <rect x="3" y="16" width="7" height="5" rx="2" />
    </>
  ),
  process: (
    <>
      <rect x="3" y="4" width="7" height="6" rx="1.5" />
      <rect x="14" y="14" width="7" height="6" rx="1.5" />
      <path d="M6.5 10v4a3 3 0 003 3H14" />
    </>
  ),
  projects: <path d="M3 7h6l2 2h10v10H3z" />,
  forms: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </>
  ),
  import: <path d="M12 15V3M7 8l5-5 5 5M5 14v6h14v-6" />,
  scanner: <path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10" />,
  settings: (
    <>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </>
  ),
  pulse: <path d="M5 12h3l2-5 4 10 2-5h3" />,
  bell: <path d="M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4" />,
} as const;

export type OceanIconName = keyof typeof PATHS;

export function OceanIcon({ name, size = 20, stroke = 2 }: { name: OceanIconName; size?: number; stroke?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

/** Le logo SimuFlow dans sa tuile blanche, comme en tête du menu de la maquette. */
export function OceanLogoTile() {
  return (
    <span className="logo-tile">
      <svg width="28" height="28" viewBox="36 36 168 180" aria-hidden="true">
        <path
          d="M80 64 H150 A30 30 0 0 1 150 124 H90 A30 30 0 0 0 90 184 H160"
          fill="none"
          stroke="#007ec5"
          strokeWidth="18"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="64" cy="64" r="18" fill="#0b2540" />
        <path d="M160 164 L190 184 L160 204 Z" fill="#007ec5" stroke="#007ec5" strokeWidth="6" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
