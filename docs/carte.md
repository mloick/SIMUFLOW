# Carte du code

Une page pour se repérer vite, avant de lire le code. Le détail est dans [technique.md](technique.md).

## Où est quoi

| Je cherche… | Dossier ou fichier |
| --- | --- |
| Un écran | `src/app/` (un fichier = une route Expo Router ; onglets dans `(tabs)/`) |
| Un morceau d'écran réutilisé | `src/components/` |
| Un texte affiché (français / anglais) | `src/i18n/messages/` : `fr.ts` et `en.ts` (base, Profil, connexion), `fr-ecrans.ts` et `en-ecrans.ts` (tous les autres écrans, un bloc par écran) |
| Les règles d'un process (types, diagnostic, chemins, avis, alertes, fusion de deux versions) | `src/domain/` (TypeScript pur, sans React) |
| Le moteur de simulation, le schéma, les familles de chemins | `src/simulation/` |
| La lecture d'un fichier (draw.io, BPMN, Visio, JSON, texte) | `src/import/` ; tableaux Excel et CSV dans `src/import/tableau/` |
| L'export (PDF, draw.io, BPMN, JSON) | `src/export/` |
| Le Scanner (photo → tableau → process) | `src/scan/` et `modules/text-recognition/` (Swift, Kotlin, web) |
| Les données gardées sur le téléphone, la synchronisation | `src/data/` (`process-store.ts`, `cloud-sync.ts`, `*-store.ts`) ; projets dans `project-store.ts` et `project-sync.ts`, projets d'équipe dans `team-projects-store.ts`, vue commune avec le rôle dans `project-view.ts` |
| Le serveur Supabase (compte, process, projets, profil, partage, liens) | `src/backend/` ; tables et règles dans `supabase/migrations/`, leurs tests dans `supabase/tests/` |
| Le suivi en vrai, les jours ouvrés, les rappels, le mode Délais (chronos SLA / OLA, bilan) | `src/tracking/` (`delays.ts`) et `src/notifications/` ; règles du SLA dans `src/domain/delays.ts` |
| Les raccourcis Siri (App Intents, iOS) | `plugins/raccourcis-siri/Raccourcis.swift`, ajouté au projet iOS par `plugins/with-raccourcis-siri.js` |
| Un formulaire et son workflow lié (lier, changer, délier) | `src/app/formulaire.tsx` (téléphone), `src/components/web/ocean-forms.tsx` (web) ; état dans `src/data/form-store.ts`, choix du fichier dans `src/components/pick-workflow.ts` |
| Simuler sur le web (une seule carte : onglet Simuler, suivi auto, étape à corriger d'un clic) | `src/components/web/ocean-workspace.tsx` (`Simulate`, `StepPanel`), `src/components/web/ocean-diagram.tsx` ; `/simulation/[id]` y redirige |
| Modifier un process sur le web (éditeur en trois colonnes, réglages d'une étape partagés avec la simulation) | `src/components/web/ocean-process-editor.tsx`, `src/components/web/ocean-step-edit.tsx` ; route `src/app/process/modifier/[id].web.tsx` (téléphone : `src/components/process-editor-screen.tsx`) |
| Couleurs (4 palettes), police, espacements | `src/constants/theme.ts` ; palette choisie dans `src/data/palette-setting.ts` |
| Petites fonctions (pluriel, fichiers, partage, confirmation) | `src/utils/` (`.web.ts` = version navigateur) |
| Version web sur grand écran (cadre Océan de la maquette : menu, barre du haut, styles) | `src/components/web-shell.web.tsx`, `src/components/web/ocean.css` (sous `.sfw`, éléments du navigateur) ; écrans : `src/components/web/ocean-*.tsx` (tableau de bord, liste et espace de travail des process, projets, formulaires, éditeur de formulaire, parcours complet, lien de consultation, importer, scanner, réglages, compte, connexion) |

## Règles à suivre

- **Textes** : jamais de texte en dur dans un écran. `const t = useT()` dans un composant, et on passe `t` aux fonctions d'aide. `getT()` seulement hors d'un écran (messages d'erreur, notifications). Ajouter la clé dans `fr-ecrans.ts` puis dans `en-ecrans.ts` : TypeScript signale celle qui manque.
- **React Compiler** est activé : un `getT()` pendant l'affichage garde l'ancienne langue, et un `useMemo` qui produit du texte a `t` dans ses dépendances.
- **Confirmation** : `confirmAction(titre, message, bouton, action, t.common.cancel)`.
- **Natif** : pas de `ios/` ni `android/` à la main ; tout passe par `app.json`. Une dépendance s'ajoute avec `npx expo install`.
- **Documentation** : toute modification du code met à jour, dans la même PR, `README.md`, `README.fr.md`, `docs/technique.md`, `docs/fonctionnalites.md` (l'état en une ligne) et le manuel `docs/site/manuel/index.html` (les guides pour l'utilisateur) avec sa traduction `docs/site/en/manual/index.html`, plus une capture `docs/captures/etape-<n>-<sujet>.png` si un écran change (voir `CLAUDE.md`).
- **Exemples fictifs** uniquement.

## Avant une pull request

```bash
npx tsc --noEmit   # types
npx expo lint      # lint
npx jest           # tests (l'app y est lue en français)
```

## Pièges connus

- Après chaque push, une GitHub Action peut ajouter un commit « Mettre à jour la documentation » sur la branche : récupérer la branche avant de pousser à nouveau.
- Dans le conteneur cloud, `npx expo start --web` ne recharge pas les fichiers modifiés : relancer le serveur avant une capture.
- Un script SQL dans `supabase/migrations/` passe sur la base par la CLI Supabase, lancée par Loïck sur son Mac après la fusion (`npm run db:etat`, puis `npm run db:envoyer`, qui lancent la CLI 3.2.0 par `npx` sur le projet relié) : le dire dans la PR. Un nouveau script garde le format `<14 chiffres>_<nom>.sql`, avec une date plus récente que le dernier. Ses tests (`supabase/tests/*.sql`) se lancent à la main sur un PostgreSQL local vide (`psql -v ON_ERROR_STOP=1 -f …`), ils ne sont pas dans la CI.
- La version web (`site.yml`) se publie à chaque fusion sur `main`, en environ 2 minutes.
- `garder-serveur-eveille.yml` appelle la base chaque jour pour que Supabase ne la mette pas en pause ; il lit `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` dans `src/backend/config.ts` : ne pas renommer ces constantes.
