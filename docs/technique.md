# Documentation technique

Ce document décrit le code de SimuFlow tel qu'il est aujourd'hui, pour un développeur qui veut le comprendre ou le reprendre. Il est mis à jour à chaque modification du code (voir la [partie 10](#10-mise-à-jour-de-la-documentation)). Pour ce que fait l'app, en termes simples : [le guide des fonctionnalités](fonctionnalites.md).

**Sommaire**

- [En bref](#en-bref) · [Architecture](#architecture) · [Structure du dépôt](#structure-du-dépôt) · [Commandes](#commandes)
1. [Cœur du simulateur](#1-cœur-du-simulateur) : modèle, diagnostic, chemins, moteur, schéma
2. [Lire un process : import](#2-lire-un-process--import) : draw.io, BPMN, Visio, JSON, Excel et CSV, règles apprises
3. [Scanner et module natif](#3-scanner-et-module-natif) : Swift avec Vision, Kotlin avec ML Kit, Tesseract sur le web ; raccourcis Siri (App Intents)
4. [Écrans](#4-écrans) : navigation, liste, import, formulaire, détail, éditeur, simulation, export
5. [Suivre une vraie demande](#5-suivre-une-vraie-demande) : jours ouvrés, mode Délais (SLA / OLA), rappels locaux
6. [Données et backend](#6-données-et-backend) : stockage local, synchronisation, Supabase
7. [Interface](#7-interface) : thème, identité, accessibilité
8. [Tests et CI](#8-tests-et-ci)
9. [Build et publication](#9-build-et-publication) : build de développement, EAS, version web, site
10. [Mise à jour de la documentation](#10-mise-à-jour-de-la-documentation)

Les passages les plus détaillés (règles de lecture fines, listes de tests) sont repliés sous **Détail** : ils se déplient au clic.

## En bref

Version 1.0 depuis le 31 octobre 2026, enrichie depuis. Tous les écrans de la maquette sont construits : liste des process, détail, import (draw.io, BPMN, Visio, JSON, Excel et CSV, texte, avec aperçu corrigeable), formulaires de demande, éditeur, simulation (pas à pas et tous les chemins), export (PDF, draw.io, BPMN, JSON), suivi d'une vraie demande, projets qui regroupent plusieurs process, scanner (module natif de lecture du texte), connexion et mot de passe oublié, présentation du premier lancement et profil. Le backend Supabase garde les comptes, les process, les règles de lecture et les formulaires gardés, avec synchronisation et hors connexion. La même base de code est publiée en version web depuis le 2 novembre 2026. L'app est testée (unitaires, composants, bout en bout) et vérifiée à chaque pull request.

| Élément | Version et rôle |
| --- | --- |
| Expo SDK | 58 |
| React Native · React | 0.88 · 19.3 |
| Expo Router | 58, routes dans `src/app/` |
| TypeScript | 6.0, mode `strict` |
| Jest | 30, préréglage `jest-expo` ; React Native Testing Library ; Maestro pour le bout en bout |
| `@supabase/supabase-js` | 2, client du backend |
| `react-native-svg` | 15, dessin du schéma |
| `react-native-reanimated` · `react-native-gesture-handler` | 4 · 3, animations, zoom et déplacement du schéma |
| `@xmldom/xmldom` · `fflate` | lecture du XML (draw.io, BPMN, Visio, Excel) et décompression (zip, deflate), en JavaScript pur |
| `expo-print`, `expo-sharing` | export en PDF, feuille de partage |
| `expo-sqlite` | `localStorage` : réglages, demandes suivies |
| `expo-secure-store` | session Supabase dans le trousseau chiffré du téléphone |
| `expo-network` | état du réseau : hors connexion, synchronisation au retour du réseau |
| `expo-camera` | appareil photo de l'onglet Scanner |
| `expo-notifications` | notifications locales : rappels d'échéance |
| `tesseract.js` | 7, lecture du texte d'une photo dans la version web (WebAssembly) ; données du français : `@tesseract.js-data/fra` |

`expo-sqlite`, `expo-secure-store`, `expo-network`, `expo-camera` et `expo-notifications` contiennent du code natif : après leur ajout, l'app compilée par Xcode doit être recompilée (voir [Build de développement](#build-de-développement)).

## Architecture

```mermaid
flowchart TB
  UI["Écrans · src/app (Expo Router)<br/>composants · src/components"]
  Data["État de l'app · src/data<br/>stockage, synchronisation, réglages"]
  Core["TypeScript pur, testé<br/>domain · simulation · import · export · scan · tracking"]
  Native["Module natif · modules/text-recognition<br/>Swift + Vision · Kotlin + ML Kit"]
  Phone["Sur le téléphone<br/>fichiers, SQLite, trousseau chiffré, notifications locales"]
  Backend["Supabase (Paris)<br/>Auth · PostgreSQL avec Row Level Security"]
  UI --> Data
  UI --> Core
  UI --> Native
  Data --> Core
  Data --> Phone
  Data -- "HTTPS, compte connecté uniquement" --> Backend
```

Trois règles tiennent l'ensemble :

- **Le cœur ne dépend pas de l'écran.** Tout ce qui décide (diagnostic, chemins, simulation, lecture des fichiers, échéances) est écrit en TypeScript pur, sans React ni Expo, et testé à part. Les écrans affichent et réagissent.
- **Les fonctions ne modifient rien.** Le moteur de simulation, l'éditeur, le suivi et les formulaires prennent un état et en renvoient un nouveau. L'écran garde l'état (`useState`, ou un petit magasin lu avec `useSyncExternalStore`).
- **D'abord sur le téléphone.** L'app marche sans compte et hors connexion ; le serveur est une copie synchronisée, protégée par la Row Level Security.

| Dossier | Rôle |
| --- | --- |
| `src/domain/` | Types du process, diagnostic, chemins, modifications de l'éditeur, anonymisation |
| `src/simulation/` | Moteur de simulation (`step(état, choix)` renvoie le nouvel état), mise en page du schéma, familles de chemins |
| `src/import/` | Lecture des fichiers draw.io, BPMN, Visio et JSON, règles de lecture apprises, tableaux Excel et CSV (`tableau/`) |
| `src/scan/` | Tableau photographié transformé en process |
| `src/export/` | Export en PDF, draw.io, BPMN 2.0 et JSON |
| `src/tracking/`, `src/notifications/` | Échéances en jours ouvrés d'une vraie demande, rappels locaux |
| `src/data/` | Stockage sur le téléphone, synchronisation, réglages, formulaires gardés |
| `src/backend/` | Client Supabase, compte et session, tables du compte |
| `src/i18n/` | Langue de l'app : textes en français et en anglais, réglage « Langue » |
| `modules/text-recognition/` | Module natif de lecture de texte (Swift avec Vision pour iOS, Kotlin avec ML Kit pour Android) |
| `plugins/` | Raccourcis Siri (App Intents en Swift) ajoutés au projet iOS par un plugin de configuration |
| `supabase/` | Schéma de la base (migrations SQL versionnées) et tests des règles d'accès |

## Structure du dépôt

```text
src/
  app/          Écrans et navigation (Expo Router : un fichier = une route)
  components/   Composants réutilisables (texte et vue thémés, carte de process, schéma du process, question de formulaire `form-field.tsx`, situations d’un workflow à choisir `situation-list.tsx`, pastille, bouton, briques de la refonte `card.tsx`, `toggle.tsx`, `help-button.tsx`, `pressable-scale.tsx`, accueil `home-header.tsx`, `filter-chips.tsx`, `resume-card.tsx`, dessin de la liste vide `empty-illustration.tsx`, section repliable `accordion.tsx`, menu du bas `action-sheet.tsx`, feuille « Plus » de l’écran d’un formulaire `form-more-sheet.tsx`, simulateur `simulator.tsx` (écran Simulation et page d’un lien de consultation), squelette de chargement, message d'état, logo, icône système `symbol.tsx`) ; tests de composants dans __tests__/
  constants/    Thème : couleurs, espacements, polices ; adresses du site (links.ts)
  data/         Accès aux process : présentation déjà vue (welcome-setting.ts), process fictifs, séparés des vôtres (examples.ts) et masquables (examples-setting.ts) et chargement simulé en attendant le backend, process importés enregistrés sur le téléphone (saved-file.ts) et synchronisés avec le serveur (sync.ts, cloud-sync.ts), règles de lecture apprises (rules-store.ts), demandes suivies en vrai (tracking-store.ts), formulaires gardés avec leur workflow lié, et formulaire affiché en mémoire (form-store.ts), projets et leur synchronisation (project-store.ts, project-sync.ts), projets dont je suis collaborateur (team-projects-store.ts), tous mes projets avec mon rôle (project-view.ts), process partagés avec moi (shared-store.ts), alertes du partage (share-alerts-store.ts), membres et avis d'un process pour son propriétaire (validation-data.ts), suite d'un formulaire rempli : process de la situation, suivi avec les réponses, lecture du workflow à lier (form-chain.ts)
  domain/       Cœur du simulateur en TypeScript pur : types, diagnostic, chemins, exemple fictif ; tests dans __tests__/
  import/       Lecture des fichiers draw.io, BPMN, Visio et JSON en process, règles de lecture apprises (rules.ts) ; schémas d'exemple dans __fixtures__/ ; tableaux Excel et CSV dans tableau/ (lecture du classeur, reconnaissance de chaque onglet, modèles de lecture dans modeles/)
  export/       Export d'un process en PDF (page HTML avec le schéma en SVG), draw.io, BPMN 2.0 et JSON ; tests dans __tests__/
  simulation/   Moteur de simulation pas à pas, mise en page du schéma et familles de chemins, en TypeScript pur ; tests dans __tests__/
  backend/      Connexion au backend Supabase : adresse et clé publique (config.ts), client partagé (client.ts), compte et session (auth.ts, auth-messages.ts, session-store.ts ; session gardée dans le trousseau chiffré : session-storage.ts, secure-session-storage.ts), test du serveur (health.ts), process sur le serveur (process-row.ts, processes.ts), projets (projects.ts) et leur équipe (project-team.ts), profil (profiles.ts), partage côté propriétaire (sharing.ts), côté membre (shared.ts) et par lien d'acteur (links.ts)
  hooks/        Hooks partagés (thème, mode sombre, grands textes)
  i18n/         Langue de l'app : réglage et textes de la langue actuelle (index.ts : useT, getT), langue du téléphone (device-locale.ts), textes en français (messages/fr.ts, la référence, avec ceux des écrans dans messages/fr-ecrans.ts) et en anglais (messages/en.ts et messages/en-ecrans.ts) ; tests dans __tests__/
  scan/         Lecture d'un tableau photographié : mots lus par Tesseract dans la version web rangés en cases (words.ts) après effacement des traits du tableau (table-lines.ts), texte lu rangé en lignes (rows.ts), tableau seul retrouvé grâce à sa ligne de titres (table.ts), puis transformé en process (to-process.ts) ; tests dans __tests__/, positions de texte relevées sur les tableaux d'exemple dans __fixtures__/
  tracking/     Suivre un process en vrai : calendrier des jours ouvrés français (calendar.ts), suivi d'une demande étape par étape (tracking.ts), textes des échéances (format.ts), rappels à programmer (reminders.ts) ; tests dans __tests__/
  notifications/ Notifications locales : autorisation, canal Android, notification d'essai et rappels programmés (notifications.ts, et notifications.web.ts pour le web), réglages « Rappels d'échéance » et « Alertes du partage » (settings.ts), mise à jour des rappels (use-deadline-reminders.ts), alerte du partage envoyée tout de suite (`notifyNow`) et ouverture de son écran (use-share-alert-taps.ts)
  utils/        Petites fonctions : texte (pluriel, nombres à la française, recherche sans accents), lecture d'un fichier choisi (read-file.ts, et read-file.web.ts pour le web), partage d'un fichier exporté (share-file.ts, et share-file.web.ts), guide d'installation de la web app (install-guide.ts, install-guide-platform.ts et .web.ts), identifiant unique UUID choisi par le téléphone (uuid.ts), confirmation avant de retirer quelque chose (confirm.ts : `Alert` sur téléphone ; confirm.web.ts : `window.confirm`, car `Alert.alert` ne fait rien dans le navigateur), découpage d'un texte en texte simple et liens touchables (links.ts : `splitLinks`)
modules/        Modules natifs locaux de l'app : text-recognition (lecture du texte d'une photo : Swift avec Vision sur iOS, Kotlin avec ML Kit sur Android)
plugins/        Plugins de configuration Expo de l'app : raccourcis Siri (with-raccourcis-siri.js, qui ajoute raccourcis-siri/Raccourcis.swift au projet iOS)
assets/         Icônes, images, écran de démarrage
public/         Fichiers copiés tels quels dans la version web : page de base (index.html), manifeste de la web app, icônes de l'écran d'accueil, moteur de lecture du Scanner web (ocr/, copié par scripts/ocr-web.mjs, non versionné)
docs/           Documentation (dont carte.md, la carte du code en une page, securite.md et ia.md), site public : accueil et politique de confidentialité (site/), maquette des écrans (maquette/), logo (logo/), captures de chaque étape (captures/) et fichiers d'exemple à importer (exemples/)
supabase/       Base de données : migrations SQL (migrations/), leurs tests (tests/), réglages de la CLI (config.toml) et vérification (verifier-migrations.sql)
.maestro/       Test de bout en bout (Maestro) : simuler un process pas à pas dans la vraie app
jest/           Réglages des tests : module vide qui remplace les feuilles de style .css (style-vide.js), `localStorage` en mémoire à la place de celui du téléphone (stockage-memoire.js), lecture d'un fichier de docs/exemples/ en octets (lire-exemple.js), Reanimated immobile (reanimated.js)
scripts/        Lancement iOS (ios.sh), nettoyage (nettoyer-ios.sh), copie du moteur de lecture du Scanner web (ocr-web.mjs), fabrication des classeurs d'exemple (exemples-tableaux.py, avec openpyxl) et du schéma Visio d'exemple (exemple-visio.py)
eas.json        Profils de compilation EAS (preview : APK Android et build iOS interne ; production)
app.json        Configuration Expo (nom, icônes, écran de démarrage, identifiant fr.simuflow.app sur iOS et Android, sauvegarde Android désactivée, plugins)
app.config.js   Retire le baseUrl web d'app.json hors de l'export web (variable SIMUFLOW_WEB)
```

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm install` | Installer les dépendances |
| `npx expo run:ios` | Compiler l'app avec Xcode (build de développement) et l'ouvrir dans le Simulateur iOS |
| `npx expo run:ios --device` | Installer le build de développement sur un iPhone branché en USB |
| `npm run ios:simulateur` | Vérifie les versions des paquets, puis lance `npx expo run:ios` |
| `npm run ios:iphone` | Pareil, avec `--device` (iPhone branché en USB) |
| `npm run nettoyer` | Effacer les fichiers temporaires de compilation iOS pour libérer de l'espace |
| `npx expo start` | Relancer le serveur de développement quand le build est déjà installé |
| `npm run web` | Ouvrir l'app dans le navigateur, en développement (copie d'abord le moteur de lecture du Scanner web dans `public/ocr/`) |
| `npm run export:web` | Construire la version web dans `dist/`, moteur de lecture compris (ce que fait la publication) |
| `npm test` | Lancer les tests unitaires et de composants (Jest) |
| `npm run e2e` | Lancer le test de bout en bout (Maestro) sur l'app installée dans le Simulateur iOS |
| `npx tsc --noEmit` | Vérifier les types |
| `npx expo lint` | Analyser le code (ESLint) |
| `npx expo install <paquet>` | Ajouter une dépendance compatible avec le SDK |
| `npm run db:etat` | Lister les scripts SQL de `supabase/migrations/` et dire lesquels sont déjà passés sur la base (CLI Supabase 3.2.0 par `npx`, `supabase migration list --remote`) |
| `npm run db:envoyer` | Envoyer à la base, dans l'ordre, les scripts SQL pas encore passés, après confirmation (`supabase db push --remote`) |

Avant le premier `npx tsc --noEmit`, lancer une fois `npx expo start` : il génère `expo-env.d.ts` et les types des routes (`.expo/types/`), qui ne sont pas versionnés.

## 1. Cœur du simulateur

Tout ce qui décide se trouve ici, en TypeScript pur : le modèle d'un process, son diagnostic, ses chemins, le moteur qui le rejoue et la mise en page de son schéma. Rien n'y dépend de React, d'Expo ou du format d'import.

### Le domaine (`src/domain/`)

`src/domain/` ne dépend ni de React Native ni du format d'import : ce sont des fonctions TypeScript qui prennent un process et renvoient un résultat. Les règles sont reprises du prototype web (dossier de référence).

**Modèle** (`types.ts`). Un `Process` est un graphe : des `Step` (étapes) reliées par des `Link` (liens orientés). Une étape a un rôle (`start`, `task`, `decision`, `parallel`, `end`), un titre, un acteur et un délai en jours ouvrés, tous deux facultatifs. Un lien peut porter un libellé (« oui », « non »).

**Tâches en parallèle** (`parallel.ts`). Une étape `parallel` (« En parallèle ») joue le rôle de la porte parallèle du BPMN : avec plusieurs sorties, c'est un **partage** (toutes les branches démarrent en même temps, sans choix) ; avec plusieurs entrées, c'est une **jonction** (elle attend une branche par lien entrant). Une même étape peut faire les deux. `hasParallel`, `isSplit`, `isJoin` et `reachableFromSplits` servent au moteur et au diagnostic. Seul ce rôle déclenche le parallèle : une tâche à plusieurs sorties sans libellé reste signalée `ambiguous-exits`, rien n'est deviné. Un process sans étape `parallel` se lit et se simule exactement comme avant.

**Index** (`graph.ts`). `buildGraph` range les liens sortants et entrants de chaque étape et repère les départs et les fins. Sans étape `start`, les départs sont les étapes où rien n'arrive mais d'où un lien part. Deux parcours en largeur servent au diagnostic : les étapes atteignables depuis un départ, et celles d'où l'on peut atteindre une fin (parcours à rebours).

**Diagnostic** (`diagnostic.ts`). `diagnose` renvoie la liste des anomalies, triées de la plus grave à la moins grave. `describeIssue` donne le message dans la langue de l'app (voir « Langue de l'app »).

| Code | Gravité | Signification |
| --- | --- | --- |
| `no-start` | erreur | aucun point de départ |
| `no-end` | erreur | aucune étape de fin |
| `decision-single-exit` | erreur | décision avec une seule sortie |
| `dead-end` | avertissement | impasse : étape sans suite qui n'est pas une fin |
| `cannot-finish` | avertissement | aucune fin atteignable (boucle sans sortie) |
| `unreachable` | avertissement | étape jamais atteinte depuis le départ |
| `unlabeled-branch` | avertissement | branche de décision sans libellé |
| `duplicate-label` | avertissement | deux branches au même libellé |
| `isolated-step` | avertissement | étape reliée à aucune autre |
| `empty-title` | avertissement | étape sans titre |
| `dangling-link` | avertissement | lien vers une étape qui n'existe pas |
| `multiple-starts` | info | plusieurs départs : la simulation part du premier |
| `ambiguous-exits` | info | plusieurs sorties sans libellé hors décision : choix ou parallèle ? |
| `join-without-split` | avertissement | jonction « En parallèle » qu'aucun partage ne précède : une seule branche y arrive, elle attendrait sans fin |
| `parallel-no-branch` | info | étape « En parallèle » avec une seule entrée et une seule sortie |

**Chemins** (`paths.ts`). Un chemin va d'un départ à une étape terminale (une fin, ou une étape sans suite) ; son délai est la somme des délais de ses étapes.

- `shortestPath` (cas simple) : parcours en largeur, qui trouve la fin la plus proche en nombre d'étapes.
- `longestPath` (cas complexe) : parcours en profondeur de tous les chemins sans repasser par une même étape, en gardant le plus long.
- `countPaths` : nombre de chemins sans boucle, plafonné à 2 000.

Les parcours en profondeur s'arrêtent après 300 000 visites, pour qu'un gros schéma plein de boucles ne bloque pas le téléphone.

**Avec des tâches en parallèle** (`src/simulation/runs.ts`). Un chemin n'est plus une ligne : c'est un parcours complet où toutes les branches avancent. `parallelRuns(process, max)` le calcule avec le moteur de simulation lui-même : il essaie chaque sortie de chaque décision (une branche sans choix avance d'abord, l'ordre ne change ni les étapes ni le délai), sans repasser par une étape déjà vue sauf une jonction ou une fin, et s'arrête après 100 000 visites. Le délai d'un parcours est celui du moteur, la branche la plus longue. `simpleCase`, `complexCase` et `pathCount` choisissent : sans étape `parallel`, ils appellent exactement `shortestPath`, `longestPath` et `countPaths` ; sinon, le parcours qui a le moins (ou le plus) d'étapes, et le nombre de parcours. La Simulation et la fiche passent par eux. Tests (`src/simulation/__tests__/runs.test.ts`) : un parcours par sortie de décision dans une branche, le délai de la branche la plus longue, les familles, une boucle dans une branche, et sur l'exemple et les quatre process de démonstration, les mêmes résultats qu'avant.

![Tous les cas avec des tâches en parallèle : 5 JO si le stock suffit, 10 JO s'il faut commander, la branche la plus longue compte](captures/etape-52-parallele-tous.png)


**Anonymisation** (`anonymize.ts`). `textAnonymizer(acteurs, mots)` construit le remplacement de texte, et `anonymizeData` l'applique à chaque texte d'une donnée, sauf les champs techniques ; les formulaires s'en servent aussi (voir « Anonymiser le formulaire »). `anonymizeProcess(process, { hidden })` renvoie le process anonymisé, une fonction `text` qui applique les mêmes remplacements à un autre texte (le nom tapé à l'import, les remarques de lecture), et le nombre d'acteurs renommés. Les acteurs distincts, dans l'ordre d'apparition, deviennent « Service A » … « Service Z », puis « Service 27 »… (`serviceName`). Leur nom est aussi remplacé dans le nom du process, les titres des étapes et les libellés des liens : mot entier, sans tenir compte des accents ni des majuscules, le terme le plus long d'abord ; « l'Équipe Achats » devient « le Service A ». Les mots de `hidden` (lus par `parseHiddenWords`, séparés par des virgules) deviennent « [masqué] ». Les e-mails, les liens et les numéros d'au moins 9 chiffres sont masqués ; un délai comme « 12 jours » reste. Les identifiants, rôles, délais et positions ne changent pas. Le composant `AnonymizeOption` (`src/components/anonymize-option.tsx`) affiche la case et le champ « Autres mots à masquer », à l'import et à l'export.

<details>
<summary>Tests</summary>

**Tests** (`__tests__/`). Jest, avec le préréglage `jest-expo`. Les tests partent d'un process fictif, la demande de matériel de bureau (`exemples.ts`), et y créent chaque anomalie une par une.

</details>

### Moteur de simulation (`src/simulation/engine.ts`)

`createSimulation(process)` prépare le graphe une fois (`buildGraph`) et renvoie des fonctions qui prennent un état et renvoient le nouvel état, sans rien modifier. `resume(state)` rejoue sur ce process les choix d'un état venu d'une autre version du même process (corrigé pendant la simulation). L'écran garde l'état avec `useState`, le moteur calcule. L'état contient :

- `trail` : les étapes parcourues, dans l'ordre, chacune avec le lien emprunté pour y arriver (même forme que les chemins de `paths.ts`) ;
- `days` : le délai cumulé, en jours ouvrés (avec des tâches en parallèle, celui de la branche la plus longue) ;
- `status` : `running` (il reste des sorties), `finished` (une fin est atteinte, par toutes les branches), `stuck` (impasse : une étape sans sortie qui n'est pas une fin, ou une jonction qui attend une branche bloquée) ou `no-start` (aucun départ) ;
- `moves` : les liens choisis par l'utilisateur, dans l'ordre ;
- `branches` : les branches en cours, chacune avec son étape et son propre délai cumulé (une seule sans tâches en parallèle) ;
- `waiting` : les branches arrivées à une jonction, qui attendent les autres.

**L'état se recalcule depuis le départ.** `run(départ, moves)` part du départ et rejoue les choix un par un. Revenir en arrière, c'est rejouer tous les choix sauf le dernier : pas d'historique à tenir à jour.

**Entrer dans une étape** (`enter`). Une étape ordinaire ajoute son délai à la branche. Une étape `parallel` qui a plusieurs entrées range la branche qui arrive parmi celles qui attendent ; tant qu'il en manque, la branche s'arrête là. Quand la dernière arrive, elles se rejoignent en une seule, avec le délai de la plus longue (`Math.max`). Une étape `parallel` à plusieurs sorties lance ensuite une branche par sortie, sans choix à faire.

Fonctions : `start()` part du premier départ ; `choices(état)` donne les sorties des étapes en cours, toutes branches confondues ; `step(état, lien)` avance par la sortie choisie, sur la branche d'où part ce lien (une sortie qui ne part d'aucune étape en cours est ignorée) ; `back(état)` annule le dernier choix ; `replay(chemin)` rejoue un chemin déjà calculé (les sorties d'un partage, prises toutes seules, sont ignorées) ; `activeBranches(état)` donne les branches qui peuvent avancer, chacune avec son étape et ses sorties ; `waitingFor(état, jonction)` donne les liens par lesquels aucune branche n'est encore arrivée (« En attente de… »). Une boucle du schéma peut être parcourue plusieurs fois : c'est l'utilisateur qui choisit.

**Tests.** `engine.test.ts` couvre le départ, l'avance, le retour, le rejeu, l'impasse et le process sans départ. `parallel.test.ts` vérifie d'abord que rien ne change sans tâches en parallèle : l'ancien moteur y est recopié, et sur l'exemple et les quatre process de démonstration, six parcours différents donnent les mêmes sorties, étapes, délais et statuts. Il couvre ensuite le partage, la jonction dans les deux ordres, le délai de la branche la plus longue, le retour, deux branches qui finissent chacune sur leur fin, la branche bloquée avant la jonction, le rejeu, et le diagnostic (jonction sans partage, étape « En parallèle » sans branches).

### Schéma qui se construit (`src/simulation/layout.ts`, `src/components/process-diagram.tsx`)

**Mise en page.** `layoutProcess(process)` donne la position de chaque étape et le tracé de chaque flèche :

- si des étapes ont une position (`layout`, lue dans le fichier draw.io), elle est gardée : le schéma ressemble à l'original. Une étape ajoutée dans l'éditeur n'en a pas : `placeMissing` la pose sous l'étape qui y mène (sinon au-dessus de celle qui suit, sinon sous tout le schéma), puis la décale vers la droite tant qu'elle chevauche une autre forme. Les positions d'origine ne bougent pas ;
- sinon (fichier JSON, tableau scanné), elle est calculée. Chaque acteur a sa colonne (un couloir, dans l'ordre d'apparition), et chaque étape sa ligne : son **niveau** est la longueur du plus long chemin qui y mène depuis le départ (`computeRanks`). Les boucles sont repérées par un parcours en profondeur (une flèche qui revient vers une étape en cours de visite) et ne comptent pas, sinon les niveaux grimperaient sans fin. Deux étapes d'un même niveau et d'un même acteur sont mises côte à côte.
- Les flèches descendent à angle droit et **ne traversent jamais une étape**. Pour chaque flèche, plusieurs tracés sont essayés dans l'ordre, et le premier qui ne touche aucune autre étape est gardé (`crosses`) : tout droit si les deux étapes sont alignées ; par le côté si l'étape d'arrivée est sur la ligne suivante, à gauche ou à droite (un côté ne sert qu'à une flèche, et le côté droit est gardé pour les boucles) ; par le bas puis dans l'espace vide au-dessus de l'étape d'arrivée ou sous l'étape de départ ; sinon en descendant par un couloir vertical libre entre deux colonnes (`verticalChannels`).
- Plusieurs flèches qui arrivent sur une même étape (ou partent par son bas) ont chacune leur point, répartis sur le bord dans l'ordre de gauche à droite (`spread`) : elles ne se confondent pas.
- Deux flèches qui passent dans le même couloir, à la même hauteur ou à la même abscisse, sont écartées de 10 points chacune sur sa voie (`separateTracks`). Les segments du départ et de l'arrivée ne bougent pas.
- Une flèche qui remonte (boucle) passe par la droite. Le libellé se pose au milieu de la flèche (`midpoint`). Un process venu de draw.io garde ses positions : ses flèches restent des lignes droites d'un bord à l'autre.

![Tous les cas, avant et après le nouveau tracé : la flèche « Ouvrir l'accès → Demande close » ne traverse plus « Expliquer le refus »](captures/etape-6c-fleches.png)

<details>
<summary>Détail</summary>

<details>
<summary>Tests</summary>

Quinze tests vérifient les niveaux, les couloirs, les boucles, les étapes côte à côte, les positions draw.io, la géométrie, et, sur les quatre process de démonstration, qu'aucune flèche ne traverse une étape, que deux flèches vers une même étape arrivent en deux points distincts et que deux flèches ne se superposent pas dans un couloir.

</details>

**Dessin.** `ProcessDiagram` dessine en SVG (`react-native-svg`) uniquement ce qui a été parcouru : les étapes visitées, les flèches empruntées en bleu, et, en mode pas à pas, les sorties possibles en pointillés avec leur étape d'arrivée « en fantôme ». Les formes suivent le rôle : rectangle pour une tâche, losange pour une décision, losange vert pour une étape « En parallèle », pilule pour le départ et la fin. Avec des tâches en parallèle, chaque étape en cours a son halo. Le titre est coupé sur trois lignes au plus. L'étape en cours a un halo. Sur le web, il pulse (coupé avec « Réduire les animations ») ; sur iPhone et Android, il reste fixe : une animation sans fin y oblige Reanimated à repasser par l'arbre des vues à chaque image, ce qui retardait l'affichage des étapes. Ce halo n'est pas une forme du SVG : c'est une vue posée par-dessus (`Animated.View` à bord arrondi, opacité animée par Reanimated, positions multipliées par `renderScale`). Sur iPhone, une opacité animée dans le SVG obligeait `react-native-svg` à redessiner tout le schéma à chaque image et retardait l'affichage des nouvelles flèches.

**Vue.** Le schéma n'est pas dans des défilements : il est posé dans un cadre et déplacé par une transformation (décalage `x`, `y` et échelle `scale`), trois valeurs partagées Reanimated qui bougent sur le fil d'interface, sans repasser par React.

- **Cadrage automatique.** À chaque étape (`focusKey` change), la vue glisse en 450 ms (`withTiming`) pour montrer l'étape en cours et toutes ses sorties possibles (`boxOf`), entre 55 % et 100 % de la taille réelle. Si tout ne tient pas, l'étape en cours reste dans le cadre (`keepInside`). À la fin du parcours, et dans les cas simple et complexe, la vue montre tout le chemin parcouru (jusqu'à 40 %). En vue « Tous », tout le schéma. Avec « Réduire les animations », la vue saute sans glisser.
- **Gestes** (`react-native-gesture-handler` 3, inclus dans Expo Go) : glisser d'un doigt déplace le schéma (`usePanGesture`), pincer zoome autour des doigts (`usePinchGesture`), les deux en même temps (`useSimultaneousGestures`). Le schéma ne sort jamais du cadre (`bound`) ; plus petit que le cadre, il y est centré. L'app est enveloppée dans `GestureHandlerRootView` (`src/app/_layout.tsx`).
- **Netteté.** Pendant un geste ou un glissement, l'image est étirée ; à la fin, le SVG est redessiné à la nouvelle taille (`renderScale`) pour que le texte reste net.
- **Apparition.** Sur le web, chaque étape et chaque flèche qui apparaît passe de transparente à visible en 350 ms (`FadeIn`, un `G` animé). Une étape fantôme qui devient parcourue garde la même clé : le fondu ne rejoue pas. Sur iPhone et Android, elles apparaissent tout de suite, sans fondu : une opacité animée dans le SVG (`useAnimatedProps` sur un `G`) n'y était souvent pas redessinée, et la flèche restait invisible plusieurs secondes, jusqu'à un zoom. De plus, sur iPhone, `react-native-svg` ne redessine pas toujours le schéma quand seule une forme change (une étape qui passe de fantôme à parcourue) : le dessin n'était mis à jour qu'au changement de taille du SVG, à la fin du recadrage ou au zoom. `ProcessDiagram` passe donc au `Svg` une propriété `color` (inutilisée par le dessin) tirée de l'état affiché (`colorOf`) : elle change à chaque étape et force un redessin immédiat. Rien de tel sur le web.
- Les boutons « − » et « + » zooment autour du centre (de 30 à 200 %), « Tout » montre le schéma entier. Pour le lecteur d'écran, le schéma est une image décrite (« 4 étapes affichées sur 10. Étape en cours : … ») ; le déroulé en dessous porte le détail.

![Le schéma qui se construit : la vue se recadre à chaque étape, puis montre tout le chemin à la fin](captures/etape-6c-construction.png)

</details>

### Tous les cas (`src/simulation/families.ts`, maquette écran 11)

**Calcul.** `allPaths(process)` liste tous les chemins sans boucle, de chaque départ jusqu'à une fin (ou jusqu'à une étape dont toutes les sorties reviennent en arrière), par un parcours en profondeur. Au-delà de 500 chemins, la liste s'arrête et le signale (`capped`). `overviewOf(process)` range ces chemins en **familles** : la famille d'un chemin est la sortie qu'il prend à la première étape qui en a plusieurs, nommée d'après la question et la réponse (« Urgent ? » + « oui » donne « Urgent : oui »). Sans aucune décision, il n'y a qu'une famille, « Chemin unique ». Avec des tâches en parallèle, les chemins sont les parcours de `parallelRuns` (voir plus haut), une étape « En parallèle » ne définit pas de famille, et la sortie prise est cherchée plus loin dans le parcours (ce n'est pas toujours l'étape suivante). Pour chaque famille : ses chemins, ses délais mini et maxi, ses étapes et ses flèches. Le **chemin critique** est le plus long en jours ouvrés ; sa famille est marquée critique s'il y a plusieurs familles. La **charge** compte les étapes de chaque acteur. Six tests couvrent les chemins, les familles, le critique, la charge, le process sans décision, les boucles et le plafond.

![Tous les cas : deux familles en couleur, puis la famille critique isolée](captures/etape-6b-tous.png)

<details>
<summary>Détail</summary>

**Dessin.** En mode « Tous », `ProcessDiagram` reçoit `overview` au lieu de `progress` : tout le schéma est dessiné, en largeur entière, dans un cadre plus haut (il n'y a pas de panneau en bas). Chaque famille a sa couleur (`FamilyColors` dans `src/constants/theme.ts`, six couleurs en clair et en sombre, lues par `useFamilyColors()`). Une flèche partagée par plusieurs familles reçoit un trait par famille, côte à côte : `offsetPolyline` (`layout.ts`) décale la ligne brisée sur le côté en gardant ses angles droits. Une flèche qu'aucun chemin n'emprunte reste en pointillés gris. Les tâches sont claires (fond blanc, bordure) pour laisser la couleur aux chemins. Le chemin critique est en trait épais. Une pointe de flèche (`Marker`) est créée par couleur utilisée.

**Légende.** Sous le schéma : le nombre de chemins et de familles, puis une ligne par famille (pastille de couleur, nom, badge « critique », nombre de chemins, délais). Toucher une ligne isole la famille : ses traits restent, le reste est estompé. Une phrase rappelle le chemin critique et l'acteur le plus chargé. Chaque ligne est un bouton qui annonce son état (choisi ou non), ses chiffres et ce que fait le toucher.

</details>

## 2. Lire un process : import

`src/import/` transforme un fichier en `Process` du cœur, sans dépendre de l'écran. Chaque lecteur rend le même résultat (`ImportResult` : les process et des remarques), puis les règles apprises corrigent la lecture.

### Fichiers draw.io, BPMN, Visio et JSON (`src/import/`)

`src/import/` transforme un fichier en process (`Process` du cœur), sans dépendre de l'écran. `importProcessFile(nomDuFichier, contenu)` choisit le lecteur d'après l'extension, l'espace de noms BPMN ou le premier caractère, et renvoie les process trouvés et une liste de remarques. Un fichier illisible lève une `ImportError` avec un message en français, prêt à afficher.

**draw.io** (`drawio.ts`, repris du prototype web). Un fichier draw.io est du XML : une balise `<diagram>` par page, contenant un `<mxGraphModel>` en clair ou compressé (base64 d'un flux *deflate* du XML encodé en URL). Le XML est lu avec `@xmldom/xmldom` et la décompression faite avec `fflate`, deux bibliothèques en JavaScript pur, sans code natif. Pour chaque page :

![Import BPMN : l'aperçu de l'exemple, puis tous ses chemins dans la simulation](captures/etape-29-import-bpmn.png)

<details>
<summary>Détail</summary>

- chaque `<mxCell>` est une forme (`vertex`) ou une flèche (`edge`) ; une forme enveloppée dans `<object>` ou `<UserObject>` prend son libellé là ;
- les coordonnées sont rendues absolues (une forme dans un couloir est placée par rapport à lui) ;
- les couloirs (style `swimlane`, `pool`, ou grand cadre qui contient des formes) deviennent l'**acteur** des étapes qu'ils contiennent ;
- sans couloir, une **légende par couleur** donne l'acteur (`colorLegend`) : une petite pastille colorée (60 px au plus, sans texte ni flèche) suivie, sur la même ligne et à moins de 40 px, d'un texte (« ■ Demandeur »). Chaque étape de cette couleur de fond prend cet acteur (couleurs comparées sans tenir compte des majuscules). Il faut au moins deux entrées : une pastille isolée n'est pas une légende. Une étape dans un couloir garde l'acteur du couloir ;
- les zones de texte non reliées sont des notes, et les formes sans aucune flèche des annotations : elles sont ignorées ;
- le texte d'une étape peut annoncer l'acteur (`actorFromText`, `text.ts`) : « Acteur : », « Responsable : », « Assignee : », « Assignment group : », « Équipe : »…, la valeur pouvant être sur la ligne suivante. Un process décrit des rôles, pas des personnes : dans « Camille (service Achats) » on garde le service, et dans « Équipe Réseau (Alex / Lou) » on retire les noms. Ordre de priorité : couloir, propriété « acteur », texte, légende. Un même acteur écrit avec d'autres majuscules est regroupé sous la première orthographe ;
- **les flèches priment sur les formes.** Une étape d'où partent au moins deux flèches nommées (« oui », « non », « rupture »…), ou deux flèches et un texte qui finit par « ? », est une décision, quelle que soit sa forme ; un losange l'est toujours, sauf un losange dont le texte est « + » ou « En parallèle » (ou une passerelle parallèle BPMN de draw.io, `gwType=parallel`), qui devient une étape `parallel`. Deux flèches sans nom restent une tâche (le diagnostic signale « choix ou parallèle ? ») : rien n'est deviné, on corrige dans l'éditeur avec « Ça se fait en même temps ». Le tableau Excel et le scan ne lisent pas de parallèle non plus ;
- un départ et une fin se reconnaissent à leur forme (ellipse) ou à leur texte (« Début », « Fin », « Close »…). Si la page n'a aucun départ marqué, toute étape où rien n'arrive en devient un ; de même pour les fins (rien ne part). Si une fin est marquée, une étape sans sortie reste une impasse, que le diagnostic signale ;
- le texte HTML est découpé en lignes à chaque bloc (`<div>`, `<p>`, `<br>`) ;
- le délai est lu dans le texte (« 2 JO », « 1,5 jour ouvré », « 3 BD », « 5 jours », « 2 j ») ;
- **pastilles SLA / OLA** (`readDelayBadges`) : une petite forme sans flèche dont le texte commence par « SLA » ou « OLA » suivi d'un délai (« SLA : 6 JO », « OLA 2 : 3 JO », 80 caractères au plus) n'est pas une note. Le SLA devient le délai global du process (`sla`) ; s'il y en a plusieurs sur la page, le plus long est gardé, avec un avertissement. Une pastille « OLA N » donne son délai à l'étape qui n'en a pas : celle dont le titre cite déjà « OLA N » garde le sien, sinon la première étape « Task N » sans délai, sinon l'étape (ou la décision) la plus proche ; rien n'est ajouté si l'étape a déjà ce délai (pas de double compte). Un avertissement dit combien de délais OLA ont été rattachés ainsi ;
- le libellé d'une flèche est son texte ou celui de l'étiquette posée dessus ; une flèche dessinée à l'envers est retournée ; une flèche dont un bout n'est accroché à rien est rattachée à l'étape la plus proche, avec une remarque.

Les étapes sont rangées dans l'ordre de lecture (de haut en bas, puis de gauche à droite) et gardent leur position (`layout`), reprise par le schéma de la simulation. Un fichier de plusieurs pages donne un process par page, nommé « Fichier · Page ».

**BPMN** (`bpmn.ts`, voir [`bpmn.md`](bpmn.md)). Un fichier `.bpmn` (BPMN 2.0, reconnu à son extension ou à l'espace de noms `omg.org/spec/BPMN/20100524/MODEL`) est lu avec `@xmldom/xmldom`, par le nom local des balises (les préfixes `bpmn:`, `bpmn2:`, `semantic:` varient d'un outil à l'autre). Un process par `<process>` qui a des éléments reliés : `startEvent` → départ, `endEvent` → fin, tâches (`task`, `userTask`, `serviceTask`…), sous-process et événements intermédiaires → étapes ; une passerelle exclusive, inclusive, complexe ou sur événement d'où partent plusieurs flux → décision (sans nom : « Décision ») ; une passerelle parallèle → étape `parallel` (« En parallèle » si elle sépare, « Attendre toutes les branches » si elle ne fait que réunir), gardée pour que la jonction attende toutes les branches ; une passerelle de choix qui ne fait que réunir (un seul flux sortant) est retirée, ses flux arrivants vont à l'étape suivante, de même qu'une passerelle parallèle à une seule entrée et une seule sortie. Le nom d'un `sequenceFlow`, sinon sa `conditionExpression`, devient le libellé du lien. Le couloir le plus précis (`lane`, `childLaneSet`) donne l'acteur ; sans couloir et avec plusieurs participants, le nom du participant. `shape` garde le genre d'élément (`userTask`…), pour les règles de lecture. La position vient du dessin (`BPMNShape`, `dc:Bounds`) ; un événement ou une passerelle (36 × 36, nom écrit à côté) est agrandi autour de son centre à 90 × 56 pour que son nom tienne. Un délai écrit dans le nom (« 2 JO ») est lu comme pour draw.io. Le nom du process est celui du `<process>`, sinon du participant, sinon du fichier ; à plusieurs process, « Fichier · Participant ». Remarques : événements attachés, données, annotations et flux de message, non lus. Tests (`__tests__/bpmn.test.ts`) : l'exemple fictif `docs/exemples/demande-achat.bpmn` (trois couloirs, décision, partage et jonction parallèles simulés en même temps, attente, mise en page, trois chemins sans erreur), une passerelle parallèle inutile retirée et une passerelle inclusive lue comme une décision, un fichier sans préfixe avec condition, sous-couloir et deux participants, et les fichiers refusés.

**Visio** (`visio.ts`). Un `.vsdx` est une archive zip de XML : il est lu en octets (`readPickedBytes`), pas par `importProcessFile`. L'écran d'import appelle `parseVisio(octets, nomDuFichier)` pour la carte « Fichier Visio » ou un nom en `.vsdx`. L'archive est ouverte avec `fflate` (`unzipSync`, seuls les `.xml` et `.rels`), le XML lu avec `@xmldom/xmldom`. `visio/pages/pages.xml` donne les pages (nom, `PageHeight`, les pages d'arrière-plan sont sautées) ; `pages/_rels/pages.xml.rels` donne le fichier de chaque page ; `visio/masters/masters.xml` donne le nom de chaque forme de base (`NameU` : « Process », « Decision », « Start/End », « Swimlane », « Dynamic connector »…). Pour chaque page, les `<Shape>` (cellules `PinX`, `PinY`, `Width`, `Height`, texte sans mise en forme) ; les formes d'un groupe sont placées par rapport au coin du groupe (`PinX − LocPinX`). Un connecteur est une forme avec une cellule `BeginX` ou une forme de base « connector » ; les `<Connect>` (`FromSheet`, `FromCell` `BeginX` / `EndX`, `ToSheet`) donnent la forme de départ et d'arrivée ; son texte est le libellé du lien. Un process par page qui a au moins un connecteur accroché à deux formes. Rôle : forme de base « Decision » avec au moins deux sorties, ou deux sorties nommées, ou un titre en « ? » → décision ; « Start/End » ou « Terminator » → départ (aucune entrée) ou fin (aucune sortie) ; sinon le texte (« Début », « Clôturé »…) puis les flèches, comme pour draw.io. L'acteur est le texte du plus petit couloir (« Swimlane ») qui contient le centre de la forme, sinon « Responsable : … » dans le texte ; le délai est lu dans le texte. La position passe des pouces aux pixels (× 96), l'axe vertical retourné (Visio compte depuis le bas). `shape` garde le nom de la forme de base, pour les règles de lecture. Remarques : connecteurs non accrochés aux deux bouts, formes avec texte sans connecteur (titres, légendes), pages sans forme reliée. Tests (`__tests__/visio.test.ts`) : l'exemple fictif `docs/exemples/demande-conges.vsdx` (trois couloirs, décision « Oui » / « Non », délais, mise en page, titre signalé, deux chemins sans erreur), un fichier fabriqué en code sans formes de base (rôles lus au texte et aux flèches, forme dans un groupe, connecteur non accroché), et les fichiers refusés. L'exemple est fabriqué par `scripts/exemple-visio.py`.

![Import Visio : la carte « Fichier Visio » et l'aperçu de l'exemple, puis ses deux chemins dans la simulation](captures/etape-30-import-visio.png)

**JSON** (`json.ts`). Le format SimuFlow : `{ "format": "simuflow", "version": 1, "name", "steps": [{ "id", "kind", "title", "actor", "duration" }], "links": [{ "from", "to", "label" }] }`. Seuls `steps` et les `id` sont obligatoires ; le rôle vaut `task` par défaut. Chaque erreur dit où elle est (« Étape 2 : l'identifiant « a » est déjà utilisé. »). `processToJson` fait l'inverse, pour exporter un process.

<details>
<summary>Tests</summary>

**Tests.** Un schéma fictif de demande de congés (`__fixtures__/conges.ts`), avec deux couloirs, une décision, une note, une étiquette de flèche posée à part et une flèche mal accrochée, en clair et compressé. Un schéma fictif d'achat de fournitures sans couloir (`__fixtures__/legende.ts`, aussi dans `docs/exemples/achats-fournitures.drawio`) teste la légende par couleur : acteurs lus, étape d'une couleur absente de la légende sans acteur, pastille isolée ignorée. `__fixtures__/varies.ts` dessine des process de façons très différentes : que des rectangles sans couleur ni « Début »/« Fin » avec les acteurs dans le texte (aussi dans `docs/exemples/validation-facture.drawio`), que des cercles, des personnes et des équipes écrites de plusieurs façons.

</details>

![Un schéma sans couleur ni losange : la décision, le départ et les acteurs sont trouvés](captures/etape-L1-lecture-indices.png)

![Import d'un schéma dont les acteurs sont donnés par une légende de couleurs](captures/etape-9-acteurs-legende.png)

</details>

### Texte (`src/import/texte.ts`)

`parseProcessText(text, name, idPrefix)` lit un process écrit, une ligne par étape, sans IA. Chaque ligne donne un numéro (« 1. », « 1) », « Étape 1 : », sinon son rang), un acteur (avant « : » ou « | », s'il fait cinq mots au plus ; « Début » et « Fin » marquent le départ et la fin), un intitulé, un délai (entre parenthèses, ou après une virgule ou un tiret en fin de ligne, lu par `delayOf`) et une suite (après « → », « -> », « => », « » », ou « puis 4 », « aller à fin » en fin de ligne). Sous une question (intitulé finissant par « ? »), une ligne indentée, à puce ou commençant par « si » du type « oui → 3 » est un cas de la question. Une première ligne « Process : … », « Titre : … » ou « # … » donne le nom. Les lignes forment ensuite un tableau (N°, Étape, Acteur, Délai, Suite) lu par `tableToProcess` (voir « Du tableau au process ») : mêmes règles pour les liens, les décisions, les départs et les fins. Les remarques parlent du texte ; « pas d'acteur » est tue pour un départ, une fin ou un texte sans aucun acteur. Deux étapes au même numéro, un texte vide ou de plus de 500 lignes sont refusés (`ImportError`). Le process a la source `texte` (« Lu dans un texte » sur sa fiche). `importProcessFile` envoie aussi un fichier `.txt` ou `.md` à ce lecteur. Tests : `__tests__/texte.test.ts` (l'exemple complet, une simple liste, « puis », « si non », « Début : », suite inconnue, refus, fichier .txt).

### Tableaux Excel et CSV (`src/import/tableau/`)

**Tableaux Excel et CSV** (`tableau/`). Le fichier est lu sur l'appareil, en JavaScript pur, sans bibliothèque de plus ni module natif : il marche sur iPhone, Android et web, et rien n'est envoyé ni gardé. L'app lit le classeur, dit ce que contient chaque onglet, transforme en process les onglets « process », lit les situations des onglets « SLA / OLA » en un modèle normalisé puis en un process par situation (`modeles/parcours.ts`), et lit les templates de formulaire en un formulaire (questions, types, choix, conditions), que l'app affiche et fait remplir (`modeles/reponses.ts` pour les questions affichées et la vérification des réponses).

<details>
<summary>Détail</summary>

- `readTableFile(nom, octets)` (`index.ts`) choisit le lecteur d'après l'extension, puis les premiers octets. Il rend un `Workbook` (`types.ts`) : des onglets, chacun une grille de textes (`rows`), ses cellules fusionnées (`merges`) et s'il est masqué.
- **.xlsx, .xlsm** (`xlsx.ts`). Un classeur est un ZIP de fichiers XML : `fflate` ne décompresse que ceux qui servent (`workbook.xml`, ses relations, `sharedStrings.xml`, `styles.xml`, les feuilles), jamais les images. Chaque cellule donne sa **valeur affichée** : texte partagé, texte enrichi, texte en ligne, booléen (« VRAI »), valeur enregistrée d'une formule (non recalculée), date au format « 05/11/2026 » quand le style de la cellule est un format de date. Les retours à la ligne des cellules sont gardés. Les lignes et colonnes vides de la fin sont retirées ; au-delà de 5 000 lignes ou 500 colonnes, l'onglet est tronqué avec une remarque. Un onglet graphique (sans cellules) est sauté.
- **Fichiers refusés avec un message qui dit quoi faire** : ancien .xls et classeur protégé par mot de passe (signature `D0 CF 11 E0`, pas un ZIP), .xlsb, .ods de LibreOffice, Numbers, fichier abîmé.
- **.csv** (`csv.ts`). Séparateur deviné sur la première ligne (point-virgule, virgule, tabulation) ; guillemets, séparateurs et retours à la ligne dans une case ; UTF-8 avec ou sans BOM, sinon Windows-1252 (CSV d'un Excel français). Un seul onglet, nommé d'après le fichier.
- **Reconnaissance** (`detect.ts`, `describeWorkbook`). Pour chaque onglet, sans rien demander : *Process* (ligne d'en-tête du scanner : au moins deux colonnes connues dont l'étape, cherchée dans les 30 premières lignes, donc même sous un titre), *SLA / OLA* (une ligne d'en-tête qui parle de SLA, d'OLA et de groupe : un workflow d'outil de tickets, une ligne par situation), *Formulaire* (onglets d'un template de formulaire de catalogue : Basic info, Questions, Fulfillment flow, Assignment & Summary, Values…, numérotés ou non, reconnus quand le classeur en a au moins trois), *Liste* (deux colonnes remplies au plus), *Vide* ou *Non reconnu*. Le nombre de lignes compté est celui sous l'en-tête jusqu'à la première ligne vide (étapes ou situations). Le classeur entier est un « Formulaire et son workflow » (onglets de template et onglets SLA / OLA), un « Workflow avec SLA et OLA », un « Template de formulaire », un « Tableau de process » ou un « Tableau non reconnu ».

- **Cellules fusionnées** (`grid.ts`, `filledRows`) : pour les modèles de lecture, chaque case d'une zone fusionnée reprend le texte de sa case en haut à gauche (un acteur fusionné sur plusieurs lignes vaut pour chacune).
- **Modèle « process classique »** (`modeles/simple.ts`). `sheetToTable` cherche la ligne d'en-tête du scanner, garde une colonne par genre (le premier titre gagne), prend les lignes suivantes jusqu'à la première ligne vide, et le titre seul sur sa ligne dans les trois lignes au-dessus. `sheetToProcess` passe ce tableau à `tableToProcess` du scanner (`src/scan/to-process.ts`) : mêmes suites (« oui → 3 ; non → 5 », « fin »), mêmes délais, mêmes rôles. Le process prend le titre du tableau, sinon le nom de l'onglet (pour un CSV, le nom du fichier), et la source `tableau`.
- **Colonnes choisies à la main** (`modeles/simple.ts`, `sheetToProcessWithColumns`). Pour un onglet « Non reconnu » ou « Liste », l'utilisateur donne la ligne des titres et le rôle de chaque colonne (`ColumnChoice` : un `ColumnKind` ou `null` par colonne) ; le tableau est construit comme ci-dessus à partir de cette ligne, puis passe par `tableToProcess`. Sans colonne Étape, rien n'est lu. `firstFilledRow` propose la première ligne remplie comme ligne des titres, `sheetGrid` donne la grille avec les fusions recopiées.
- **Titres appris** (`src/scan/table.ts`, `learnedHeaderKind`). Les colonnes choisies deviennent des règles de lecture `column` (voir « Règles de lecture apprises ») ; `learnedHeaders(rules)` en tire une table titre → genre (titre comparé sans accents ni majuscules, `headerKey`), que `describeWorkbook`, `sheetToProcess` et `workbookToProcesses` consultent avant les synonymes du scanner. Un tableau aux mêmes titres est donc reconnu « Process » au prochain import, sans rien choisir.
<details>
<summary>Détail : workflows SLA / OLA, parcours et templates de formulaire</summary>

- **Modèle « workflow avec SLA et OLA »** (`modeles/sla-ola.ts`, `readSlaOlaSheet`, `workbookToSituations`). Une ligne par situation (un choix du menu déroulant d'un formulaire de demande). Chaque situation devient ensuite un process (modèle « parcours », plus bas).
  - **Colonnes.** D'après leur titre, sans accents ni majuscules : SLA, propriétaire, texte d'aide (« Explicite »), situation (« sous rubrique », « Situation »…), famille, champs du formulaire (« Champs… »), description, commentaires (gardés en notes), et la **zone des étapes** à partir du premier titre « Étape », « Groupe », « Task » ou « OLA » jusqu'au bout de la ligne. Une colonne sans titre se juge à son contenu : « Menu déroulant » est ignoré, « Selection … » devient un champ de sélection ; parmi les autres avant les étapes, la dernière est la situation et la première la famille. La famille fusionnée ou laissée vide reprend celle du dessus ; sans colonne famille, c'est le nom de l'onglet.
  - **Zone des étapes, classée par contenu.** Les colonnes s'y décalent (sans étape 2, le texte de clôture tombe sous « Groupe de compétence 2 ») : chaque cellule est lue de gauche à droite et classée par `classifyStepCell`, jamais par sa colonne. « Task - … » est une task (une parenthèse qui fait phrase devient sa note) ; « 3 jours ouvrés … » un OLA, dont les lignes « Si … » portent les règles ; « Clôture service P » le groupe qui clôture ; « Solved/Not solved/No answer : clôture » la règle de clôture ; « … reprend la main » une reprise en main ; « Reopen » une note ; « Si pas complexe » une condition ; un texte de décision (« Si pas de retour… passe étape 2 ») une règle ; un nom court (huit mots au plus, première ligne) un groupe de compétence, avec « + assignee manuel » noté à part ; une phrase longue une note. Une étape est (groupe, task, OLA) : un renseignement déjà pris, ou un groupe ou une task après un OLA, ouvre l'étape suivante. Une étape sans groupe ni task n'existe pas.
  - **Variante de décision**, d'après les règles lues et le nombre d'étapes réelles : `one_step` (une task, puis clôture), `escalation` (task 2 si la task 1 n'est pas résolue ou sans réponse), `conditional_step2` (« Si Ok … création auto » : task 2 seulement si accord), `complex_escalation` (« Si complexe … » : task 2 seulement si cas complexe), `takeover` (étape 2 annoncée, mais le propriétaire reprend la main : aucune task 2 inventée). Sans réponse dans l'OLA, la task compte comme non résolue ; c'est toujours le propriétaire qui clôture.
  - **Avertissements**, chacun avec sa cellule d'origine (« J3 ») et, quand il faut trancher, la question à poser au métier. Rouge : SLA absent ou illisible, pas de groupe ou pas d'OLA à l'étape 1. Orange : reprise en main sans task 2, étape 2 annoncée sans groupe ni task, étape 2 sans règle qui dit quand la créer, critère « complexe » non défini, « Si pas complexe » sans étape 2 (gardé en note), SLA différent de OLA 1 + OLA 2, SLA plus court que l'OLA seul, OLA de l'étape 2 absent. Information : colonnes décalées lues par contenu, SLA plus long que l'OLA seul (marge). Une ligne qui nomme une situation sans SLA ni étape n'est pas encore décrite : elle est comptée à part (`skipped`).
  - **Vérifié** en privé sur un vrai classeur de spécification (jamais versionné) : ses douze situations remplies sont lues avec la bonne variante (escalade avec assignee manuel, une étape, reprise en main, cas complexe, étape 2 si accord).
- **Modèle « parcours »** (`modeles/parcours.ts`, `situationToProcess`, `situationsToProcesses`). Le process d'une situation, nommé « Famille · Situation » (`situationName`), source « tableau », toujours dans le même ordre : départ « Choisir la situation et remplir le formulaire » (Demandeur) ; « Ticket créé et attribué au propriétaire (SLA n JO) » (propriétaire) ; pour chaque task, « Task n : … (OLA n : n JO) » (groupe, délai = OLA, « · assignee à renseigner à la main » si besoin), décision « Réponse dans l'OLA n ? » (Non : non résolue, sans réponse = not solved), décision « Task n résolue ? », états « Task n résolue (solved) » et « Task n non résolue (not solved ou sans réponse) ». Puis selon la variante : une étape, les deux états vont à la clôture ; escalade, non résolue mène à la task 2 ; étape 2 si accord, résolue mène à la task 2 ; reprise en main, les deux états mènent à « Le propriétaire reprend la main », sans task 2 inventée ; cas complexe, non résolue mène à la décision « Cas complexe ? » (Oui : task 2, Non : clôture). Fin : « Ticket clôturé par le propriétaire » (groupe de clôture, sinon propriétaire). Les délais n'étant que sur les tasks, le chemin le plus long de la simulation est OLA 1 + OLA 2, à comparer au SLA. `situationLevel` donne le niveau le plus grave des avertissements d'une situation (`null` : lue sans ambiguïté).
- **Modèle « template de formulaire »** (`modeles/formulaire.ts`, `readFormTemplate`). Le classeur qui décrit un formulaire de demande avant sa création dans l'outil de tickets. Il s'affiche et se remplit dans l'écran « Formulaire » (voir l'écran Importer), puis mène au process de la situation choisie (voir « Du formulaire au process »).
  - **Onglets**, trouvés par leur nom sans numéro (`bareSheetName`) : « Basic info » (nom, description courte « Description » ou « Short Description », description longue « Item Details », type de ticket, mots clés), « Location » (catalogues, catégories), « Questions », « Access » (« Disponible pour » / « Available for », « Pas disponible pour » / « Not available for »), « Fulfillment flow » (tasks : titre, groupe, séquence) et « Assignment & Summary » (groupe propriétaire, résumé du ticket). Location et Access sont facultatifs ; leurs listes se séparent par des virgules, des points-virgules ou des retours à la ligne. L'anonymisation renomme les publics d'Access comme les groupes. Dans « Basic info », « Location », « Access » et « Assignment », la valeur est lue dans la colonne « Your Value » (ou « Valeur »), sinon en seconde case d'une ligne de deux.
  - **Questions** (`readRecords`). Disposition d'un vrai template : une colonne par question (« Question 1 », « Question 2 »…, et les colonnes remplies d'après même sans titre), une ligne par propriété, reconnue à son intitulé, en français ou en anglais : nom, format, obligatoire, explication (« Values of Question »), conditions (« Behaviour of Question »), aide (« en italique », « Help Text »), exemple. Les guillemets qui entourent toute l'aide ou tout l'exemple sont retirés (`unquote`). La disposition inverse (une ligne par question, une colonne par propriété) est lue aussi. Les questions sans rien d'écrit sont ignorées.
  - **Types** (`questionType`), en français ou en anglais : texte sur une ligne ou plusieurs, oui / non, menu déroulant, cases à cocher, liste, échelle, référence, date, date et heure, email, lien, adresse IP, pièce jointe, libellé, texte mis en forme, section, séparateur. L'explication donne, selon le type, les **choix** (lignes à tiret ; sinon un par ligne sans tiret, si chaque ligne est courte et ne finit ni par « . » ni par « : » ; choix entre guillemets sur une ligne, `"Only me","Several users"`, une virgule pouvant être dans un choix ; ou « Cas 1, Cas 2 » sur une ligne), les **champs à remplir** d'un libellé (lignes qui finissent par « : », comme « Téléphone : ») ou les **documents attendus** d'une pièce jointe. Un texte mis en forme (« Rich Text Label », « Libellé au format RTF ») sans champs affiche son explication, dont les liens s'ouvrent d'un toucher (`splitLinks`).
  - **Règles de lecture** (valables pour tout template ; les templates mêlent au formulaire des notes pour l'équipe qui le construira). `splitField` : « Nom / Prénom du contact » donne « Nom du contact » et « Prénom du contact ». Un rappel (`REMINDER` : ligne qui commence par « ! » ou parle de « Nbre de caractères ») arrête la lecture des champs ; `readLimits` y lit les longueurs (« Raison Sociale 40 », « CP 5 ») et `fieldLimits` donne à chaque champ la plus précise dont le nom est dans le sien (`limits` de la question : `maxLength` du champ et « 40 caractères au plus » à côté de son nom) ; le rappel devient un avertissement « info » (« Rappel pour l'équipe, retiré du formulaire »). Sous des choix, la lecture des choix s'arrête à « Dans le cas », « Pièce jointe » ou « Documents » (`CASES_START`) ; `readCases` lit chaque « Dans le cas de X » et ses documents (une ligne « ou par défaut » est ignorée : chaque document est demandé). Puis `expandDocuments` : une pièce jointe qui liste plusieurs documents devient un libellé suivi d'une pièce jointe par document (obligatoire sauf « uniquement », « si », « facultatif », « optionnel », `OPTIONAL_DOCUMENT`), et chaque « cas » ajoute après la question à choix un titre « Documents à fournir : choix » puis une pièce jointe par document, conditionnés au choix (obligatoires si le texte dit « obligatoire » ; un cas sans choix correspondant donne un avertissement orange). Cases à choix unique : `questionType` range aussi « Bouton radio », « Choix unique », « Choix multiple » et « Multiple Choice » dans les cases à cocher, et `isSingleChoice(format, explication)` pose `single: true` pour ces formats (le « Multiple Choice » des outils de tickets est une seule réponse parmi plusieurs) ou une explication qui dit « une seule réponse » / « un seul choix » ; « plusieurs », « choix multiples » ou « multi-select » restent à choix multiples. À l'écran, `Checkboxes` avec `single` dessine des boutons ronds (rôle `radio`, groupe `radiogroup`) et cocher un choix remplace l'ancien : la réponse reste une liste, d'un élément, pour les conditions et le lien au workflow. Sous la question : « Un seul choix possible » ou « Plusieurs choix possibles », sauf si l'aide du template dit déjà la même chose (`sameText`, sans accents, majuscules ni ponctuation). Champs « et/ou » : `readFields` lit les champs d'un libellé ; deux lignes reliées par une ligne « et/ou » ou « ou » (`CONNECTOR`) sont deux champs, même sans « : », et forment un groupe ; une ligne « A et/ou B : » (`INLINE_AND_OR`) aussi. Les groupes vont dans `FormQuestion.atLeastOne` (une liste de groupes de noms de champs). `fieldName` retire la consigne du nom (« Entrer le », « Saisir un », « Indiquer votre »…). Dans `reponses.ts`, un groupe sans aucun champ rempli donne « Remplissez au moins l'un de ces champs : A ou B » ; `isFieldOptional` dit qu'un champ peut rester vide quand la question est facultative ou qu'un autre champ de son groupe est rempli ; les autres champs d'une question obligatoire restent demandés. À l'écran (`FormField`), chaque champ d'une question obligatoire porte son astérisque ; avant le premier champ d'un groupe, la note « Remplissez au moins l'un des deux : A ou B » ; un champ de groupe vide devenu facultatif affiche « (facultatif) » à la place de l'astérisque (et dans `accessibilityHint`). Enfin, un choix « Autre », « Autres » ou « … (Préciser) » (`OTHER_OPTION`) d'un menu ou de cases à cocher reçoit ses compléments (`partOf` : le numéro de la question), conditionnés à ce choix et obligatoires, placés après les documents des autres choix : si la question a des « cas » à documents, une pièce jointe « Document joint » et un texte « Description du document joint » ; sinon un texte « Précisez « Autre » ». Les questions sont renumérotées, conditions et `partOf` compris. À l'écran, une suite de questions à la même condition n'affiche la pastille « S'affiche si » que sur la première.
  - **Conditions d'affichage** : la ligne « Conditions » (« Si Question 2 = Cas 3 », plusieurs reliées par « et ») ; sinon l'intitulé, où les vrais templates les écrivent : « Si OUI : … », « Si NON : … » et « Reprise = NON » suivent la question oui / non précédente ; « MOTIF 2 : … » suit le choix « MOTIF 2 » d'une question précédente (cases à cocher, menu). Toutes doivent être vraies. `isQuestionVisible(question, réponses)` dit si une question s'affiche (une réponse de cases à cocher est la liste des choix cochés).
  - **Avertissements**, avec l'onglet et la cellule : format inconnu (affiché comme un texte), question sans format (affichée comme un libellé, simple information), menu déroulant sans choix, condition non comprise, préfixe « MOTIF » ou « Si OUI » sans question qui lui réponde, template encore vide.
  - **Vérifié** en privé sur deux vrais templates (jamais versionnés) : les 21 questions du premier sont lues avec leur type, leurs champs, leurs documents et leurs conditions (28 après les règles de lecture : quatre pièces jointes pour les documents d'une cession, la dernière facultative, un titre et une pièce jointe obligatoire par document pour chaque lien juridique (trois, deux et une), nom et prénom séparés, quatre rappels de longueurs retirés) ; le second, vide, donne l'avertissement attendu. Huit vrais templates anglais (jamais versionnés) sont lus sans aucun avertissement orange, avec tous les choix de leurs menus.

</details>

- **Process d'un classeur** (`index.ts`, `workbookToProcesses`) : un process par onglet « process », avec des identifiants distincts ; les remarques d'un onglet sont précédées de son nom quand il y en a plusieurs.

<details>
<summary>Détail : tests des tableaux</summary>

**Tests** (`tableau/__tests__/`). Un classeur fabriqué en code (`tableau/__fixtures__/classeur.ts`) avec textes partagés et enrichis, texte en ligne, booléen, formule, dates, fusion, onglet masqué écrit avec un préfixe d'espace de noms et onglet graphique ; les vrais classeurs fictifs de `docs/exemples/` enregistrés par un tableur ; les CSV (guillemets, encodages) ; la reconnaissance de chaque genre d'onglet et les fichiers refusés ; le tableau de process d'exemple en .xlsx et .csv (titre, rôles, acteurs, délais, branches « oui » / « non »), un acteur fusionné, un tableau suivi d'une note, plusieurs onglets avec leurs remarques ; `tableau-a-completer.xlsx` d'abord non reconnu, puis lu avec les colonnes choisies, refusé sans colonne Étape, et reconnu seul grâce aux titres appris ; pour les workflows SLA / OLA (`sla-ola.test.ts`), l'exemple fictif de la spécification (escalade, une étape avec colonnes décalées et reprise en main), chaque variante, les contrôles (SLA différent de la somme des OLA, étape 2 annoncée sans groupe, SLA ou groupe absent, marge, « Si pas complexe »), la famille fusionnée, les colonnes sans titre, le classement de chaque genre de cellule et les six situations de `workflow-sla-ola.xlsx` ; pour les parcours (`parcours.test.ts`), le process de chaque variante sur l'exemple (étapes, acteurs, délais, liens oui / non, pas de task 2 inventée pour une reprise en main, décision « Cas complexe ? »), une situation sans SLA ni groupe, le chemin critique simulé égal à OLA 1 + OLA 2, les noms et identifiants uniques, et le niveau de chaque situation ; pour les templates de formulaire (`formulaire.test.ts`), le template d'exemple (informations, tasks, type et contenu de chaque question, conditions, affichage selon les réponses), les règles de lecture (nom et prénom séparés, rappel de longueurs retiré et appliqué, une pièce jointe par document, documents d'un choix coché), les conditions « Si OUI » et « X = NON », une question sans titre de colonne, la disposition une ligne par question, les avertissements, un template vide et les formats en français et en anglais ; pour le remplissage (`reponses.test.ts`), les questions affichées selon les réponses (une réponse à une question cachée ne compte pas), les réponses obligatoires manquantes, les champs d'un libellé, les formats (e-mail, adresse web, IP, date, date et heure), les questions sans réponse attendue et le récapitulatif.

</details>

</details>

### Règles de lecture apprises (`src/import/rules.ts`, `src/data/rules-store.ts`)

SimuFlow apprend des corrections faites dans l'éditeur, pour ne pas les redemander au prochain import. À l'enregistrement, `learnRules(avant, après)` compare chaque étape à elle-même (par identifiant ; une étape supprimée ne compte pas) et ne garde que ce qui vaut pour **tout** le schéma :

- **acteur** : toutes les étapes lues avec l'acteur A ont reçu le même acteur B (majuscules ignorées). Changer l'acteur d'une seule étape parmi d'autres du même acteur reste une correction ponctuelle ;
- **colonne** (tableaux Excel et CSV) : apprise non pas dans l'éditeur, mais quand l'utilisateur choisit les colonnes d'un onglet non reconnu (`learnColumnRules(titres, choix)`, ajoutée par `addReadingRules`). Une règle par titre choisi, sauf les titres vides, les colonnes ignorées et les titres que l'app comprenait déjà pareil (« Étape » lu comme l'étape). Elle ne change pas les process lus : elle sert à reconnaître les colonnes (`learnedHeaders`). Phrase : « Colonne « Pilote » lue comme l'acteur » ;
- **rôle** : toutes les étapes d'une même forme ont changé de rôle, toutes pour le même. La forme est lue à l'import (`shapeOf` dans `drawio.ts` : `shape=…`, sinon `rhombus`, `ellipse`, `hexagon`…, sinon rectangle arrondi ou non) et gardée dans `Step.shape`. Pour un rectangle, forme la plus courante, il faut au moins deux étapes corrigées pareil ; une forme particulière (hexagone…) suffit une fois.

![Import corrigé d'après les règles apprises, puis la liste des règles dans Profil](captures/etape-L3a-regles.png)

<details>
<summary>Détail</summary>

Les règles sont enregistrées sur le téléphone dans `regles-lecture.json` (même mécanisme que les process, `saved-file.ts` prend désormais un nom de fichier ; sur le web, `simuflow.regles-lecture` dans le stockage local), au format `{ "format": "simuflow-regles", "version": 2, "rules": [...], "pending": false, "forgotten": [] }` (la version 1, sans `pending` ni `forgotten`, est relue comme « tout reste à envoyer »), les règles étant relues par `parseRules`. Une nouvelle règle sur le même acteur, la même forme ou le même titre de colonne remplace l'ancienne (`mergeRules`).

**Sur le compte.** Connecté, les règles suivent la synchronisation des process (`syncReadingRules`, appelée par `cloud-sync.ts` après les process, et dès qu'une règle est apprise ou oubliée). Le magasin garde `pending` (un changement pas encore envoyé) et `forgotten` (les règles oubliées ici). `reconcileRules` décide : sans changement local, les règles du compte remplacent celles du téléphone ; sinon, celles du compte, moins les oubliées, plus celles apprises ici (qui gagnent sur le même acteur ou la même forme), et le résultat est envoyé. Un échec (réseau, table pas encore créée) n'empêche pas la synchronisation des process : les règles restent marquées et repartent la fois suivante. À la déconnexion, les règles déjà sur le compte quittent le téléphone ; celles pas encore envoyées restent et partiront avec le prochain compte connecté, comme les process.

À l'import, `applyReadingRules` applique les règles à chaque page lue (`applyRules`) avant l'aperçu, qui affiche « Corrigé d'après vos corrections précédentes » avec la phrase de chaque règle qui a servi (`describeRule`). La page Profil liste les règles, chacune avec « Oublier ». L'export JSON n'écrit pas `shape`.

<details>
<summary>Tests</summary>

**Tests.** Douze tests dans `rules.test.ts` : acteur renommé partout, acteur changé sur une seule étape (rien d'appris), forme particulière vue une fois, rectangles (deux exigés), étapes supprimées, application et phrases, process rendu tel quel sans règle utile, remplacement d'une règle, relecture d'un fichier abîmé, accord téléphone-compte, règles de colonnes (ce qui est appris, phrase, relecture, remplacement). Six dans `rules-store.test.ts` : relecture au démarrage, envoi et reprise des règles du compte, rien d'envoyé sans changement, oubli propagé au compte, déconnexion, application à un import.

</details>

![Profil : les règles, gardées sur le téléphone tant qu'on n'est pas connecté](captures/etape-L3b-compte.png)

</details>

## 3. Scanner et module natif

La fonction téléphone principale : photographier un tableau de process et le transformer en workflow. La lecture du texte se fait sur l'appareil, par un module natif écrit pour l'app (Swift et Kotlin), ou par Tesseract dans le navigateur ; le reste est du TypeScript partagé.

### Écran Scanner (`src/app/(tabs)/scanner.tsx`)

L'écran vit dans `src/components/scanner-screen.tsx` ; `(tabs)/scanner.tsx` le réexporte. Dans le cadre Océan de la version web, `(tabs)/scanner.web.tsx` affiche à la place `OceanScanner` (`src/components/web/ocean-import.tsx`, refonte web, étape 6) : la photo (ou un tableau d'exemple incliné, avec la ligne de lecture) à gauche ; à droite « Lecture du tableau », ce qui est reconnu (`tableSummary` : étapes dans l'ordre, acteurs sans doublon), « Créer le process », « Créer et corriger » et « Choisir une photo ». La lecture est la même que sur l'écran du téléphone (`recognizeText`, `groupRows`, `findTable`, `saveScannedProcess`).

![Scanner de la version web](captures/etape-w13-scanner.png)

Reprend l'écran 6 de la maquette : titre, consigne (« une colonne par information : étape, acteur, délai »), viseur aux quatre coins, déclencheur rond et bouton de lampe. L'écran reste sombre dans les deux thèmes, comme une app photo (couleurs fixes `SCAN`).

- **Autorisation** (`useCameraPermissions` d'`expo-camera`) : tant qu'elle n'est pas donnée, l'écran explique à quoi sert l'appareil photo et propose « Autoriser ». Refusée pour de bon (`canAskAgain` faux), le bouton devient « Ouvrir les réglages » (`Linking.openSettings`).
- **Aperçu** : `CameraView` (caméra arrière), monté seulement quand l'onglet est affiché (`useIsFocused`), pour libérer l'appareil photo ailleurs. La lampe passe par `enableTorch`. Le déclencheur attend `onCameraReady` ; un échec de démarrage ou de prise de vue s'affiche sous le viseur.
- **Photo** : `takePictureAsync({ quality: 0.8 })` ; la photo (fichier dans le cache de l'app) remplace l'aperçu, avec « Reprendre la photo ». Elle n'est envoyée nulle part.
- **Configuration** (`app.json`, plugin `expo-camera`) : message d'autorisation iOS en français ; ni micro, ni lecture de codes-barres (`microphonePermission: false`, `recordAudioAndroid: false`, `barcodeScannerEnabled: false`), ce qui évite des autorisations inutiles. Après ce changement : `npx expo prebuild --clean --platform ios`, puis recompiler.

![Scanner : la demande d'autorisation, le viseur, puis la photo prise (navigateur, caméra de test)](captures/etape-10a-scanner.png)

**Refonte R13.** Le viseur prend toute la hauteur, aux coins de 28 ; ses quatre coins arrondis sont dans la couleur d'accent, et une ligne de balayage lumineuse descend puis remonte (Reanimated `withRepeat`) tant que l'appareil est prêt ; avec « Réduire les animations », elle reste immobile au milieu. La consigne est une pastille posée sur l'image. Le déclencheur et la lampe sont dans une barre arrondie. Un bouton « ? » en haut à droite ouvre « Bien scanner un tableau » (`HelpSheet`). Après la lecture, les colonnes reconnues sont des pastilles au-dessus des lignes du tableau. Dans le navigateur, l'écran garde son bouton « Prendre ou choisir une photo ».

![Scanner (refonte R13) : le viseur avec la ligne de balayage, puis le tableau lu (caméra de test, lecture simulée pour la capture)](captures/etape-r13-scanner.png)

<details>
<summary>Détail</summary>

- **Lecture du texte** : juste après la photo, `recognizeText` (module `modules/text-recognition`, voir plus bas) lit le texte sur le téléphone. Un voile et un indicateur couvrent la photo pendant la lecture. Si le module a recadré la photo sur le document, c'est l'image recadrée qui s'affiche. Le texte lu est rangé en lignes par `groupRows` (`src/scan/rows.ts`), puis `findTable` (`src/scan/table.ts`) n'en garde que le tableau : « Tableau trouvé : 4 étapes. Texte autour ignoré : 8 lignes. », et un aperçu en colonnes (titres en bleu, « – » pour une case vide). Sans ligne de titres reconnue, l'écran le dit et montre tout le texte lu, cellules séparées par « · ». Sans texte trouvé ou en cas d'échec, un message invite à reprendre la photo. Dans Expo Go, où le module n'existe pas, l'écran dit que la lecture n'est pas encore disponible. Sur le web, l'écran ne montre pas de viseur : voir « Scanner dans la version web » plus bas.
- **Créer le process** : sous un tableau trouvé, « Créer le process » le transforme en process (`tableToProcess`, voir plus bas), applique les règles de lecture apprises (`applyReadingRules`, comme à l'import d'un fichier), l'ajoute à la liste (`addImportedProcess` : enregistré sur le téléphone et synchronisé avec le compte) et ouvre sa fiche. « Créer et corriger » ouvre en plus l'éditeur par-dessus la fiche. Le nom est le titre écrit au-dessus du tableau, sinon « Tableau scanné du 31/10/2026 ». Le Scanner revient ensuite au viseur. « Reprendre la photo » reste à côté.

**Accessibilité.** Le déclencheur est un bouton « Prendre la photo », annoncé désactivé tant que l'appareil n'est pas prêt ; la lampe est un interrupteur qui annonce son état. Les messages sous le viseur sont lus dès qu'ils changent.

![Scanner : le tableau 1 des exemples photographié, puis le texte lu rangé en lignes et en colonnes](captures/etape-10b-lecture.png)

![Scanner : la photo recadrée sur le document, puis le tableau seul, sans le texte autour](captures/etape-10b-plus-cadrage.png)

</details>

### Du tableau au process (`src/scan/to-process.ts`)

TypeScript pur, testé. `tableToProcess(tableau, nom, préfixe)` rend le même résultat qu'un import de fichier (`ImportResult` : le process et des remarques), avec `source: 'scan'` :

- **Étapes** : une par ligne qui a un intitulé (une ligne sans intitulé est ignorée, avec une remarque). Le numéro de la colonne « N° », ou à défaut le rang de la ligne, sert à relier les étapes. Acteur : la case de la colonne acteur ; vide, une remarque dit de le compléter dans l'éditeur.
- **Délai** (`delayOf`), en jours ouvrés : « 2 JO », « 3 jours » (lecture des fichiers, `durationOf`), « 4 h » (journée de 8 h, donc 0,5), « 1 sem. » ou « 2 semaines » (5 jours ouvrés par semaine), ou un nombre seul. « — » ou une case vide : pas de délai. Un délai illisible donne une remarque.
- **Liens** : avec une colonne « Suite » (`nextOf`), un numéro (« 2 »), plusieurs (« 3, 4 »), des cas (« oui → 3 ; non → 4 », aussi « oui -> 3 », « oui : 3 », ou sans « ; » quand la lecture l'a perdu), ou « fin ». Une case vide mène à la ligne suivante, comme l'absence de colonne Suite. Une suite vers un numéro absent du tableau, ou illisible, donne une remarque.
- **Rôles**, d'après les liens : plusieurs sorties, décision ; rien n'arrive, départ ; rien ne part, fin ; sinon tâche. Sans aucun départ (le premier pas est dans une boucle), la première étape le devient.

<details>
<summary>Tests</summary>

Neuf tests : les délais, la colonne Suite, une suite vers une ligne absente, puis les six tableaux d'exemple, de la photo (positions relevées) jusqu'au process. On retrouve ce que chaque tableau annonce dans « Attendu » : 6,5 JO pour le tableau 1, 4,5 JO pour le 2, une décision et deux chemins pour le 3, les délais du 4, la boucle et l'acteur manquant du 5, deux décisions, deux fins et trois chemins pour le 6.

</details>

![Scanner : le tableau trouvé, « Créer le process », puis la fiche du process créé](captures/etape-10d-process.png)

### Scanner dans la version web (`modules/text-recognition/index.web.ts`)

Dans le navigateur, pas de module natif : `index.web.ts` remplace `index.ts` (Metro prend la version `.web.ts`) et rend la même chose, avec **Tesseract** (`tesseract.js` 7), un moteur de lecture de texte libre qui tourne dans le navigateur en WebAssembly. La photo ne quitte pas l'appareil.

- **Écran.** Pas d'aperçu en direct : « Prendre ou choisir une photo » (`src/utils/pick-photo.web.ts`) crée un champ de fichier `accept="image/*"` avec `capture="environment"`. Sur téléphone, il ouvre l'appareil photo arrière ; sur ordinateur, le choix d'une image. L'image choisie (adresse `blob:`) suit ensuite le même chemin que la photo sur téléphone : lecture, tableau trouvé, « Créer le process » ou « Créer et corriger ». Un lien mène aussi à l'import de fichier.
- **Préparation de l'image** (dans `index.web.ts`). Réduite à 2 000 px de large au plus, passée en niveaux de gris, puis les traits du tableau sont effacés par `eraseTableLines` (`src/scan/table-lines.ts`, testé) : toute suite de pixels sombres plus longue que 12 % de la largeur (ou de la hauteur) est repeinte en blanc. Sans cela, Tesseract prend la grille pour une image et lit les cases de travers.
- **Lecture.** Mode d'analyse automatique de la page (`PSM.AUTO`) : sur les tableaux d'exemple, c'est lui qui lit le mieux les numéros seuls de la colonne « N° ». Le moteur est créé une fois, au premier Scanner, puis gardé.
- **Des mots aux cases** (`wordsToTextLines`, `src/scan/words.ts`, testé). Tesseract rend des lignes de mots avec leur boîte en pixels. Les mots sont regroupés en cases, coupées quand l'écart entre deux mots dépasse la hauteur du texte, comme ML Kit sur Android. La hauteur de chaque case vient de la hauteur des minuscules et de la ligne de base données par Tesseract, et pas de la boîte des lettres (« Étape », avec son accent, serait sinon plus haut que les autres titres, et `findTable` le prendrait pour un texte d'une autre taille). Les traits lus comme du texte (« | », « — ») sont ignorés, et « 1J0 » redevient « 1 JO ». `groupRows` et `findTable` servent ensuite sans changement.
- **Fichiers du moteur.** `scripts/ocr-web.mjs` copie de `node_modules` vers `public/ocr/` le worker, le moteur WebAssembly (trois versions : le worker prend la plus rapide que le navigateur accepte) et les données du français (`fra.traineddata.gz`), environ 12 Mo au total, dont 6 Mo chargés au premier Scanner. Ils sont servis avec l'app (`/SIMUFLOW/app/ocr/`) : le navigateur ne télécharge rien ailleurs. `public/ocr/` n'est pas versionné ; `npm run web` et `npm run export:web` (utilisé par la publication) lancent la copie.

**Vérifié** avec Playwright sur l'export servi comme sur GitHub Pages, avec des captures des tableaux 1, 3 et 6 de `docs/exemples/tableaux-a-scanner.html` : les trois tableaux sont trouvés avec toutes leurs étapes (4, 5 et 7), en 1,5 à 2 s chacun. Limites vues : les flèches des suites (« oui → 3 ; non → 4 ») sont parfois mal lues, et une colonne étroite peut perdre son titre. « Créer et corriger » permet de vérifier.

![Le Scanner dans le navigateur : choisir une photo, le tableau trouvé, le process créé](captures/etape-17-scanner-web.png)

### Module natif de lecture du texte (`modules/text-recognition/`)

Un module Expo local (Expo Modules API), écrit pour l'app. Expo le trouve seul dans `modules/` (autoliaison, pas de dépendance à ajouter) ; il est compilé avec l'app, donc il faut refaire `npx expo prebuild --clean --platform ios` puis recompiler (sur Android, un nouveau build EAS). Il ne marche pas dans Expo Go. Les deux versions, Swift et Kotlin, rendent la même chose : le côté JavaScript ne sait pas sur quel téléphone il tourne.

| Fichier | Rôle |
| --- | --- |
| `expo-module.config.json` | Déclare le module pour iOS (`TextRecognitionModule`) et Android (`expo.modules.textrecognition.TextRecognitionModule`) |
| `ios/TextRecognition.podspec` | Le pod : iOS 16.4, dépend d'`ExpoModulesCore` et du framework `Vision` |
| `ios/TextRecognitionModule.swift` | Le code natif iOS |
| `android/build.gradle` | La bibliothèque Android : ML Kit (`com.google.mlkit:text-recognition`, modèle latin inclus dans l'app) et `androidx.exifinterface` |
| `android/src/main/java/expo/modules/textrecognition/TextRecognitionModule.kt` | Le code natif Android |
| `index.ts` | Le côté JavaScript : `recognizeText(uri)` et `isTextRecognitionAvailable` |

**Côté Swift.** Le module s'appelle `TextRecognition` et expose une fonction asynchrone `recognizeTextAsync(uri)`, exécutée hors du fil principal (l'interface ne gèle pas). Elle :

1. ouvre la photo à partir de son adresse de fichier (`UIImage(contentsOfFile:)`), sinon lève `ImageNotReadableException` (« La photo n'a pas pu être lue », avec son chemin), et la remet droite (orientation EXIF convertie en `CGImagePropertyOrientation`, image Core Image `oriented`) ;
2. **recadre** : `VNDetectDocumentSegmentationRequest` cherche le document dans la photo (feuille, écran, tableau). S'il est trouvé avec une confiance d'au moins 0,5 et qu'il occupe entre 15 % et 90 % de la photo, le filtre Core Image `CIPerspectiveCorrection` le découpe selon ses quatre coins et le redresse, comme l'appareil photo de l'iPhone avec un document. Le recadrage est un plus : s'il échoue, la photo entière est lue ;
3. lance une requête Vision `VNRecognizeTextRequest` en mode précis (`.accurate`), avec correction de la langue, pour le français puis l'anglais, sur l'image recadrée (ou la photo) ;
4. renvoie `lines` : pour chaque morceau de texte trouvé, le texte le plus probable, sa confiance (0 à 1) et sa boîte en fraction de l'image lue. Vision compte la hauteur depuis le bas : le module la retourne (`y = 1 - maxY`) pour que l'origine soit en haut à gauche, comme à l'écran. Si la photo a été recadrée, il renvoie aussi `uri`, l'image recadrée enregistrée en JPEG dans le dossier temporaire de l'app, pour l'afficher.

Tout se passe sur le téléphone : aucun envoi réseau, aucun service extérieur.

**Côté Kotlin (Android).** Le même module `TextRecognition`, avec la même fonction `recognizeTextAsync(uri)`. Elle :

1. ouvre la photo (`BitmapFactory`), réduite à 2 500 pixels au plus pour ménager la mémoire, et la remet droite d'après son orientation EXIF (`ExifInterface`, rotation par une `Matrix`) ; sinon elle rejette avec `ImageNotReadableException` ;
2. la lit avec ML Kit (`TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)`, alphabet latin, accents compris). Le modèle est inclus dans l'app (environ 4 Mo) : la lecture marche sans réseau, dès l'installation. ML Kit répond de façon asynchrone ; la fonction prend une `Promise` qu'elle tient ou rejette (`TextNotReadException`) ;
3. renvoie `lines`, comme sur iOS. ML Kit lit parfois toute une ligne de tableau d'un seul tenant (« Recevoir la demande Accueil 0,5 JO »). Le module la recoupe là où deux mots sont séparés par un grand blanc (plus d'une fois et demie la hauteur du texte) : chaque morceau correspond alors à une cellule, ce qu'attend `findTable`. Boîtes en fraction de l'image, origine en haut à gauche ; confiance de la ligne donnée par ML Kit.

Pas de recadrage sur Android : ML Kit n'a pas d'équivalent à la détection de document de Vision sans passer par son propre écran de scan. `findTable` retrouve de toute façon le tableau seul grâce à sa ligne de titres.

**Côté JavaScript.** `index.ts` charge le module avec `requireOptionalNativeModule('TextRecognition')`, qui renvoie `null` au lieu de planter là où il n'existe pas. `isTextRecognitionAvailable` permet à l'écran de le dire.

**Ranger en tableau** (`src/scan/rows.ts`, TypeScript pur, testé). Vision rend des morceaux de texte en vrac, chacun avec sa boîte. `groupRows` les regroupe en lignes : deux morceaux sont sur la même ligne si leurs centres verticaux sont à moins de 0,6 fois la hauteur du plus petit. Chaque ligne est ensuite triée de gauche à droite (une cellule par morceau), et les lignes de haut en bas. `tableSize` donne le nombre de lignes et de colonnes (la ligne la plus remplie). Trois tests : un tableau en désordre, une photo légèrement penchée, et un texte vide.

**Garder le tableau seul** (`src/scan/table.ts`, TypeScript pur, testé). Même recadrée, une photo contient souvent autre chose que le tableau : onglets du navigateur, titre de la page, notes. `findTable` :

1. cherche la **ligne de titres** : la première qui nomme au moins deux colonnes connues, dont l'étape. `headerKind` compare sans accents ni majuscules : étape (« Étape », « Tâche », « Activité », « Action »…), acteur (« Acteur », « Responsable », « Qui », « Service », « Rôle », « Équipe »…), délai (« Délai », « Durée », « Temps »…), numéro (« N° », « No », « # »), suite (« Suite », « Suivant », « Après »…). Sans ligne de titres, il renvoie `null` ;
2. place chaque **colonne** là où commence son titre ; un texte va dans la colonne dont le titre commence juste avant lui (avec une marge de 3 % de la largeur, pour un « 1 » centré sous « N° ») ;
3. garde les lignes suivantes **tant qu'elles appartiennent au tableau** : pas plus de 1,8 fois l'écart entre les titres et la première ligne, un texte au moins 70 % aussi haut que les titres (la note « Attendu » en dessous est plus petite), et aucun texte qui déborde d'une colonne sur la suivante (une phrase déborde, une cellule jamais). La première ligne qui échoue termine le tableau ;
4. recolle une **cellule écrite sur deux lignes** : une ligne serrée contre la précédente (moins de 0,7 fois l'écart habituel) avec du texte dans une seule colonne complète la cellule du dessus.

Il renvoie les colonnes (genre et titre lu), une ligne par étape avec une cellule par colonne (vide si rien n'est écrit), le nombre de lignes de texte ignorées, et le titre du tableau : un texte seul sur sa ligne, juste au-dessus des titres de colonnes (au plus 3 fois la hauteur du texte), qui n'est pas lui-même un titre de colonne. Les tests utilisent les six tableaux de `docs/exemples/tableaux-a-scanner.html` : la position de chaque texte a été relevée dans la page affichée par un navigateur (`__fixtures__/tableaux.json`), avec le texte autour de chaque tableau comme sur une vraie photo (fin du tableau précédent, titres, explications). Chaque tableau est retrouvé entier et seul : autres titres dans un autre ordre, numéros, cases vides, colonne « Suite », délais écrits de plusieurs façons, titre sur deux lignes.

### Raccourcis Siri (App Intents, iOS)

Sur iPhone (iOS 18 et plus), Siri, l'app Raccourcis et Spotlight peuvent ouvrir SimuFlow directement sur un onglet : « Ouvrir Projets dans SimuFlow », « Ouvre Scanner dans SimuFlow », « Ouvrir SimuFlow ». Rien côté Android ni web.

| Fichier | Rôle |
| --- | --- |
| `plugins/raccourcis-siri/Raccourcis.swift` | Le code Swift : l'écran à choisir (`EcranSimuFlow`, un `AppEnum` : Process, Scanner, Projets), l'action (`OuvrirEcranIntent`, un `AppIntent`) et les phrases de Siri (`RaccourcisSimuFlow`, un `AppShortcutsProvider`) |
| `plugins/with-raccourcis-siri.js` | Plugin de configuration Expo, déclaré dans `app.json` : pendant `npx expo prebuild`, il copie le fichier Swift dans `ios/SimuFlow/` et l'ajoute à la cible de l'app dans le projet Xcode |

- **Pourquoi un plugin et pas un module comme `text-recognition`.** iOS ne cherche les raccourcis que dans l'app elle-même : un module Expo est compilé à part (bibliothèque CocoaPods), ses App Intents ne seraient pas trouvés. Le plugin met donc le fichier dans la cible de l'app, sans toucher `ios/` à la main.
- **Comment l'action ouvre l'écran.** `perform()` renvoie un `OpenURLIntent` vers `simuflow://<écran>` (`simuflow://`, `simuflow://scanner`, `simuflow://projets`). Le système ouvre ce lien comme un lien tapé ailleurs : il lance l'app si elle était fermée, puis Expo Router affiche la route (`src/app/(tabs)/index.tsx`, `scanner.tsx`, `projets.tsx`). Aucun code TypeScript n'a changé.
- **iOS 18 minimum** : `OpenURLIntent` n'existe qu'à partir d'iOS 18 ; sur un iPhone plus ancien, l'app marche normalement, sans raccourci.
- **Compte Apple gratuit** : suffisant. Un raccourci d'app (App Shortcut) n'utilise ni l'option « Siri » ni aucun droit spécial (entitlement). Les phrases sont en français ; avec Siri dans une autre langue, l'action reste disponible dans l'app Raccourcis.
- **Recompiler** : c'est du code natif. Après la fusion : `npx expo prebuild --clean --platform ios`, puis `npm run ios:iphone`. Une mise à jour OTA ne peut pas l'ajouter.

## 4. Écrans

Expo Router associe chaque fichier de `src/app/` à un écran. Chaque section dit d'où viennent les données, ce que fait l'écran et comment il est rendu accessible.

### Navigation

Expo Router associe chaque fichier de `src/app/` à un écran.

| Fichier | Route | Écran |
| --- | --- | --- |
| `_layout.tsx` | | Pile de navigation principale (thème clair ou sombre, écran de démarrage) |
| `(tabs)/_layout.tsx` | | Barre d'onglets native : Process, Scanner, Projets, Réglages |
| `(tabs)/index.tsx` | `/` | Accueil : liste des process (écran dans `components/process-list-screen.tsx` ; sur le web, `index.web.tsx` y ajoute le tableau de bord) |
| `(tabs)/scanner.tsx` | `/scanner` | Scanner de tableau |
| `(tabs)/projets.tsx` | `/projets` | Projets : ceux que je pilote, puis ceux où je suis collaborateur (écran dans `components/projects-tab-screen.tsx` ; sur le web, `projets.web.tsx` le remplace par une grille de cartes sur grand écran) |
| `(tabs)/reglages.tsx` | `/reglages` | Réglages : carte du profil, apparence, langue, notifications, exemples, à propos |
| `profil.tsx` | `/profil` | Profil (ouvert depuis les Réglages) : bannière, chiffres, synchronisation, formulaires gardés, règles apprises, déconnexion, suppression du compte |
| `process/[id].tsx` | `/process/:id` | Détail d'un process |
| `projet/[id].tsx` | `/projet/:id` | Un projet : description, chef, ses process |
| `projet/nouveau.tsx` | `/projet/nouveau` | Créer un projet, ou le renommer avec `?id=` (fenêtre modale) |
| `projet/ajouter/[id].tsx` | `/projet/ajouter/:id` | Ajouter des process à un projet, à cocher (fenêtre modale) |
| `projet/ranger/[id].tsx` | `/projet/ranger/:id` | Ranger un process dans un projet (fenêtre modale) |
| `simulation/[id].tsx` | `/simulation/:id` | Simulation pas à pas (sur le web en grand écran : redirige vers l'onglet Simuler du process) |
| `voir/[token].tsx` | `/voir/:jeton` | Page d'un lien de consultation, sans compte : formulaire à essayer et / ou workflow simulé, avec un guide |
| `partager-lien.tsx` | `/partager-lien` | Créer un lien de consultation (`?source=form` ou `?source=process&id=…`) et gérer ses liens (fenêtre modale) |
| `suivi/[id].tsx` | `/suivi/:id` | Suivi d'une demande réelle |
| `import.tsx` | `/import` | Import d'un process (fenêtre modale) |
| `export/[id].tsx` | `/export/:id` | Export du schéma (fenêtre modale) |
| `formulaire.tsx` | `/formulaire` | Formulaire décrit par un template, à remplir comme le demandeur (fenêtre modale) |
| `formulaire-modifier.tsx` | `/formulaire-modifier` | Modifier le formulaire affiché : questions, types, pièces jointes, conditions (fenêtre modale) |
| `connexion.tsx` | `/connexion` | Connexion et création de compte (plein écran, illustration en haut), avec « Mot de passe oublié » ; avec `?lancement=1`, l'écran du premier lancement |
| `nouveau-mot-de-passe.tsx` | `/nouveau-mot-de-passe` | Nouveau mot de passe, ouvert par le lien de l'e-mail |
| `bienvenue.tsx` | `/bienvenue` | Présentation du premier lancement (plein écran) |

![Premier lancement : la bienvenue, ajouter ses process, suivre une vraie demande, puis « Revoir la présentation » dans le Profil](captures/etape-13c-bienvenue.png)

<details>
<summary>Détail</summary>

**Premier lancement** (`connexion.tsx`, `bienvenue.tsx`, `src/data/welcome-setting.ts`). Tant que la présentation n'a pas été vue (clé `simuflow.bienvenue` sur le téléphone), la liste ouvre d'abord l'écran de lancement par-dessus elle (`/connexion?lancement=1`, `presentation: 'fullScreenModal'`), seulement quand elle est elle-même affichée (`usePathname() === '/'` : ni par-dessus la page d'un lien d'acteur, ni une seconde fois). « Continuer sans compte » ou une connexion réussie le remplacent par la présentation (`router.replace('/bienvenue')`). Quatre pages : bienvenue (logo), ajouter ses process, rejouer et corriger, suivre une vraie demande. Dans un navigateur, une page « Installez SimuFlow » s'ajoute en deuxième (voir « Version web »). « Suivant », « Précédent » (toujours à sa place, invisible sur la première page, pour que les boutons ne bougent pas), « Passer » et, à la fin, « Commencer » ; les points annoncent « Page 2 sur 4 » ; chaque page arrive en fondu, sauf avec « Réduire les animations ». « Commencer » ou « Passer » la marquent vue. Elles referment l'écran par `router.dismissTo('/')`, et `unstable_settings = { anchor: '(tabs)' }` dans `_layout.tsx` garde les onglets sous les écrans modaux : le retour fonctionne même si la présentation est le premier écran affiché. Les Réglages (rubrique À propos) proposent « Revoir la présentation ». Le test Maestro touche « Continuer sans compte » puis passe la présentation si elles s'affichent (`runFlow` avec `when: visible`).

**Compte, version web** (`profil.web.tsx`, `src/components/web/ocean-account.tsx`). L'écran Profil du téléphone vit dans `src/components/profile-screen.tsx` ; `profil.tsx` le réexporte. Dans le cadre Océan et avec un compte connecté, `OceanAccount` reprend la page « Compte » de la maquette : à gauche l'avatar en 3D légère, le nom, le poste, « Compte activé », les chiffres (process, projets, formulaires), « Se déconnecter » ; à droite le profil que voit l'équipe (prénom, nom, poste → `updateMyProfile` ; l'e-mail du compte en lecture seule ; « Réessayer » si le profil n'a pas pu être lu), la sécurité (« Changer » envoie le lien de nouveau mot de passe, `requestPasswordReset`) et la zone sensible (suppression du compte, confirmée une seconde fois, `deleteAccount`). Sans compte, ou avec `?tous=1` (« Formulaires gardés, règles de lecture et le reste »), l'écran complet.

![Compte de la version web](captures/etape-w17-compte.png)

**Réglages, version web** (`(tabs)/reglages.web.tsx`, `src/components/web/ocean-settings.tsx`, refonte web, étape 7). L'écran du téléphone vit dans `src/components/settings-screen.tsx` ; `(tabs)/reglages.tsx` le réexporte. Dans le cadre Océan, `OceanSettings` reprend la maquette : Apparence (tuiles Clair / Sombre / Comme le système → `setThemeMode`, « Animations » Normales / Réduites → `setCalmMode`, taille du texte), Process (exemples → `setExamplesShown`, langue → `setLanguageSetting`), Compte (ouvre `/profil`) et Aide (manuel dans la langue de l'app, `manualUrl` ; raccourcis clavier et installation dépliables). « Tous les réglages » (`?tous=1`) ouvre l'écran complet. Test : `src/components/__tests__/reglages-web.test.tsx`.

![Réglages de la version web](captures/etape-w14-reglages.png)

**Réglages** (`(tabs)/reglages.tsx`, refonte R3). Troisième onglet (icône `slider.horizontal.3` / `tune`), à la place de l'ancien onglet Profil. Un titre, puis la **carte du profil** (`ProfileCard` : avatar rond couleur de la palette avec les initiales, ou une silhouette sans compte ; nom et « Mon profil, mon compte, mes données », ou « Se connecter » ; elle ouvre `/profil`). Puis des groupes `SettingsGroup` (`src/components/settings-row.tsx` : titre en petites capitales, bouton « ? » facultatif, carte arrondie, phrase d'état facultative dessous) faits de lignes `SettingsRow` (icône dans une pastille teintée, libellé, « ? », puis un interrupteur `Toggle`, une valeur ou une flèche) :

- **Apparence** : quatre pastilles de palette, puis Automatique / Clair / Sombre (`Segmented`, boutons radio) ; le « ? » explique les deux.
- **Langue** : Automatique / Français / English, avec son « ? ».
- **Notifications** : « Rappels d'échéance » et « Alertes du partage » (interrupteurs, chacun avec son « ? »), « Voir les alertes » (avec « 2 nouvelles »), « Notification d'essai » quand tout est accordé ; la phrase d'état et « Ouvrir les réglages » sous la carte.
- **Liste des process** : « Afficher les exemples ».
- **À propos** : « Revoir la présentation », « Politique de confidentialité » (navigateur), « Version » (le « ? » donne aussi la date de la mise à jour à distance), « Serveur SimuFlow » (`ServerRow` : point vert Joignable, rouge Injoignable ; toucher l'état relance la vérification).

Les longues phrases d'aide d'avant sont dans les « ? ». Test de composant : `src/components/__tests__/reglages-ecran.test.tsx` (carte sans compte, groupes, palette, « ? »).

![L'onglet Réglages : la carte du profil, l'apparence et la langue, les notifications et À propos, en Corail sombre, puis la page Profil](captures/etape-r3-reglages.png)

**Profil** (`profil.tsx`, refonte R4). Écran de la pile, sans barre du haut (`headerShown: false`) : il dessine sa propre bannière.

- **Bannière** (`Banner`) couleur `primary` de la palette, avec le chemin en S du logo en filigrane (`react-native-svg`, 16 % d'opacité). En haut, « Revenir » (rond) et, connecté, « Modifier » (ouvre `/mon-profil`). Puis l'avatar blanc de 78 points (initiales, `src/utils/initials.ts`, testé ; silhouette sans compte), le nom et « @identifiant · rôle » (ou « Sans compte · Vos process restent sur ce téléphone », ou l'invitation à compléter le profil). L'ensemble est lu comme un titre. Entrée en fondu montant, coupée si les animations sont réduites.
- **Chiffres** (`Stats`), carte qui chevauche la bannière : mes process importés (`useImportedProcesses`), ceux partagés avec moi (`useSharedProcesses`), mes formulaires gardés (`useSavedForms`), lus en une phrase par VoiceOver.
- **Synchronisation** (`SyncCard`, connecté) : icône nuage (vert, ou orange en cas d'échec), l'état (« Process synchronisés à 18:29 »…), « Process, formulaires et règles », et un bouton rond qui relance (`syncNow`, indicateur pendant la synchronisation). Sans compte, `SignInCard` : une phrase et le bouton « Se connecter ».
- **Mes formulaires** et **Règles de lecture apprises** : des `SettingsGroup` avec leur « ? » (qui dit aussi où ils sont gardés) ; chaque ligne (`ItemRow`) a son petit bouton « Retirer » ou « Oublier ».
- **Se déconnecter** (connecté), bouton pleine largeur.
- **Supprimer mon compte**, replié dans un cadre rouge : le premier toucher déplie ce qui sera effacé, seul « Supprimer définitivement » supprime (`deleteAccount`) : toujours deux demandes.
- En développement seulement, « Démo · état de la liste des process ».

Test de composant : `src/components/__tests__/profil-ecran.test.tsx` (sans compte, connecté, suppression en deux temps). Les Réglages montrent les mêmes initiales sur leur carte du profil.

![La page Profil : connectée (la synchronisation a échoué, le serveur n'étant pas joignable), la suppression dépliée, la carte du profil dans les Réglages en Menthe, puis sans compte en Aurore sombre](captures/etape-r4-profil.png)

L'ancien écran provisoire `PlaceholderScreen` n'est plus utilisé et a été retiré.

![Profil : le compte et les réglages, puis la section À propos](captures/etape-13d-profil.png)

Les routes sont typées (`typedRoutes`) : un lien vers un écran qui n'existe pas est signalé par TypeScript. Les onglets utilisent les icônes système (SF Symbols sur iOS, Material Symbols sur Android). L'app vise iOS et Android, et tourne aussi dans le navigateur. Sur le web, les onglets natifs deviendraient une barre flottante en haut qui recouvre les titres : `(tabs)/_layout.web.tsx` les remplace, avec les onglets sans style d'Expo Router (`expo-router/ui` : `Tabs`, `TabSlot`, `TabList`, `TabTrigger`) et les mêmes icônes. Ce fichier ne sert que dans le navigateur : l'app du téléphone garde `(tabs)/_layout.tsx`.

**Cadre Océan de la version web** (`src/components/web-shell.web.tsx`, `src/components/web/ocean.css`, `src/components/web/ocean-icons.tsx`, `src/components/web-rail.tsx`). Le cadre reprend à l'identique la maquette web validée (« SimuFlow web, Océan ») : `ocean.css` est généré depuis la feuille de style de la maquette (chaque règle placée sous la classe `.sfw`, pour ne rien toucher d'autre ; les graisses de Plus Jakarta Sans passent par les noms de police chargés par `useFonts`), puis complété à la fin (emplacement des écrans, thème sombre). En sombre, rien n'est écrit en couleur fixe dans les écrans : les cartes claires passent par des classes qui ont leur variante `.sfw.dark` (`white-card`, `card.note`, `card.glass.warm` pour les points à corriger, `edge` pour le liseré des cartes, `av` pour les avatars de l'équipe, `cube` de la matrice process × acteur). Comme la maquette, le cadre est écrit en éléments du navigateur (`div`, `button`, `svg`), pas en composants React Native : un fichier `.web.tsx` n'est pas chargé sur le téléphone. `src/app/_layout.tsx` entoure le `Stack` de `WebShell` ; sur le téléphone, `web-shell.tsx` rend ses enfants tels quels. Dans le navigateur, à partir de `WIDE_SCREEN_MIN` (900 points) et sur les écrans de l'app (`railShownFor` : pas sur `/lien`, `/voir`, la connexion, l'accueil, le nouveau mot de passe), `useOceanFrame()` est vrai et `OceanFrame` dessine :

- le fond Océan : dégradés (`.sea`), trois bulles floues qui flottent (`.blob`), un grain (`.grain`) ;
- le menu en verre (`OceanRail`, 252 points) : le logo (ramène au tableau de bord), « Nouveau » (menu Importer un fichier, Scanner une photo, Partir de zéro = l'import sur la source Texte avec `?source=texte`, Nouveau projet), les 7 rubriques de `RAIL_SECTIONS` (Tableau de bord `/`, Process `/process`, Projets, Formulaires `/formulaires`, Importer, Scanner, Réglages) avec l'indicateur bleu qui glisse de `RAIL_STEP` points par rubrique, et en bas la carte du compte (initiales et nom du profil, « Compte activé », ouvre le Profil ; sans compte, « Sans compte » et « Activer mon compte ») ;
- la barre du haut : « Rechercher ou lancer une action » (Ctrl K), « Animations réduites » (`src/data/calm-setting.ts`, gardé dans le navigateur : la classe `calme` coupe bulles, reflets et transitions), la cloche (point orange s'il y a des alertes non lues) qui ouvre le tiroir « Alertes du partage » (les vraies alertes de `useShareAlerts`, marquées vues à l'ouverture), et « Déposer un fichier » (choisir un fichier, remis à l'import comme un dépôt).

La rubrique allumée vient de `railIndexFor(pathname)` (préfixes : `/process`, `/simulation`, `/suivi`… pour Process ; `/projet` pour Projets ; `/formulaire` pour Formulaires ; `/profil` pour Réglages). Dans le cadre, `useScreenBackground` rend transparent le fond des écrans de la pile (thème de navigation), pour que le fond Océan se voie. `/process` (`src/app/process/index.tsx`) réexporte l'écran de la liste ; dans le cadre, `process/index.web.tsx` affiche à la place `OceanProcessList` (`src/components/web/ocean-process-list.tsx`) : filtres en onglets avec leur nombre (Tous, À corriger, Partagés, Exemples ; `filterItems`), puis une grille de cartes comme la maquette (mini-schéma animé, nom, source · étapes · acteurs, Simuler, Partager, pastille « Aucune anomalie », « n points à corriger » ou « Partagé · à relire »). « Sélectionner » (étape w30) met une case sur mes process importés (ni exemples, ni process partagés avec moi) ; la barre `.sel-bar` en bas dit combien sont choisis, « Tout choisir », « Supprimer » (confirmation, qui compte ceux aussi sur le compte ; `removeImportedProcess` pour chacun) et « Annuler ». L'espace de travail d'un process importé a aussi « Supprimer » à côté d'Exporter. Même sélection dans Formulaires (`removeSavedForm`), et « Supprimer ce formulaire » dans « Plus » de la fiche : plus besoin de l'ancien écran du téléphone et de son « Retirer ». ; `/formulaires` (`formulaires.web.tsx`) affiche `OceanForms` (`src/components/web/ocean-forms.tsx`, refonte web, étape 5) : à gauche, la bibliothèque des formulaires gardés (le choisi en `.fsel`) ; à droite, son en-tête (pastilles questions / workflow / points à vérifier, « Modifier » → `/formulaire-modifier`, « Partager » → `/partager-lien`, « Plus » : menu dont chaque ligne ouvre `/formulaire`, où sont ces outils), l'aperçu de ses quatre premières questions à remplir (champs du navigateur, rien n'est gardé) et la frise de son workflow (`workflowRows` : situations avec responsable et délai, ou étapes avec acteur), avec « Voir le parcours complet » qui simule le workflow (`processForForm`). Le téléphone et le navigateur d'un téléphone renvoient au Profil, `formulaires.tsx`). Sous 900 points, pas de cadre : les onglets en bas, comme sur le téléphone. Les écrans eux-mêmes sont refaits un à un d'après la maquette dans les étapes suivantes. Textes : `t.webRail`, `t.webForms`. Test : `src/components/__tests__/web-rail.test.tsx`.

![Sélection de deux process à supprimer](captures/etape-w30-supprimer-plusieurs.png)


![Cadre Océan de la version web](captures/etape-w8-cadre-ocean.png)

![Un projet en mode sombre : cartes des colonnes et matrice lisibles](captures/etape-w33-mode-sombre.png)

![Liste des process de la version web](captures/etape-w16-process.png)

![Formulaires de la version web](captures/etape-w12-formulaires.png)

**Tableau de bord web** (`(tabs)/index.web.tsx`, `src/components/web/ocean-dashboard.tsx`, `src/data/pending-parts.ts`). Dans le cadre Océan, `/` affiche `OceanDashboard`, à l'identique de la maquette ; sur le navigateur d'un téléphone, la liste des process comme avant (la liste est aussi dans la rubrique Process, `/process`). De haut en bas : la date et « Bonjour » avec le prénom du profil, le nombre d'actions qui vous attendent (parties à valider + process à corriger) ; la carte sombre « À valider pour vous » (`usePendingParts` lit mes avis sur le serveur pour chaque process partagé dont je suis membre, `remainingSteps` garde les étapes de ma partie pas encore relues ; Valider ma partie et Demander une correction ouvrent `/ma-partie/[id]`, Relire le process ouvre le process ; sinon « Rien à valider pour l'instant ») ; quatre tuiles (process, projets, points à corriger en orange, formulaires gardés) ; « Reprendre le suivi » (la dernière demande suivie pas terminée, anneau J+n en jours ouvrés, rempli selon le SLA ou les étapes) ; à droite, le premier projet en couches 3D (un process par couche, quatre au plus, état lu avec `useDashboardData` et `projectDashboard` : Correction demandée, À relire, Pas encore partagé, Validé ; la souris incline la pile, sauf avec « Animations réduites ») ; puis « Vos process récents » (quatre cartes : source, Simuler, Partager, chiffres, diagnostic). Rien n'est écrit. Textes : `t.webDashboard`. Test : `src/components/__tests__/tableau-de-bord-web.test.tsx`.

![Tableau de bord de la version web](captures/etape-w9-tableau-de-bord.png)

**Espace de travail d'un process** (`process/[id].web.tsx`, `src/components/web/ocean-workspace.tsx`, `src/components/web/ocean-diagram.tsx`). L'écran du téléphone vit dans `src/components/process-detail-screen.tsx` ; `process/[id].tsx` le réexporte tel quel. Dans le cadre Océan, `[id].web.tsx` affiche `OceanWorkspace` (sinon l'écran du téléphone) : fil d'Ariane (Process / source), nom, pastilles (étapes, chemins avec `pathCount`, acteurs, points à corriger), Partager, Partager par lien, Exporter, puis six onglets avec l'indicateur qui glisse (132 points par onglet). `OceanDiagram` dessine `layoutProcess` (la mise en page du téléphone, avec l'espacement plus large `AIRY_SPACING` : 64 points entre colonnes, 136 entre rangées ; le téléphone garde `COMPACT_SPACING`) en couloirs, titres coupés à 48 caractères (titre complet au survol) : flèches en SVG, étapes en cartes `.nd`, mis à l'échelle de la largeur (`ResizeObserver`, ×1,15 au plus) et centré, avec défilement au-delà de 600 points de haut. Aperçu : le schéma (étapes signalées en orange ; puces « Tout le workflow » et une par cas quand le workflow commence par un choix, `firstRoute`, zoom), le diagnostic (`explainIssue`, « Corriger dans l'éditeur » pour un process importé), les acteurs, la validation, « Lancer la simulation ». Simuler : `createSimulation` ; l'étape en cours en bleu avec le jeton, les liens parcourus animés, la carte de l'étape (Étape suivante, ou un bouton par sortie d'une décision, Retour, Recommencer), le parcours ; raccourcis Espace, O / Y, N, R, Retour arrière. Tous les cas : `overviewOf` et `paintFamilies` (une couleur par cas, `FamilyColors`), un cas cliqué est suivi seul. Modifier ouvre l'éditeur ; Suivre liste les demandes suivies et en démarre une (`startNewTracking`) ; Équipe mène au partage, à la validation ou à « Ma partie ». Textes : `t.webProcess`.

![Aperçu aéré, un seul cas choisi](captures/etape-w32-schema-aere.png)

![Espace de travail d'un process, onglet Simuler](captures/etape-w10-process-simuler.png)

**Une seule carte de simulation, avec suivi auto et étape à corriger** (étape w22, web seulement). Dans le cadre Océan, `simulation/[id].web.tsx` redirige vers `/process/[id]?tab=simuler` : « Lancer la simulation » (tableau de bord, liste des process, fiche, suite d'un formulaire) ouvre toujours l'onglet Simuler de l'espace de travail ; hors du cadre (petit écran), l'écran du téléphone (`src/components/simulation-screen.tsx`, réexporté par `simulation/[id].tsx`) reste le même. `process/[id].web.tsx` lit `tab`. Dans `Simulate` (`ocean-workspace.tsx`) :

- **Suivi auto** : la pastille (activée par défaut) donne à `OceanDiagram` l'étape en cours comme `focus` ; le schéma y défile en douceur (`scrollTo`, en hauteur seulement s'il tient en largeur). Molette ou doigt sur le schéma (`onManualScroll`) arrêtent le suivi ; un clic sur la pastille le relance.
- **Un cas à la fois** (étape w27). `caseView` (`src/components/web/case-view.ts`, testé dans `cas-etudie.test.ts`) réduit le process au cas étudié : un aiguillage (`isRoute` : au moins deux sorties qui ne sont pas toutes Oui / Non, hors parallèle) n'ouvre que la sortie prise pendant la simulation, et rien n'est montré après lui tant qu'il n'est pas passé ; les décisions Oui / Non gardent leurs deux branches. Dans Simuler, la puce « Ce cas » (par défaut, `minScale` 0,75 pour rester lisible) dessine ce process réduit avec sa propre mise en page, « Tout le workflow » le schéma entier, et « Changer de cas » revient à l'aiguillage (`sim.back` jusqu'à lui). À un aiguillage de plus de deux sorties, les choix sont listés l'un sous l'autre sous « Choisissez le cas à étudier ».

  ![Le départ et le choix du cas](captures/etape-w27-ce-cas-choix.png)
  ![Seulement le cas choisi](captures/etape-w27-ce-cas.png)

- **Zoom** (étape w28). `OceanDiagram` reçoit `zoomable` (Simuler et Tous les cas) : barre `.zoom-bar` en bas à droite (−, pourcentage qui remet à 100 %, +, « Tout voir » qui fait tenir tout le schéma), Ctrl ou Cmd + molette, et glisser le fond pour se déplacer (pas sur une étape). Sans zoom choisi, l'échelle reste celle de la largeur, mais jamais sous `minScale` (0,6 pour tout le workflow, 0,75 pour un cas) : au-delà, le schéma défile, le texte reste lisible.

  ![Tout le workflow, à 60 %, avec la barre de zoom](captures/etape-w28-tout-le-workflow.png)

- **Étape choisie** (étape w23 : la carte agit sur l'étape elle-même) : un clic sur une étape du schéma ou du parcours la met en `focus` (bord orange, `paint.selected`) et ouvre `StepPanel`. Ses blocs viennent de `src/components/web/ocean-step-edit.tsx`, partagé avec l'éditeur : `StepFields` (nom, qui avec les acteurs du process, délai), `StepKindChoice` (« Une étape » ou « Décision Oui / Non » : `makeYesNo` fait de l'étape elle-même la question, sa suite devient « Oui », « Non » mène à une nouvelle étape « À faire si non » ; `makeSimpleStep` refait une étape simple avec sa première suite), `StepAfter` (« Mène à », ou une ligne par cas « Si … → étape » avec « Ajouter un cas » ; `retargetAndTidy` retire l'étape vide « À faire si non » ou « Autre cas » quand plus rien n'y mène), `StepActions` (« + Étape après » avec `addStepAfter`, « Supprimer l'étape » avec `removeStep`, qui relie l'étape d'avant à la suivante). Les modifications sont enregistrées tout de suite (`updateImportedProcess`) ; la version d'avant est gardée pour « Annuler ». Un champ texte s'enregistre à la sortie ou sur Entrée. « Simuler à partir d'ici » (`sim.start(id)`), « Reprendre ». La simulation reprend les mêmes choix sur le process corrigé (`sim.resume`). Un process partagé avec vous s'affiche en lecture seule. Tests : `edit.test.ts` (`makeYesNo`, `makeSimpleStep`, `retargetLink`, suppression de l'étape 3 de 1 → 2 → 3 → 4).

![Suivi auto : le schéma suit l'étape en cours](captures/etape-w22-suivi-auto.png)

![Étape choisie : le schéma s'y centre, le panneau la modifie](captures/etape-w22-etape-choisie.png)

![L'étape cliquée devient une décision Oui / Non, « Si non » mène à une autre étape](captures/etape-w23-etape-decision.png)

![« Supprimer l'étape » : l'étape d'avant est reliée à la suivante](captures/etape-w23-supprimer-etape.png)

**Éditeur de process, version web** (étape w24 ; `src/app/process/modifier/[id].web.tsx`, `src/components/web/ocean-process-editor.tsx`). L'écran du téléphone vit dans `src/components/process-editor-screen.tsx` ; `process/modifier/[id].tsx` le réexporte tel quel, et la version web le montre hors du cadre Océan ou pour un process qui n'est pas à vous. Dans le cadre, `OceanProcessEditor` reprend l'organisation de l'éditeur de formulaire (`.form-edit-grid`) : à gauche la liste des étapes (pastilles Départ, Décision, Fin, Parallèle ; « + Ajouter une étape » après l'étape ouverte), au milieu l'étape ouverte en trois onglets, « L'étape » (`StepFields`, `StepKindChoice`, `StepActions` de `ocean-step-edit.tsx`), « Après » (tuiles « Toujours la même suite » / « Selon une réponse… » avec `makeSimpleStep` / `makeYesNo`, `StepAfter`, phrase « En clair » de `afterSentence`) et « Délais » (délai de l'étape, SLA avec `setSla`), et à droite le schéma en direct (`OceanDiagram` à l'échelle 0,62, qui défile jusqu'à l'étape ouverte ; un clic sur une étape l'ouvre), la pastille du diagnostic et « Essayer la simulation » (enregistre puis ouvre `/process/[id]?tab=simuler`). Brouillon jusqu'à « Enregistrer » (`updateImportedProcess`, puis `learnFromCorrection` comme l'éditeur du téléphone) ; « Annuler » demande confirmation s'il y a des changements. Test : `editeur-process-web.test.ts` (`afterSentence`).

![Éditeur de process web : liste des étapes, onglet Après, schéma en direct](captures/etape-w24-editeur-process-apres.png)

![Une étape ajoutée apparaît tout de suite sur le schéma](captures/etape-w24-editeur-process-etape.png)

**Projets web** (`(tabs)/projets.web.tsx`, `projet/[id].web.tsx`, `src/components/web/ocean-projects.tsx`). L'écran de l'onglet vit dans `src/components/projects-tab-screen.tsx` et celui d'un projet dans `src/components/project-screen.tsx` ; `(tabs)/projets.tsx` et `projet/[id].tsx` les réexportent tels quels, et le téléphone n'en voit pas d'autre. Dans le cadre Océan, `OceanProjects` reprend la maquette : une grille de cartes (380 px au moins), chacune avec une à trois couches inclinées selon le nombre de process, le nombre de process, le rôle, et une barre « X sur N validés » lue par `useDashboardData` + `projectDashboard`. `OceanProject` (la page d'un projet) montre les avatars de l'équipe (`listTeam`, chef en premier), « Ajouter des process », « Modifier le projet » (chef) et « Partager le projet » (descend jusqu'à `TeamPanel`, en bas de page). Les process sont rangés en trois colonnes (`columnOf` : à revoir → Correction, validé → Validé, le reste → À relire) ; à droite, la matrice process × acteur (`projectActors`, six acteurs au plus ; `cubeOf` : OK, « ! » si un point est signalé, « À relire » si le membre n'a pas fini, vide si l'acteur n'a pas d'étape ou n'est pas encore invité) et la prochaine action. Sous 1 180 px, la matrice passe sous les colonnes (`.proj-grid`). Les deux pages web sont enveloppées dans un `<div className="scrollv">` : la page défile quand elle dépasse l'écran. Hors du cadre (navigateur d'un téléphone), ce sont les écrans du téléphone. Test : `src/components/__tests__/projets-web.test.tsx`.

![Un projet sur la version web : colonnes de validation et matrice process × acteur](captures/etape-w11-projet.png)

**Éditeur de formulaire web** (refonte web, étape 5, `src/components/form-editor-layout.tsx` et `.web.tsx`, `src/components/form-live-preview.tsx`). `formulaire-modifier.tsx` entoure l'éditeur (la question ouverte et la barre Précédente / Question suivante) de `FormEditorLayout`, avec le brouillon, la question ouverte et `setCurrentN`. Sur le téléphone, `FormEditorLayout` rend l'éditeur seul (rien ne change). Dans le navigateur, à partir de 1180 points (`THREE_PANES_MIN`), trois colonnes : la liste des questions toujours visible (260 points, une ligne par question avec son numéro, son type, « conditionnelle » ; un clic l'ouvre dans l'éditeur), l'éditeur au milieu, et `FormLivePreview` (400 points) à droite. L'aperçu dessine le brouillon avec `FormField`, comme au remplissage, et se met à jour à chaque modification ; ses réponses vivent dans l'aperçu seul (`visibleQuestions` affiche les questions qui en dépendent, « Effacer les réponses » repart de zéro, rien n'est enregistré). La question ouverte y est entourée et l'aperçu défile jusqu'à elle. Textes : `t.webFormEditor`. Test : `src/components/__tests__/apercu-formulaire-web.test.tsx`.

![Éditeur de formulaire de la version web](captures/etape-w5-editeur-formulaire-web.png)

**Éditeur de formulaire, cadre Océan** (`formulaire-modifier.web.tsx`, `src/components/web/ocean-form-editor.tsx`). L'écran du téléphone vit dans `src/components/form-editor-screen.tsx` ; `formulaire-modifier.tsx` le réexporte. Dans le cadre Océan, `OceanFormEditor` reprend la vue « formedit » de la maquette : à gauche toutes les questions (pastille « Si » pour une question conditionnelle, « Workflow » pour celle qui choisit le chemin), au milieu Annuler / « Question n sur N » / Enregistrer, la barre de progression et trois onglets. « La question » : le texte (l'aperçu suit chaque lettre), six genres de réponse en tuiles (`MAIN_KINDS`) et les autres en pastilles, les choix (ajouter, renommer, retirer), « Réponse obligatoire », l'aide, Monter / Descendre, « Toutes les options » (enregistre le brouillon puis ouvre l'écran complet, `?tous=1`, pour les compléments et les champs « au moins un ») et la suppression. « Quand l'afficher » : Toujours, ou « Seulement si… » avec une phrase à trous (question précédente, puis un de ses choix) et sa traduction « En clair » ; une seule règle par question ici. « Workflow » : `workflowChooser` cherche, comme au remplissage (`findLabelLink`), la question dont les choix désignent les situations (ou les pages d'un schéma qui en a plusieurs) et montre pour chaque choix le chemin pris et son responsable ; pour une autre question, que la réponse est jointe au cas, avec un lien vers la question qui choisit. À droite, « Voir la question » (la précédente, la question ouverte comme le demandeur la verra, la suivante) et « Essayer » (`FormLivePreview` en mode `bare`). Les modifications passent par les mêmes fonctions que sur le téléphone (`updateQuestion`, `changeType`, `addCondition`…). Textes : `t.webFormTabs`. Test : `src/components/__tests__/editeur-formulaire-web.test.tsx`.

![Éditeur de formulaire à onglets](captures/etape-w18-editeur-formulaire.png)

**Parcours complet, version web** (`src/app/parcours.web.tsx`, `src/components/web/ocean-parcours.tsx`, `src/components/web/parcours-model.ts`, `src/components/web/parcours-map.ts`). Vue « parcours » de la maquette, ouverte par « Voir le parcours complet » (fiche d'un formulaire, onglet Workflow de l'éditeur). Sur le téléphone, `parcours.tsx` renvoie au formulaire affiché. Ce n'est pas une simulation (on ne choisit rien) : c'est la version simple, à montrer une fois le workflow corrigé et enregistré. `buildParcours` part du formulaire affiché et de son workflow : des réponses d'exemple (pour une question à choix, celui qui affiche le plus de questions conditionnelles ; pour la question qui choisit le chemin, le choix demandé par les puces du haut ; avec `caseLabel`, une question qui propose le cas suivi y répond), les questions visibles (`visibleQuestions`, celles affichées grâce à une condition sont marquées) et le process suivi (situation, ou page d'un schéma à plusieurs pages). `buildParcoursMap(process, réponses)` en fait une **carte** : on part du départ et on descend ; à une étape à plusieurs sorties, les branches sont posées côte à côte jusqu'à leur **point de rencontre** (`meetingPoint` : l'étape atteinte par toutes les branches, la plus proche en nombre de flèches, sans repasser par une étape déjà dessinée), puis la carte reprend sous elles. Trois sortes d'embranchements, jamais confondues : `decision` (étape décision dessinée en losange, ou sans forme connue ; Oui avant Non), `route` (une étape à plusieurs sorties qui n'est pas un losange, par exemple vers le groupe choisi selon la réponse au formulaire ; une sortie dont le libellé est une réponse de l'exemple est mise en avant) et `parallel` (seulement une étape « en parallèle » du process : rien n'est deviné ; la jonction n'est pas dessinée, la carte écrit « attend la fin de toutes les branches »). Chaque étape n'est dessinée qu'une fois : une flèche vers une étape déjà dessinée devient un renvoi, « revient à » si c'est une boucle, « continue à » sinon. Chaque étape a un **niveau** ; les étapes de branches voisines ont le même. Phases : Remplissage, Envoi, puis un pas par niveau (`stepsAtLevel` liste les étapes du pas, avec leur branche), puis la fin (délai du chemin le plus court, `shortestPath`, comparé au SLA de la situation s'il est connu). Lecture automatique (2,4 s par pas, `STEP_MS`), Pause, Précédent, Suivant, ou un clic sur une étape de la carte ; une carte plus large que l'écran défile seule jusqu'à l'étape en cours. Rien n'est enregistré. Styles : `.pm-*` dans `ocean.css`. Textes : `t.webParcours`. Tests : `src/components/__tests__/parcours-web.test.tsx` et `parcours-carte.test.ts` (process simple, décision qui se rejoint, boucle, aiguillage jamais lu comme parallèle, étape rectangulaire lue comme décision, parallèle et sa jonction, branche qui saute directement à la suite).

**En ligne** (étape w29). En haut, les puces de la question qui choisit le workflow (`parcours.choices`), puis celles du premier aiguillage du workflow (`firstRoute` dans `parcours-line.ts` : la première étape à plusieurs sorties, si ce n'est pas une question Oui / Non ; par exemple « Quelle situation ? » d'un workflow par rubrique) et « Tous les cas ». `onlyCase` garde seulement la sortie choisie de cet aiguillage, et c'est ce process réduit que `buildParcoursMap` lit. `LineNodes` dessine la carte de gauche à droite : cercle « Formulaire envoyé », une case par étape (`shortTitle` : « Task 1 : … » devient « Task 1 », une parenthèse finale est retirée, le titre complet en infobulle), un losange par embranchement (orange décision, violet aiguillage, vert « + » parallèle) avec son texte au-dessus, puis les branches l'une sous l'autre (Oui d'abord) entre deux traits verticaux quand elles se rejoignent, un disque noir pour une fin. Le trait qui mène à une étape se remplit en bleu quand la lecture l'atteint. Zoom : −, %, +, « Tout voir » (largeur de la ligne), Ctrl + molette (propriété CSS `zoom`), et glisser pour se déplacer. Dessous, côte à côte, le pas en cours et le formulaire. Styles `.pl-*`. Tests : `parcours-ligne.test.ts`.

![Parcours complet en ligne : choix du cas, Oui sur la ligne, Non dessous](captures/etape-w29-parcours-en-ligne.png)

**Changer une réponse dans le formulaire** (étape w34). Dans le formulaire du parcours, une question à choix unique a un menu (`ParcoursField.options`, `select.psel`). `buildParcours` reçoit les réponses changées à la main (`picked`, numéro de question → choix), qui passent avant l'exemple. Dans `OceanParcours`, `pickAnswer` : pour la question qui choisit le workflow, une réponse présente dans `parcours.choices` change `choice` (comme la puce du haut) ; pour une autre question, `caseOfAnswer` cherche le cas du premier aiguillage qui porte le même nom (aux accents et majuscules près) et change `caseIndex`. La lecture repart alors de l'envoi (phase 1), sans rejouer la saisie, et la réponse est marquée « Le parcours suit ce choix ». Sans cas du même nom, la réponse est gardée (les questions conditionnelles suivent), le parcours ne bouge pas et la ligne passe en orange, « Pas relié au workflow » (`.pfr.warn`) ; si aucune question du formulaire ne peut choisir un cas, un bandeau le dit au-dessus (`.pwarn`). Les liaisons se font seulement par le nom : relier à la main un choix et un cas aux noms différents n'existe pas encore. Une puce du haut efface les réponses changées qui choisissent un cas. Tests : `parcours-web.test.tsx` (menu, réponse gardée sans cas, `caseOfAnswer`).

![Parcours complet : la réponse changée dans le formulaire, suivie par le parcours](captures/etape-w34-parcours-changer-reponse.png)

![Parcours complet : une réponse sans cas du même nom, « Pas relié au workflow »](captures/etape-w34-parcours-pas-relie.png)

En mode sombre, les lignes du formulaire prennent un fond sombre (`.sfw.dark .pfr`), comme les autres cartes, pour que les réponses claires restent lisibles :

![Parcours complet en mode sombre : le formulaire lisible](captures/etape-w34-parcours-sombre.png)

Avant l'étape w29, la carte se lisait de haut en bas :

![Parcours complet : le formulaire et la carte du workflow](captures/etape-w25-parcours-carte.png)

![Parcours complet : décisions côte à côte, parallèle et boucles](captures/etape-w25-parcours-branches.png)

**Lien de consultation, version web** (`src/app/voir/[token].web.tsx`, `src/components/web/ocean-view-link.tsx`). L'écran du téléphone vit dans `src/components/view-link-screen.tsx` (qui exporte aussi `nextProcess`) ; `voir/[token].tsx` le réexporte. Sur grand écran (`useWideSignIn`, 900 px), la route ouvre le lien (`openViewLink`) et affiche `OceanViewLink`, la vue « voir » de la maquette, avec son propre fond Océan (pas de menu : la personne n'utilise pas l'app) : un bandeau « Consultation sans compte » (qui a partagé, lecture seule, jusqu'à quand) et « Ouvrir SimuFlow », le titre, le mot de l'expéditeur, puis le formulaire et le workflow côte à côte. Le formulaire se remplit avec `FormField`, comme dans l'app ; « Envoyer la demande » le vérifie (`checkAnswers`) et montre le récapitulatif, puis « Voir le workflow qui suit » simule le chemin choisi (`nextProcess`). La carte du workflow (`workflowRows`) liste les situations (responsable, délai ; « Simuler » pour un workflow seul) ou les étapes (acteur, délai, branches des décisions). La simulation reprend `Simulator`, avec le guide de lecture à gauche. Lien introuvable ou expiré, ou écran étroit : l'écran du téléphone. Rien n'est envoyé ni enregistré. Textes : `t.webView`. Test : `src/components/__tests__/lien-web.test.tsx`.

![Lien de consultation, version web](captures/etape-w20-lien-consultation.png)

**Ctrl K, dépôt de fichier, alertes** (refonte web, étape 6, `src/components/command-palette.tsx`, `src/data/dropped-files.ts`, `web-shell.web.tsx`). Sur les écrans de l'app (pas sur les liens de consultation ni la connexion), `WebShell` écoute Ctrl K (⌘ K sur Mac) : dans le cadre Océan, il ouvre `OceanPalette` (en verre, comme la maquette) ; sur un écran étroit, `CommandPalette` (une `Modal`). Les deux lisent `usePaletteEntries` : les actions (tableau de bord, importer, nouveau projet, scanner, projets, formulaires, alertes, réglages, profil), les process (les miens, les exemples et ceux partagés avec moi, avec le nom de qui les a partagés) et les projets ; `paletteResults` garde les entrées qui contiennent tous les mots tapés, sans majuscules ni accents (`normalize`), six au plus par groupe. Flèches pour choisir, Entrée pour ouvrir, Échap pour fermer. Glisser un fichier sur la fenêtre affiche un voile (`.drop` dans le cadre, `NarrowDropOverlay` sinon) ; au dépôt, les fichiers (deux au plus) passent par `dropFiles` sous la forme du sélecteur de fichiers (`assetFromFile`), et l'écran d'import s'ouvre s'il ne l'est pas. `import.tsx` les reçoit avec `useDroppedFiles` et choisit la source d'après l'extension (`kindOfDroppedFile` ; deux fichiers = un formulaire et son workflow), puis les lit comme un fichier choisi (`openAssets`, partagé avec `pick`). Sur le téléphone, rien ne dépose de fichier : la liste reste vide et l'import ne change pas. Textes : `t.webRail`, `t.webPalette`, `t.webDrop`. Test : `src/components/__tests__/palette-web.test.tsx`.

![Palette de commandes de la version web](captures/etape-w6-palette-web.png)

![Dépôt d'un fichier sur la fenêtre](captures/etape-w6-depot-fichier-web.png)

**Connexion web** (`connexion.web.tsx`, `src/components/web/ocean-sign-in.tsx`, refonte web 2, étape 8). L'écran du téléphone vit dans `src/components/sign-in-screen.tsx` ; `connexion.tsx` le réexporte, et le téléphone n'en voit pas d'autre. Dans le navigateur, à partir de `WIDE_SCREEN_MIN` (`useWideSignIn`), `OceanSignIn` reprend la page de la maquette, sous `.sfw` (fond Océan, bulles, grain) : à gauche, le logo, le chemin en S en 3D légère (ombre floue, bord blanc, tracé en dégradé qui se dessine, jeton `.stoken` qui le parcourt avec `offset-path`, orbite pointillée, étiquettes « Incident signalé », « Qualifier · Support N1 », « Résolu ? », « Valider · 2 JO », « Clôturé » ; la souris incline la pile, sauf en animations réduites) et la phrase `t.webSignIn` ; à droite, une carte de verre avec les onglets « Se connecter » / « Créer un compte » (indicateur `.authi`), le vrai formulaire (`checkCredentials`, `signIn`, `signUp`, « Vérifiez vos e-mails » si la confirmation est demandée), « Mot de passe oublié » (`ResetPasswordForm`) et « Continuer sans compte ». Sur un écran étroit, l'écran du téléphone (`SignInHero` y reste pour la version étroite). Test : `src/components/__tests__/connexion-web.test.tsx`.

![Connexion de la version web](captures/etape-w15-connexion.png)

Les icônes passent toutes par `src/components/symbol.tsx` : `expo-symbols` n'affiche rien dans le navigateur sans clé `web`, le composant y reprend le nom Material Symbols d'Android.

</details>

### Liste des process

L'accueil (refonte R6) est `src/components/process-list-screen.tsx`, réexporté par la route `src/app/(tabs)/index.tsx`. De haut en bas :

- **En-tête** (`src/components/home-header.tsx`, `HomeHeader`) : l'avatar rond couleur de la palette (initiales, ou une silhouette sans compte) et « Bonjour » avec le nom (ou « Sans compte ») ouvrent `/profil` ; un bouton rond « ? » ouvre « Comment ça marche » (trois étapes) dans la feuille d'aide `HelpSheet` ; la cloche ouvre `/alertes`, avec en pastille rouge le nombre d'alertes du partage pas encore vues (`useShareAlerts().unread`, « 9+ » au-delà). Elle remplace l'ancien bandeau « N nouvelles alertes ».
- **Titre** « Vos process », puis la **recherche** (sans accents, police Plus Jakarta Sans, `fontFaceFor(400)`).
- **Filtres** (`src/components/filter-chips.tsx`, `FilterChips`) : pastilles qui défilent de côté, avec leur nombre : **Tous**, **À corriger** (vos process et ceux partagés avec vous qui ont au moins une erreur ou un avertissement), **Partagés** (partagés avec vous), **Exemples**. Une pastille à 0 est cachée, sauf Tous et celle choisie. La choisie est foncée (`accessibilityState.selected`). La recherche s'applique dans chaque filtre.
- **Carte « Reprendre »** (`src/components/resume-card.tsx`) : la dernière demande suivie en vrai qui n'est pas terminée (`useTrackings()`, dont le process est encore là), avec son nom, son libellé et « Étape N · titre de l'étape en cours ». Fond `primary`, chemin en S en filigrane, bouton lecture ; elle ouvre `/suivi/[id]`. Affichée seulement dans Tous, sans recherche.
- **Cartes** : une par process. Chaque carte (`process-card.tsx`, refonte) se tasse sous le doigt (`PressableScale`) : une tuile à gauche (teintée orange ou rouge s'il y a quelque chose à corriger, sinon couleur de la palette ; deux silhouettes pour un process partagé), le nom, la source (draw.io, BPMN, Scan…) ou « Partagé par … », le nombre d'étapes, de décisions et d'acteurs, et la pastille de diagnostic (erreurs d'abord, puis avertissements, sinon « Aucune anomalie »). Ces chiffres viennent de `summarize` (`src/domain/summary.ts`), qui appelle le diagnostic. Toute la carte ouvre le détail.
- **Bouton flottant « Nouveau »** (pilule foncée, couleur du texte) : ouvre l'import.

![Accueil (refonte R6) : en clair et en sombre, avec la carte « Reprendre » et les filtres](captures/etape-r6-accueil.png)

Test de composant : `src/components/__tests__/accueil-ecran.test.tsx` (bonjour, filtres et leur nombre, filtre « À corriger », « Reprendre » ouvre le suivi, cloche et « Nouveau »).

**Données.** `useProcessList()` (`src/data/process-list.ts`) affiche les process importés (et ceux du compte, voir « Synchronisation avec le serveur »), puis les quatre process d'exemple de `demo-processes.ts`. Deux exemples contiennent des anomalies exprès.

![Liste : sans process à vous (invitation et exemples), avec vos process et les exemples repliés, puis le réglage du Profil](captures/etape-13b-exemples.png)

<details>
<summary>Détail</summary>

**Exemples à part** (`src/data/examples.ts`, testé ; `examples-setting.ts`). `splitExamples` sépare vos process des exemples (reconnus à leur identifiant). Dans le filtre Tous, l'écran affiche d'abord vos process, puis « Partagés avec moi · N », puis un titre « Exemples · 4 » et les exemples dessous ; le filtre Exemples les montre seuls. Sans aucun process à vous, une invitation en pointillés dit où ils apparaîtront. Le réglage « Afficher les exemples » des Réglages (gardé sur le téléphone, clé `simuflow.exemples`, activé par défaut) les retire de la liste ; leur lien direct (`/process/demande-acces`) marche toujours. Le test de bout en bout (Maestro) touche « Demande d’accès » : il faut que les exemples soient affichés.

**Les 5 états** (maquette, écran 10), calculés à partir de l'état réel de l'app par `listState` (`src/data/list-state.ts`, testé) :

| État | Quand | Affichage |
| --- | --- | --- |
| Chargement | Connecté, première synchronisation en cours, aucun process du compte encore sur le téléphone | Squelette de la forme des nouvelles cartes (tuile, nom, chiffres), sans spinner, traversé par un reflet en boucle (`list-skeleton.tsx`) |
| Erreur | Cette première synchronisation a échoué côté serveur | Grande tuile rouge avec un triangle, message et bouton « Réessayer », qui relance la synchronisation |
| Hors connexion | Le téléphone n'a pas Internet (`expo-network`, `src/data/network.ts`) | Bandeau foncé « Hors ligne · vos process restent disponibles » au-dessus de la dernière version enregistrée |
| Vide | Aucun process : rien d'importé, et les exemples masqués dans les Réglages | Dessin (`empty-illustration.tsx` : le chemin en S se trace sur un disque teinté), message, bouton « Ajouter un process » et lien « Voir les exemples », qui réactive le réglage (`setExamplesShown(true)`) |
| Contenu | Sinon | Les cartes ; si la recherche ne trouve rien, une phrase le dit |

**Refonte R7.** `StateMessage` (`state-message.tsx`, aussi utilisé par les autres écrans pour « introuvable » ou « erreur ») a une tuile de 84 points aux coins de 28, un titre plus gras, un lien facultatif sous le bouton (`secondary`) et peut prendre un dessin à la place de l'icône (`illustration`). Il arrive en glissant vers le haut (`FadeInDown`). Avec « Réduire les animations », rien ne bouge : pas de reflet sur le squelette, dessin affiché d'un coup, message sans glissement. Le test de l'accueil couvre les quatre états.

![États de la liste (refonte R7) : chargement, vide, erreur, hors connexion](captures/etape-r7-etats.png)

Sans réseau, la liste reste utilisable : les process sont lus sur le téléphone, et les changements partent quand le réseau revient.

En mode développement, la page Profil propose « Démo · état de la liste des process » pour forcer chacun de ces états (`useSimulatedProcessList`, `src/data/process-store.ts`) ; « Contenu » revient à la liste réelle. Ce choix n'existe pas dans l'app publiée (`__DEV__`).

![États réels : chargement du compte, erreur du serveur, contenu, hors connexion](captures/etape-8-etats.png)

**Animations** (Reanimated). Deux animations, toutes deux coupées quand « Réduire les animations » est activé dans les réglages du téléphone (`useReducedMotion`) :

- le squelette de chargement « respire » : son opacité va et vient entre 1 et 0,5 en boucle (`withRepeat` + `withTiming`, 0,8 s) ;
- à l'arrivée de la liste, les cartes apparaissent l'une après l'autre en glissant vers le haut (`FadeInDown`, 0,3 s, 60 ms d'écart entre deux cartes).

**Recherche.** Elle ignore les accents et les majuscules (`normalizeForSearch`, `src/utils/format.ts`) : « materiel » trouve « Commande de matériel ».

![Écran Liste : chargement, contenu, vide, erreur, hors connexion, et l'onglet Profil avec le choix de l'état de démo](captures/etape-4a-liste.png)

**Accessibilité.** Chaque carte est un bouton dont VoiceOver et TalkBack lisent tout le contenu en une phrase. Le champ de recherche et le bouton « + » ont un libellé. Le squelette est annoncé « Chargement des process », le bandeau hors connexion comme une alerte. Les zones à toucher font au moins 44 points.

</details>

### Importer (`src/app/import.tsx`)

L'écran vit dans `src/components/import-screen.tsx` ; `import.tsx` le réexporte. Dans le cadre Océan, `import.web.tsx` montre d'abord la page « Ajouter un process » de la maquette (`OceanImport`) : une grande zone de dépôt avec trois fichiers en 3D (un clic ouvre le choix d'un fichier, remis à l'écran d'import par `dropFiles`), puis quatre tuiles (Scanner une photo, Formulaire et son workflow, Coller un texte → `?source=texte`, Toutes les sources → `?source=choix`). Avec un paramètre `source`, ou un fichier déposé sur la fenêtre (le cadre ouvre `/import?source=fichier`), c'est l'écran d'import ci-dessous. Test : `src/components/__tests__/importer-web.test.tsx`.

![Importer sur la version web](captures/etape-w13-importer.png)

`src/app/import.tsx` reprend l'écran 5 de la maquette, en fenêtre modale ouverte par le bouton « + » de la liste.

1. **Source** : « Fichier draw.io », « Fichier BPMN », « Fichier Visio », « Formulaire et son workflow » (voir « Du formulaire au process »), « Tableau Excel ou CSV » et « Fichier JSON » ouvrent le sélecteur de fichiers du téléphone (`expo-document-picker`, qui accède à Fichiers, iCloud Drive, Drive, pièces jointes enregistrées). « Scanner un tableau » ouvre l'onglet Scanner. « Texte » ouvre sous la carte `TextSource` (`src/components/text-source.tsx`) : une phrase sur le format, une zone de texte sur plusieurs lignes, « Lire le texte » (grisé si la zone est vide), « Voir un exemple » (remplit la zone avec l'exemple fictif `TEXT_EXAMPLE`) et « Choisir un fichier .txt » (lu puis affiché dans la zone). La lecture (`parseProcessText`) passe par les règles de lecture apprises puis par l'aperçu, le nom et Importer, comme un fichier ; le pied d'écran indique « Source : texte collé ». Le sélecteur copie le fichier dans le cache de l'app ; `readPickedFile` (`src/utils/read-file.ts`) en lit le texte avec `File` d'`expo-file-system`. Un fichier de plus de 5 Mo est refusé. Pour un tableau, `readPickedBytes` en lit les octets (`File.bytes()` sur le téléphone, `arrayBuffer()` du fichier dans le navigateur), jusqu'à 20 Mo (un classeur peut contenir des images, qui ne sont pas lues) ; le sélecteur propose les types .xlsx, .xlsm, .xls et .csv. L'écran affiche alors « Ce que l'app a lu » (`src/components/workbook-preview.tsx`) : le genre de classeur, puis chaque onglet avec ce qui y a été reconnu (pastille), son nombre d'étapes, de situations ou de lignes, de colonnes et de cellules fusionnées. Les onglets « process » deviennent des process (`workbookToProcesses`) qui passent par les règles de lecture apprises, puis par la même suite que les pages d'un draw.io : choix de l'onglet (« Onglet à importer ») s'il y en a plusieurs, aperçu, nom, Importer. Sous un onglet « Non reconnu » ou « Liste », le lien « Choisir les colonnes » ouvre `ColumnPicker` (`src/components/column-picker.tsx`) sous l'aperçu du classeur : ligne des titres (Précédente / Suivante, avec le nombre de lignes dessous), puis pour chaque colonne remplie (30 au plus) son titre, un exemple de valeur et des pastilles Ignorer / Étape / Acteur / Délai / Suite / N° (un rôle ne va qu'à une colonne ; au départ, ce que l'app reconnaît déjà). « Lire ce tableau » reste grisé sans colonne Étape. L'écran lit alors l'onglet (`sheetToProcessWithColumns`), retient les titres (`learnColumnRules`, `addReadingRules`), passe le process par les règles de lecture et affiche l'aperçu ; l'onglet devient « Process ». Les situations des onglets « SLA / OLA » (`workbookToSituations`) deviennent aussi des process (`situationsToProcesses`, un par rubrique), ajoutés après ceux des onglets « process » (`Picked.situationsFrom` dit où ils commencent) ; `SituationList` (`src/components/situation-list.tsx`) en donne le rapport de lecture sous la liste à cocher : en-tête « Situations lues », un résumé (nombre de situations, à corriger, à vérifier, lignes pas encore décrites ignorées), puis une carte par famille, une ligne radio par situation (libellé, `situationMeta` : « SLA 6 JO · Groupe A (3 JO) → Groupe B (3 JO) », variante, pastille d'après `situationLevel` : À corriger, À vérifier, Lue, avec une info, Lue sans ambiguïté) ; sous la situation choisie, ses avertissements (onglet, cellule ou ligne, message, question à poser, liseré de la couleur du niveau). Test de composant `situation-list.test.tsx` : résumé, pastilles, avertissements de la situation choisie seulement, choix d'une autre situation, `situationMeta`. L'aperçu, le nom et Importer sont ceux de toute importation. L'encadré d'information dit ce qui s'importe : pour un workflow, que chaque situation devient un process à choisir plus bas, ou, sans situation décrite, qu'il n'y a rien à importer ; sans onglet « process » ni situation, Importer reste grisé et l'encadré dit qu'un template de formulaire sans onglet « Questions » n'a pas pu être lu, ou qu'aucun onglet ne ressemble à un tableau de process. La fiche du process indique « Importé depuis un tableau Excel ou CSV ».
2. **Lecture** : `importProcessFile` (voir « Fichiers draw.io, BPMN, Visio et JSON »). Si le fichier est illisible, son message d'erreur s'affiche en rouge sous les sources, et rien n'est ajouté.
3. **À importer** : si le fichier donne plusieurs process (pages d'un draw.io, onglets, rubriques d'un classeur à situations), ils sont tous listés et cochés. La case (`toggleImported`, `skippedPages`, remis à zéro pour chaque fichier lu) décoche un process ; le nom ouvre son aperçu (`choosePage`). « Importer N workflows » ajoute chaque process coché ; le nom saisi et l'anonymisation de l'aperçu valent pour celui affiché, les autres sont anonymisés à part si la case est cochée. On arrive sur le process affiché (sinon le premier coché). Les situations lues restent listées dessous comme rapport de lecture : en toucher une ouvre l'aperçu de sa rubrique. Avec plus d'un process coché, « Ranger dans un projet » (étape w31) propose « Les garder seuls » (par défaut), « Dans un nouveau projet » (nom proposé par `defaultProjectName` : le nom du formulaire du classeur, sinon le fichier sans extension) ou un projet existant (`useProjects`). À l'import, `createProject` puis `setProcessProject` pour chaque process coché, et l'app ouvre `/projet/[id]`.

   ![Ranger les workflows dans un nouveau projet](captures/etape-w31-ranger-en-projet.png)
   ![Le projet créé, avec ses workflows](captures/etape-w31-projet-cree.png)


   ![Plusieurs workflows à cocher avant l'import](captures/etape-w26-import-cocher.png)

4. **Aperçu** : nombre d'étapes, de décisions et d'acteurs, pastille de diagnostic, et remarques de la lecture (par exemple une flèche rattachée).
5. **Nom du process** : rempli à partir du fichier, modifiable. Vide, il passe en rouge avec « Le nom est obligatoire. ».
6. **Importer** (grisé tant qu'aucun fichier n'est lu) : `addImportedProcess` (`src/data/process-store.ts`) ajoute le process en tête de liste, puis l'écran Détail du process s'ouvre à la place de la modale.
7. **Importer et corriger** (une fois un fichier lu) : même import, puis l'éditeur s'ouvre par-dessus la fiche du process ; « Enregistrer » ou « Annuler » ramène à la fiche.

![Écran Importer : fichier draw.io de deux pages lu avec une remarque, fichier JSON en erreur, process importé ouvert, puis en tête de la liste](captures/etape-5b-import.png)

**Refonte R12.** Les huit sources sont des tuiles sur deux colonnes (`SourceTile` : icône dans une pastille, nom, courte description ; la source choisie est entourée et son icône remplie). Sous les tuiles, un encadré explique la source choisie (`t.importer.explain`), ou invite à en choisir une ; pour « Texte », l'aide du champ suffit. Le nom du process vient après les sources et l'aperçu, plus avant. La case « Anonymiser les noms » a son bouton « ? » (`AnonymizeOption`).

![Nouveau process (refonte R12) : les tuiles des sources, puis « Texte » choisi](captures/etape-r12-import.png)

![Source « Texte » : l'exemple dans la zone, l'aperçu après « Lire le texte », puis le process importé](captures/etape-36-import-texte.png)

<details>
<summary>Détail</summary>

`docs/exemples/` contient des fichiers fictifs pour essayer : `demandes-rh.drawio` (deux pages, Congés et Note de frais, acteurs en couloirs), `achats-fournitures.drawio` (acteurs donnés par une légende de couleurs), `validation-facture.drawio` (que des rectangles, acteurs écrits dans le texte), `accueil-arrivant.json`, des tableaux à ouvrir avec « Tableau Excel ou CSV » (`workflow-sla-ola.xlsx` : deux onglets de situations à SLA et OLA, famille fusionnée, colonnes décalées, un onglet de liste ; `template-formulaire.xlsx` : un template de formulaire disposé comme un vrai, sept onglets, onze questions de types variés avec choix, champs, documents et conditions dans l'intitulé ou dans leur ligne, un « Nom / Prénom », un rappel de longueurs, une pièce jointe à trois documents et des documents par choix coché, deux tasks ; `formulaire-et-workflow.xlsx` : ce template et les onglets de situations de `workflow-sla-ola.xlsx` dans un seul classeur, le choix « Situation » (Cas 1 à 6) menant au process de chaque situation ; `demande-materiel.xlsx` et `demande-materiel.csv` : un tableau de process classique ; `tableau-a-completer.xlsx` : un tableau aux titres inconnus, Intitulé, Pilote, Durée prévue, pour essayer « Choisir les colonnes »), et `tableaux-a-scanner.html` : six tableaux à afficher ou imprimer pour tester le Scanner (en-têtes variés, colonne « Suite » pour les décisions et les boucles, délais écrits de plusieurs façons), chacun avec ce que l'app doit en tirer. Pour les mettre sur l'iPhone : AirDrop, ou les enregistrer dans Fichiers.

![La source « Tableau Excel ou CSV » sur l'écran Importer](captures/etape-19a-tableau-source.png)

![Un classeur de workflow lu : deux onglets SLA / OLA et un onglet de liste](captures/etape-19a-tableau-workflow.png)

![Un template de formulaire reconnu à ses sept onglets](captures/etape-19a-tableau-formulaire.png)

![Un tableau de process en Excel : onglet reconnu, aperçu, Importer actif](captures/etape-19b-tableau-apercu.png)

![Le process importé depuis le tableau Excel](captures/etape-19b-tableau-importe.png)

![Un onglet non reconnu, avec le lien « Choisir les colonnes »](captures/etape-19c-colonnes-non-reconnu.png)

![ColumnPicker : ligne des titres et rôle de chaque colonne](captures/etape-19c-colonnes-choix.png)

![Le même fichier réimporté : reconnu « Process » grâce aux titres appris](captures/etape-19c-colonnes-reconnu.png)

![Profil : les règles de colonnes](captures/etape-19c-colonnes-regles.png)

![Un workflow avec SLA et OLA lu : l'encadré annonce un process par situation](captures/etape-21-situations-lu.png)

![SituationList : situations par famille, SLA, groupes et OLA, variante, pastille](captures/etape-21-situations-liste.png)

![Une situation choisie et ses avertissements, avec cellule et question à poser](captures/etape-21-situations-avertissements.png)

![Le process d'une situation (escalade) dans la simulation « Tous »](captures/etape-21-situations-simulation.png)

**Accessibilité.** Chaque source est un bouton qui lit son titre et sa description, et annonce s'il est choisi. Les pages forment un groupe de boutons radio. Le champ du nom annonce l'erreur, et le message d'erreur du fichier est lu dès qu'il apparaît. Le bouton Importer est annoncé comme désactivé tant qu'il n'y a pas de fichier.

</details>

### Formulaire (`src/app/formulaire.tsx`, `src/app/formulaire-modifier.tsx`)

**Formulaire** (`src/app/formulaire.tsx`, `src/components/form-field.tsx`). Quand le classeur est un template de formulaire, l'écran Importer le lit (`readFormTemplate`) et `WorkbookPreview` affiche en haut une carte « Voir le formulaire » (nom, nombre de questions) ; l'encadré d'information invite à la toucher. Le formulaire est déposé dans `src/data/form-store.ts` (`showForm`, en mémoire) et la modale `/formulaire` s'ouvre. En haut (étape 62, piste A « le formulaire d'abord »), une carte : nom, description, pastilles (nombre de questions, type de ticket, workflow lié en vert ou « Sans workflow », « N points à vérifier » en orange, « Anonymisé », « Simulation », dont le lecteur d'écran dit « Rien n'est envoyé »), puis trois boutons `ToolButton` : « Modifier » (l'éditeur), « Partager » (`/partager-lien`, lien de consultation) et « Plus ». « Plus », comme la pastille du workflow, ouvre la feuille du bas `FormMoreSheet` (`src/components/form-more-sheet.tsx`, une ligne `MoreRow` par sujet) : « Workflow lié » (fichier et nombre de situations, ou nom du process ; « Lier » / « Changer », « Retirer le lien »), « Points à vérifier » et « Après l'envoi » (étape 63 : lignes qui se déplient, une seule à la fois ; la pastille orange ouvre la feuille avec les points dépliés), « Anonymiser le formulaire », « Fiche Catalog Builder », puis « Garder ce formulaire (et son workflow) » : `saveForm` range le formulaire, et `keepFormWorkflow` (`form-chain.ts`) ajoute aux process chaque page ou chaque situation du workflow lié, avec les identifiants de `processForForm` (un process déjà créé par une simulation n'est pas ajouté deux fois ; test dans `form-bundle.test.ts`). Une action qui ouvre un sélecteur ou un partage ferme d'abord la feuille (sur iOS, après 400 ms, sinon le sélecteur ne s'affiche pas) ; son erreur s'affiche sous la carte du haut. Vient ensuite la carte des questions : « * Réponse obligatoire », et une question par bloc. `FormField` dessine chaque type : champ de texte (clavier adapté pour email, lien, date ; exemple en texte d'attente), texte sur plusieurs lignes, oui / non et échelle en pastilles, menu déroulant qui s'ouvre sur ses choix (`combobox`), cases à cocher, pièce jointe (cadre pointillé « Ajouter un fichier » et documents attendus), libellé avec un champ par champ annoncé (et sa longueur maximale s'il en a une), liste ou référence (choix dans les données de l'outil, encadré), section et séparateur. Astérisque rouge pour une question obligatoire, aide en italique, et pour une question conditionnelle une pastille « S'affiche si « Intitulé » = réponse » (`conditionText`). Le remplissage est décrit ci-dessous. Dans la feuille « Plus » : « Points à vérifier » (niveau, onglet, cellule, message, question à poser) et « Après l'envoi » (groupe propriétaire, résumé du ticket, tasks avec groupe et séquence ; résumé « Ticket à Service P · 2 tasks »). Sans formulaire (écran ouvert directement), un message d'état propose de fermer.

![« Voir le formulaire » en haut de ce que l'app a lu](captures/etape-20b-formulaire-import.png)

<details>
<summary>Détail</summary>

<details>
<summary>Tests</summary>

**Tests** (`src/components/__tests__/form-field.test.tsx`) : question obligatoire avec aide et exemple, texte d’information dont le lien s’ouvre d’un toucher, menu déroulant ouvert puis choix, cases cochées et décochées, champs d'un libellé et documents d'une pièce jointe, texte d'une condition, erreur écrite sous la question et fichier joint retiré.

</details>

![Aperçu du formulaire : en-tête et premières questions](captures/etape-20b-formulaire-apercu.png)

![Menu déroulant ouvert](captures/etape-20b-formulaire-menu.png)

![Oui / non, conditions et cases à cocher](captures/etape-20b-formulaire-conditions.png)

![Pièce jointe, question conditionnelle, « Après l'envoi »](captures/etape-20b-formulaire-piece-jointe.png)

<details>
<summary>Détail : remplir le formulaire</summary>

**Remplir le formulaire** (`src/import/tableau/modeles/reponses.ts`, `src/app/formulaire.tsx`). L'écran s'intitule « Formulaire ». Les réponses (`FormAnswers` : un texte, une liste de choix cochés ou de noms de fichiers, ou un texte par champ d'un libellé, par numéro de question) restent dans l'état de l'écran. `visibleQuestions` parcourt les questions dans l'ordre et ne garde que celles dont les conditions sont remplies (`isQuestionVisible`), en ne tenant compte que des réponses aux questions déjà affichées : une ancienne réponse à une question devenue cachée ne fait rien apparaître. Les questions cachées ne sont pas dessinées ; une ligne sous la carte du haut donne leur nombre (« 12 questions apparaîtront selon vos réponses ») et « Les voir » les dessine en grisé, sans qu'on puisse les toucher ni que le lecteur d'écran les lise. `expectsAnswer` écarte les sections, séparateurs, listes de l'outil et libellés sans champ. « Envoyer la demande » appelle `checkAnswers` sur les questions affichées : `answerProblem` renvoie « Réponse obligatoire. », « Remplissez tous les champs. » (libellé obligatoire), « Ajoutez au moins un fichier. », ou une erreur de format pour un e-mail, une adresse web en http(s), une adresse IPv4, une date jj/mm/aaaa existante, une date et heure jj/mm/aaaa hh:mm. S'il y a des problèmes, chaque `FormField` concerné a un cadre rouge et son message (`error`, annoncé au lecteur d'écran), un résumé « N réponses à corriger » s'affiche au-dessus du bouton, et l'écran défile jusqu'à la première question en cause (positions relevées par `onLayout`). Les messages se mettent à jour à chaque réponse. Sinon, les réponses aux questions affichées sont gardées dans `form-store.ts` (`keepSentAnswers`) et l'écran montre « Demande prête » : le récapitulatif `answerSummary` (intitulé, réponse sur une ligne, `answerText`), « La suite de la demande » (voir plus bas), l'encadré « Workflow lié », « Modifier les réponses » et « Nouvelle demande ». Pour une pièce jointe, « Ajouter un fichier » ouvre `expo-document-picker` (plusieurs fichiers, sans copie) et ne garde que les noms ; chaque fichier a une croix pour le retirer. Rien n'est envoyé.

**Tests** : `src/import/tableau/__tests__/reponses.test.ts` (voir les tests des tableaux) et `src/components/__tests__/formulaire-ecran.test.tsx` (écran : « Non » fait apparaître la question du signataire, l'envoi à vide affiche les cinq réponses à corriger et ne garde rien ; une demande complète affiche le récapitulatif et garde les réponses).

![Le formulaire vide et le nombre de questions qui apparaîtront](captures/etape-20c-formulaire-vide.png)

![Envoi sans réponse : cadres rouges et messages](captures/etape-20c-formulaire-erreurs.png)

![Une question qui apparaît après « Non »](captures/etape-20c-formulaire-condition.png)

![Pièce jointe avec un fichier ajouté](captures/etape-20c-formulaire-piece-jointe.png)

![Demande prête : récapitulatif](captures/etape-20c-formulaire-recapitulatif.png)

</details>

**Du formulaire au process** (`src/import/tableau/modeles/lien.ts`, `src/data/form-store.ts`, `src/data/form-chain.ts`, `src/app/formulaire.tsx`).

<details>
<summary>Détail : du formulaire au process, éditeur, anonymisation, formulaires gardés</summary>

- **Reconnaissance.** `describeWorkbook` donne « Formulaire et son workflow » (`formulaire-workflow`) quand un classeur a à la fois les onglets d'un template et des onglets « SLA / OLA » ; un template seul reste « Template de formulaire ». L'écran d'import lit alors le formulaire et les situations ; la carte du formulaire dit « Remplir le formulaire, puis suivre son process » et « lié à N situations » (sinon « formulaire seul »), et `showForm` reçoit le workflow (`LinkedWorkflow` `situations`). Un classeur qui contient un formulaire n'importe aucun process : le bouton du bas devient « Remplir le formulaire », car c'est la réponse au formulaire qui choisit la situation.
- **Formulaire seul, Modifier / Délier** (étape w21, téléphone et web). Quand le classeur importé par « Tableau Excel ou CSV » contient un formulaire et un workflow, l'écran d'import (`src/components/import-screen.tsx`) propose, sous « Remplir le formulaire », « Importer seulement le formulaire » (`openFormOnly` : `showForm` avec `workflow: null`) à côté de « Importer seulement le workflow ». Sur l'écran du formulaire (`src/app/formulaire.tsx`), la ligne « Workflow lié » de la feuille « Plus » et la carte du workflow n'ont plus qu'un bouton : sans workflow, « Lier » ouvre le choix du fichier ; avec un workflow, « Modifier » déplie `WorkflowChoices` : « Changer de workflow » ou « Délier » (`setShownWorkflow(null)`, qui met aussi à jour le formulaire gardé). Sur le web, le menu « Plus » de la rubrique Formulaires (`src/components/web/ocean-forms.tsx`) fait de même sur le formulaire gardé (`linkWorkflow(id, …)`). Le choix et la lecture du fichier sont partagés : `pickWorkflowFor` (`src/components/pick-workflow.ts`) refuse un classeur à situations sans lien avec les choix du formulaire. Test : `formulaire-ecran.test.tsx` (Modifier, puis Délier).

  ![Import d'un classeur formulaire et workflow : « Importer seulement le formulaire »](captures/etape-w21-formulaire-seul.png)

  ![Formulaires, version web : « Modifier » propose « Changer de workflow » ou « Délier »](captures/etape-w21-delier-web.png)

  ![Téléphone, feuille « Plus » : « Modifier », puis « Changer de workflow » ou « Délier »](captures/etape-w21-delier-mobile.png)

- **Fulfillment flow** (`modeles/fulfillment.ts`). Un template sans onglet « SLA / OLA » mais avec des tasks dans « Fulfillment flow » reçoit d'office ce flow comme workflow : `fulfillmentProcess` en fait un process en ligne (« Remplir et envoyer le formulaire » par le demandeur, « Ticket créé et attribué » au groupe de l'onglet Assignment, puis « Task N : titre » avec le groupe de chaque task, puis « Ticket clôturé »). `sameWorkbookWorkflow` (`form-chain.ts`) choisit le workflow du même classeur : les situations d'abord, sinon ce process, sinon aucun ; l'écran d'import et `readFormBundle` l'utilisent tous les deux, et la carte du formulaire dit « lié à N tasks ». Les tasks s'enchaînent dans l'ordre des colonnes, sauf celles en parallèle (ci-dessous). Tests : `__tests__/fulfillment.test.ts`, `form-bundle.test.ts`.

  ![L'écran d'import d'un template seul : la carte « Remplir le formulaire, puis suivre son process », liée à 2 tasks](captures/etape-65-fulfillment-flow.png)

- **SLA, OLA et tasks en parallèle du Fulfillment flow** (étape 68). Lignes facultatives ajoutées au template : « OLA (jours) » (ou « Délai », « Durée ») donne `FormTask.ola`, le délai de la task ; « SLA (jours) », écrit sous une task, donne `FormTemplate.sla` (le plus long s'il y en a plusieurs). `daysOf` lit « 3 », « 2,5 » ou « 3 JO ». `taskGroups` (`fulfillment.ts`) regroupe les tasks voisines de même numéro de séquence (« 3a » et « 3b », ou deux « 3 ») ou dont la séquence dit « parallèle » : `fulfillmentProcess` les place entre une étape « En parallèle » et une étape « Attendre toutes les tasks » (`kind: 'parallel'`). Une séquence sans numéro (« Sequence », recopié du modèle) laisse la task à la suite : les flows séquentiels restent lus comme avant.
- **Plusieurs cas dans un Fulfillment flow**. Quand chaque task commence par un choix d'une même question du formulaire, suivi d'un tiret entouré d'espaces (« PV de livraison – Fournir le doc »), `fulfillmentCases` range les tasks par cas (chaque coupure possible est essayée, pour un choix qui contient déjà « - ») et `fulfillmentWorkflows` en fait UN workflow : `groupAsChoice` (`modeles/regrouper.ts`) garde le départ commun, ajoute une étape de choix (« Question ? », forme rectangulaire, donc un aiguillage et pas un Oui / Non) dont chaque sortie porte le nom d'un cas, copie les étapes de chaque cas (tasks renumérotées à partir de 1) et réunit toutes les fins en une seule. Deux tasks de cas différents ne sont jamais mises en parallèle, même avec la même séquence (avant, un flow de 12 cas devenait un seul workflow avec de faux parallèles).
- **Un workflow par rubrique**. Avec un onglet de situations, `situationsToProcesses` fait un workflow par famille (`situationFamilies` ; sans famille, chaque situation est la sienne), avec le choix « Quelle situation ? » au départ ; une famille d'une seule situation n'a pas de choix. `situationsWorkflow` (`form-chain.ts`) lie ces workflows comme les pages d'un schéma quand une question du formulaire nomme au moins deux familles (`findLabelLink` sur `pageLabel`) : sur un template à 4 rubriques et 12 sous-rubriques, la « Rubrique » ouvre son workflow, et l'on choisit la sous-rubrique dedans. Sinon, la liaison par situation (`findFormLink`) reste celle d'avant. `templateWorkflow` (import du workflow seul) propose ce workflow. Tests : `parcours.test.ts`. Sans préfixe commun à toutes les tasks, rien ne change. Tests : `fulfillment.test.ts`.
- **Workflow seul** (étape 68). L'écran d'import d'un template calcule aussi son workflow seul (`templateWorkflow` : les situations, sinon le Fulfillment flow). Le lien « Importer seulement le workflow », sous les boutons, le met dans l'aperçu comme un process ordinaire (« Importer », « Importer et corriger ») ; « Remplir plutôt le formulaire » revient en arrière. Un template sans question va directement à ce cas.

  ![Import d'un template : « Importer seulement le workflow », puis le workflow prêt à importer](captures/etape-68-workflow-seul.png)

- **Switch Formulaire / Workflow** (`formulaire.tsx`, étape 68). Quand un workflow est lié, deux onglets sous la carte du haut. « Workflow » (`WorkflowParts`) cache les questions et liste les parties du workflow (situations, pages d'un draw.io, ou le process) ; toucher une partie appelle `processForForm` avec son index et ouvre la simulation, sans remplir le formulaire. Un formulaire sans question s'ouvre sur « Workflow ».

  ![Le switch Formulaire / Workflow : les deux pages du draw.io lié, à simuler sans le formulaire](captures/etape-68-switch-workflow.png)

- **Un ou deux fichiers.** La source « Formulaire et son workflow » de l'écran Importer ouvre le sélecteur en choix multiple (`multiple: true`, comme « Tableau Excel ou CSV », où choisir deux fichiers mène au même chemin). `readFormBundle` (`form-chain.ts`) prend un ou deux fichiers dans n'importe quel ordre : le classeur où `describeWorkbook` voit un template est le formulaire (avec ses situations s'il en a) ; l'autre fichier, lu par `readWorkflowFile`, est son workflow et passe avant celui du même classeur. Erreur claire si aucun fichier n'est un template, s'il y en a plus de deux, ou si aucun choix ne correspond à une situation. Le formulaire s'ouvre aussitôt (`showForm`, `/formulaire`), workflow lié.
- **Draw.io de plusieurs pages** (étape 67). Un draw.io lié à un formulaire garde toutes ses pages (`LinkedWorkflow` `process` avec `pages`, la première étant `process`) ; l'en-tête dit « Workflow · N pages ». `chosenPage` (`lien.ts`) choisit la page à simuler : la réponse d'une question à choix dont les choix correspondent aux noms des pages (`findLabelLink`, mêmes règles que les situations ; `pageLabel` retire le « Fichier · » du nom), sinon la page dont le nom (3 caractères au moins) est dans le nom ou la description du formulaire, sinon la première, avec un message sous « Demande prête » (« Page choisie par la réponse », « par le nom du formulaire », « Première page, faute de mieux », réponse sans page, question pas encore répondue). `processForForm` crée le process de cette page (`<clé>-process-<n>`).

  ![Un draw.io de 2 pages lié au formulaire : « Workflow · 2 pages » dans la feuille « Plus »](captures/etape-67-drawio-pages.png)

- **Lien.** `findFormLink` cherche, parmi les questions à choix (menu, cases, échelle), celle dont le plus de choix correspondent à une situation (`situationOfOption` : sans accents, majuscules ni ponctuation, et « Cas 4 : … » vaut « Cas 4 »). `chosenSituation` lit la réponse : `situation` (index et choix), `unmatched`, `unanswered` ou `no-link`.
- **Workflow lié** (ligne de la feuille « Plus », et encadré sous « Demande prête »). Nom du fichier, nombre de situations, question de lien et nombre de choix reliés ; ou le process lié ; ou « Formulaire seul ». « Lier un workflow » / « Changer de workflow » ouvre le sélecteur de fichiers : `readWorkflowFile` lit un classeur (ses situations, sinon son premier tableau de process) ou un draw.io / JSON (premier process, règles de lecture appliquées) ; un classeur dont aucune situation ne correspond à un choix est refusé avec un message. « Retirer le lien » ; « Garder ce formulaire (et son workflow) » appelle `saveForm`.
- **La suite de la demande.** Sans workflow : un encadré dit que la simulation s'arrête au formulaire. Avec des situations : la réponse choisie, le nom « Famille · Situation », `situationMeta` et la variante ; un message si la réponse ne correspond à aucune situation. Avec un process : son nom. « Simuler le parcours » et « Suivre la demande en vrai » passent par `processForForm`, qui crée le process une seule fois (identifiant `<clé du formulaire>-situation-<n>` ou `<clé>-process`, la clé étant l'identifiant du formulaire gardé, sinon celle de l'aperçu) et l'ajoute aux process importés ; puis `/simulation/[id]`, ou `startFormTracking` : suivi nommé « Nom du formulaire · date », réponses jointes (`Tracking.answers`, affichées sous « Réponses du formulaire » dans l'écran de suivi), étape « remplir le formulaire » déjà terminée pour une situation, puis `/suivi/[id]`.
- **Modifier le formulaire** (`src/app/formulaire-modifier.tsx`, modale ouverte par le bouton « Modifier » de la carte du haut ; fonctions pures dans `src/import/tableau/modeles/edition.ts`). Une question à la fois (étape 60, maquette A, pour des utilisateurs peu à l'aise avec le numérique) : en haut « Question 3 sur 21 », une barre de progression et « Toutes les questions », une feuille du bas qui liste les questions (numéro, intitulé, astérisque, type, « conditionnelle », compléments en retrait) pour aller directement à l'une d'elles et « Ajouter une question à la fin » ; en bas, « Précédente » et « Question suivante » (sur la dernière, « Ajouter une question »). Pour la question affichée : « La question posée au demandeur » (intitulé, en gros), « Comment doit-il répondre ? » en quatre grandes tuiles (écrire, choisir dans une liste, oui ou non, joindre un fichier) et « Autres façons » pour les autres `EDITABLE_TYPES` (ouvert d'office si le type n'est pas l'un des quatre ; `changeType` garde choix, champs et documents), « Est-ce obligatoire de répondre ? » Oui / Non, la liste selon le type ; tout le reste est replié sous « Plus d'options ». La question suivie l'est par son numéro : après un déplacement, un ajout ou une suppression, l'éditeur reste sur la bonne question. Ce qui suit est le contenu de l'éditeur : interrupteur « Plusieurs choix possibles » sur des cases à cocher (`single`), liste selon le type (`listKind` : choix, champs ou documents, un par ligne), « Au moins un de ces champs » sous des champs (une case par champ, `toggleAtLeastOne` coche ou décoche un champ du premier groupe ; `cleanForm` retire les champs qui n'existent plus et les groupes de moins de deux champs), aide, conditions (`addCondition` avec deux menus : une question précédente à choix, `conditionSources`, puis une de ses réponses, `answersOf` ; `removeCondition`), Monter / Descendre (`moveQuestion`), Ajouter une question après (`addQuestion`, qui reprend les conditions de la précédente), Ajouter une pièce jointe après (même chose, type pièce jointe), Une pièce jointe par document (sur une pièce jointe à plusieurs documents : `splitDocuments`, un titre de section puis une pièce jointe par document, mêmes conditions et même obligation), Compléter la question et Supprimer (`removeQuestion`, confirmation qui dit combien de questions en dépendaient, `dependants`). **Texte d'information.** Le type `info` (« Texte d'information », dernier de `EDITABLE_TYPES`, ajouté seulement dans l'éditeur : la lecture d'un template ne le produit jamais) est un texte à lire, sans réponse : une consigne, un lien vers un modèle ou une formation. `changeType` le rend non obligatoire et l'éditeur remplace la question « Est-ce obligatoire de répondre ? » par une phrase qui explique le type. Il n'attend pas de réponse (`NO_ANSWER` dans `reponses.ts`) et garde ses conditions comme toute question. `FormField` le dessine dans un encadré teinté avec un filet à gauche : la première ligne de l'intitulé en gras, la suite et l'aide dessous ; les liens (`https://…`, `http://…`, `www.…`, sans la ponctuation qui les suit) sont soulignés et s'ouvrent d'un toucher (`splitLinks` dans `src/utils/links.ts`, `Linking.openURL`). **Compléments.** Une question peut avoir des compléments (`FormQuestion.partOf`, le numéro de sa question), placés juste après elle : `complementTypes` ne propose que des types qui vont avec le sien (sous une pièce jointe, un texte « Description du fichier » ; sous un texte, des champs, une date ou un e-mail, une pièce jointe ; sous un oui / non, un menu ou des cases à cocher, une précision écrite et une pièce jointe ; rien sous un complément). `addComplement(form, n, type, choix?)` l'ajoute après les compléments déjà là, avec les conditions de la question, plus « = choix » si un choix est donné (il est alors obligatoire). Le bloc question + compléments reste groupé : `addQuestion` insère après le bloc et reprend les conditions de sa question, `moveBlock` (et `moveQuestion`) déplace le bloc entier au-dessus ou au-dessous du bloc voisin et donne le nouveau numéro, un complément ne se déplace pas seul, et `removeQuestion` supprime la question avec ses compléments (la confirmation le dit). Dans la liste, un complément est en retrait (« ↳ complément de 3 ») ; dans le formulaire, il est en retrait sous sa question, avec un filet à gauche, sans la pastille « S'affiche si » (`conditionText` renvoie `null`). Après chaque ajout, suppression ou déplacement, les questions sont renumérotées et les conditions et `partOf` suivent ; une condition sur une question supprimée est retirée. « Enregistrer » nettoie le brouillon (`cleanForm` : lignes vides retirées) et appelle `editShownForm`, qui remplace le formulaire affiché (nouvelle clé : ses process sont recréés) et le formulaire gardé s'il l'est (`updateSavedForm`, `markShownSaved` après « Garder ») ; « Annuler » demande confirmation s'il a changé. L'écran du formulaire lit le formulaire affiché avec `useShownForm` et repart de réponses vides quand il change. Tests : `edition.test.ts` (supprimer avec conditions, déplacer, ajouter dans le même cas, type et conditions, texte d'information jamais obligatoire, nettoyage, une pièce jointe par document ; compléments : types proposés, description sous une pièce jointe, précision et pièce jointe pour un choix, déplacer et supprimer le bloc) et `formulaire-modifier-ecran.test.tsx` (aller de question en question, renommer, rendre facultative, supprimer depuis « Toutes les questions », ajouter une pièce jointe, enregistrer ; compléter un oui / non par une pièce jointe, régler des cases sur un seul choix, choisir les champs dont un seul suffit).
- **Anonymiser le formulaire** (`src/data/form-anonymize.ts`, case `AnonymizeOption` de la feuille « Plus »). `formActors` réunit les groupes cités : groupe du ticket, groupes des tasks, et selon le workflow lié, propriétaires, groupes des étapes et de clôture des situations, ou acteurs du process. `anonymizeForm` les passe par le même `textAnonymizer` que les process (`src/domain/anonymize.ts`), puis `anonymizeData` réécrit chaque texte du formulaire et du workflow (clés de `limits` comprises), sauf les champs techniques (`id`, `kind`, `type`, `variant`, `level`, `cell`, dates) : un même texte donne le même remplacement, donc le choix « Situation » et le nom de chaque situation restent reliés (`findFormLink` trouve les mêmes liens, ce que vérifie le test). Dans le store, `anonymizeShown(hidden)` garde la version d'origine (`original`) et remplace le formulaire affiché, son workflow et le nom du fichier ; `anonymizeShown(null)` la rend ; le formulaire gardé suit (`replaceSavedForm`). Le workflow lié vit maintenant dans le formulaire affiché (`setShownWorkflow`), et non plus dans l'état de l'écran. Tests : `form-anonymize.test.ts` (groupes renommés, mots masqués, lien gardé, forme gardée, aller-retour). Vérifié en privé sur un vrai template et un vrai classeur : 7 groupes, aucun ne reste.

  ![Anonymiser le formulaire : la case, puis les groupes devenus Service A, B, C](captures/etape-28-anonymiser-formulaire.png)

  ![Modifier le formulaire pas à pas : une question, « Toutes les questions », puis « Plus d'options » (étape 60)](captures/etape-60-formulaire-pas-a-pas.png)

![Modifier le formulaire (avant le pas à pas) : la liste des questions, une question ouverte, une condition ajoutée, et le résultat](captures/etape-25-editeur-formulaire.png)

  ![Texte d'information : dans l'éditeur, le type choisi sous une pièce jointe, puis l'encadré avec son lien dans le formulaire](captures/etape-57-texte-information.png)

  ![Au moins un des deux : les deux numéros obligatoires, puis l'un facultatif dès que l'autre est rempli ; dans l'éditeur, « Au moins un de ces champs »](captures/etape-34-champs-au-moins-un.png)

- **Formulaires gardés** (`form-store.ts`). `SavedForm` : identifiant, formulaire, fichier, date, date de modification, workflow lié, marque `cloud` ; enregistrés dans `formulaires.json` (`saved-file.ts`, stockage local sur le web), relus au démarrage (`parseSavedForms` écarte un fichier abîmé ou inconnu). `saveForm`, `linkWorkflow`, `removeSavedForm`, `useSavedForms`. Profil, rubrique « Mes formulaires » : nom, nombre de questions, workflow lié ; toucher rouvre le formulaire (`showSavedForm`), « Retirer » l'efface. Connecté, ils sont aussi gardés sur le compte (voir « Table des formulaires gardés »).

**Tests** : `form-bundle.test.ts` (deux fichiers dans les deux ordres, un classeur avec les deux, formulaire seul, workflow draw.io, refus sans template), `lien.test.ts` (classeur `formulaire-et-workflow.xlsx` reconnu, question de lien, situation choisie, correspondances, template seul sans lien), `src/data/__tests__/form-store.test.ts` (garder, lier, rouvrir, retirer, relire le fichier), et dans `formulaire-ecran.test.tsx` : avec le workflow lié, « Cas 3 » mène à « Famille X · Cas 3 » et « Simuler le parcours » crée ce process ; seul, le formulaire s'arrête à l'envoi.

![La source « Formulaire et son workflow »](captures/etape-23-import.png)

![Le formulaire ouvert depuis deux fichiers, avec son workflow lié](captures/etape-23-deux-fichiers.png)

![Un classeur qui contient les deux : « Remplir le formulaire »](captures/etape-23-classeur.png)

![L'encadré « Workflow lié » en haut du formulaire](captures/etape-22-lien-formulaire.png)

![La suite de la demande : situation choisie, simuler ou suivre](captures/etape-22-lien-suite.png)

![Le suivi en vrai lancé depuis le formulaire, réponses jointes](captures/etape-22-lien-suivi.png)

![Profil : Mes formulaires](captures/etape-22-lien-mes-formulaires.png)

</details>

</details>

### Détail d'un process (`src/app/process/[id].tsx`)

`src/app/process/[id].tsx` (refonte R8). Il lit le process avec `getProcess(id)` (`src/data/process-store.ts`) ; un identifiant inconnu affiche « Process introuvable » avec un bouton de retour. De haut en bas :

- **En-tête** : retour, et à droite un bouton rond « … » qui ouvre un menu du bas (`ActionSheet`, `src/components/action-sheet.tsx`) : exporter (PDF, draw.io, BPMN ou JSON), envoyer le résumé en texte (`Share` de React Native), et pour un process importé modifier ou supprimer (en rouge, après confirmation).
- **Source et nom** : une pastille avec la source (draw.io, BPMN, Scan…) et « corrigé le … » s'il a été modifié, puis le nom en grand. Pour un process importé, une pilule « Projet : Migration du support » (ou « Ranger dans un projet ») ouvre `/projet/ranger/[id]`.
- **Chiffres** : trois tuiles (étapes, chemins possibles avec `pathCount` (`countPaths` sans tâches en parallèle), « 2000+ » au-delà du plafond, points à corriger). La dernière est teintée rouge s'il y a une erreur, orange s'il n'y a que des avertissements, verte sinon.
- **« Lancer la simulation »** : grand bouton qui ouvre `/simulation/[id]`.
- **Boutons de partage** (`ShareButtons`, `src/components/share-buttons.tsx`), sous le titre : « Inviter » (plein, seulement pour un process importé : ouvre `/partage/[id]`) et « Lien » (contour : ouvre `/partager-lien`), avec une ligne qui dit la différence (l'équipe avec un compte, ou n'importe qui sans compte). Sans « Inviter », « Lien » prend toute la largeur. Le même composant, avec « Lien » seul, est sous l'encadré de l'écran Formulaire.
- **Actions rapides** : trois boutons ronds, Modifier (ou « Ma partie » pour un process partagé avec moi), Exporter (`/export/[id]`) et Suivre (commence un suivi en vrai). Le résumé en texte reste dans le menu « … ».
- **Sections repliables** (`Accordion`, `src/components/accordion.tsx` : tuile d'icône, titre, résumé à droite, chevron, bouton « ? » facultatif qui ouvre la feuille d'aide ; le contenu apparaît en fondu) : Diagnostic (ouverte s'il y a un point, avec `explainIssue`), Délais (SLA / OLA) si le process a un SLA ou un OLA (voir « Mode Délais »), Acteurs (une barre par acteur, longueur selon son nombre d'étapes), Étapes, Partage (carte de validation), Ma partie, Suivi en vrai. « Voir » sur une anomalie ouvre les étapes, puis y fait défiler et surligne l'étape (`onLayout`, `scrollTo`).

L'écran relit le process à chaque changement : il le cherche dans la liste renvoyée par `useImportedProcesses` (et non avec `getProcess` seul, que le React Compiler laisserait sur l'ancienne version).

![Détail d'un process (refonte R8) : source, chiffres, simulation, actions rapides et sections repliables](captures/etape-r8-detail.png)

![Boutons de partage sous le titre : « Inviter » pour l'équipe, « Lien » pour n'importe qui (étape 58)](captures/etape-58-boutons-partage.png)

<details>
<summary>Avant la refonte</summary>

![Écran Détail : process avec avertissements en clair et en sombre, process sans anomalie, process introuvable](captures/etape-4b-detail.png)

</details>

**Accessibilité.** Chaque tuile, anomalie et étape est lue d'un bloc. « Voir » annonce l'anomalie qu'il montre (« Voir l'étape : Impasse »). Chaque section repliable est un bouton qui lit son titre et son résumé, et annonce si elle est ouverte. Le menu « … » est une fenêtre modale pour VoiceOver. Test d'écran : `detail-ecran.test.tsx` (chiffres, simulation, export, étapes dépliées, menu).

### Éditeur de process (`src/app/process/modifier/[id].tsx`)

Pour corriger un process pendant sa validation, sans retoucher le fichier d'origine. Les modifications sont des fonctions pures (`src/domain/edit.ts`) qui renvoient un nouveau process : l'écran garde un brouillon, et « Annuler » l'abandonne (avec confirmation s'il a changé).

**Présentation en frise** (étape 59, maquette B + C, pour des utilisateurs peu à l'aise avec le numérique) : les étapes de haut en bas, reliées par une ligne, avec une pastille numérotée (un losange orange pour une décision, vert pour « En parallèle ») ; chaque carte donne le titre, l'acteur, le délai, « c'est le début » ou « c'est la fin », et les suites d'une décision (« Oui → Commander le matériel », la première en vert, les autres en orange). Toucher une carte la choisit (bord bleu) et affiche en bas une barre d'actions : **Renommer**, **Qui ?** et **Plus d'infos** ouvrent un panneau (`Modal`) avec tous les réglages ci-dessous (`StepForm`) et « C'est bon » ; **Après** ajoute une étape juste après (une branche de plus après « En parallèle » ; sur une décision, il ouvre le panneau pour nommer un cas). Les libellés sont des questions simples : « Ce qu'on fait à cette étape », « Quel genre d'étape ? », « Qui s'en occupe ? », « Combien de jours ouvrés pour cette étape ? (facultatif) », « Et ensuite ? ». Seule la présentation a changé : les mêmes fonctions du domaine font les modifications.

**Bascule Frise / Schéma** (étape 60) : deux onglets en haut de l'éditeur. « Schéma » montre le même dessin que la fiche (`ProcessDiagram`, calculé par `layoutProcess` sur le brouillon, flèches en gris neutre) ; glisser déplace, pincer zoome. `ProcessDiagram` accepte maintenant `onPressStep` et `selectedId` : un geste « toucher » (`useTapGesture`, en même temps que le glisser et le pincer) ramène le point touché dans les coordonnées du dessin (décalage et zoom retirés) et cherche l'étape dont le cadre le contient ; l'étape choisie porte un halo. Toucher une étape du schéma la choisit comme dans la frise : la même barre d'actions et le même panneau « Plus d'infos ». Sans `onPressStep` (fiche, simulation), rien ne change.

![Bascule Frise / Schéma : le schéma dans l'éditeur, puis une étape touchée avec la barre d'actions (étape 60)](captures/etape-60-editeur-schema.png)

- **Le SLA du process** (`setSla`, `src/domain/delays.ts`) : une carte sous la frise, « SLA client (jours ouvrés) », vide = aucun.
- **Une étape** (`updateStep`) : titre (jamais vide), rôle (départ, tâche, décision, en parallèle, fin), acteur (tapé, ou choisi parmi ceux du process, `actorsOf`), délai OLA en jours ouvrés (vide = aucun).
- **Les branches** (`renameLink`) : chaque sortie d'une étape qui en a plusieurs se nomme (« oui », « refus »…) ; un nom vide la laisse sans nom.
- **« C'est un choix »** (`makeDecision`) : une tâche à plusieurs sorties devient une décision, et ses branches sans nom prennent le titre de l'étape où elles mènent.
- **« Ça se fait en même temps »** (`makeParallel`) : l'autre bouton d'une tâche ou d'un départ à plusieurs sorties. Une étape « En parallèle » (le partage) est insérée juste après, et ses sorties deviennent les branches, sans nom. L'éditeur cherche ensuite la première étape où toutes les branches se retrouvent (`meetingPoint` : atteinte depuis chaque branche, avec la plus petite des plus longues distances, par parcours en largeur). Il insère juste avant elle une jonction « Attendre toutes les branches », vers laquelle il redirige les flèches qui arrivent des branches. Sans étape commune (chaque branche a sa fin), il n'y a pas de jonction.
- **Ajouter une branche en parallèle** (`addParallelBranch`, sur une étape « En parallèle ») : remplace « Ajouter une étape après » et crée une nouvelle étape « Nouvelle branche » reliée au partage. Les branches d'une étape « En parallèle » n'ont pas de champ de nom : elles sont toutes suivies.
- **Ajouter une étape après** (`addStepAfter`, pas sur une décision) : si l'étape n'a qu'une suite, la nouvelle s'insère entre les deux (le nom de branche reste au départ) ; sinon elle devient une suite de plus. Elle est aussitôt choisie, et son panneau s'ouvre pour la nommer.
- **Ajouter un cas** (`addBranch`, sur une décision) : un nom et une cible, une nouvelle étape (qui porte le nom du cas) ou une étape existante.
- **Relier à une autre étape** (`addBranch` sans nom, sur une tâche ou un départ) : une suite de plus vers une étape existante, par exemple un retour en arrière.
- **Retirer** une branche (`removeLink`).
- **Supprimer l'étape** (`removeStep`, après confirmation) : ses liens partent avec elle ; une étape de simple passage (une entrée, une sortie) laisse l'étape d'avant reliée à celle d'après. Les nouveaux identifiants (`etape-1`, `lien-1`…) ne reprennent jamais un identifiant pris.
- En haut, le nombre d'étapes, de décisions et de points à corriger suit le brouillon en direct (`summarize`).
- Chaque champ met le brouillon à jour à chaque frappe ; les boutons de l'en-tête lisent la dernière version par une référence (`useRef`).

![Éditeur en frise : une décision choisie avec la barre d'actions, puis le panneau « Plus d'infos » (étape 59)](captures/etape-59-editeur-frise.png)

![Éditeur (avant la frise) : une étape ouverte (acteur, délai), une décision et ses branches, puis la fiche mise à jour](captures/etape-L2a-editeur.png)

![Éditeur : une étape à deux sorties, « C'est un choix » ou « Ça se fait en même temps »](captures/etape-50-editeur-parallele.png)

![Après « Ça se fait en même temps » : le partage « En parallèle » et la jonction « Attendre toutes les branches »](captures/etape-50-editeur-jonction.png)

<details>
<summary>Détail</summary>

« Enregistrer » remplace le process (`updateImportedProcess`), le date (`editedAt`, date ISO) et le marque `modified` : il part au serveur à la prochaine synchronisation, la date dans la colonne `content` avec les étapes. La fiche affiche « Corrigé dans l'app le … », le PDF le reprend dans son pied de page, et le fichier draw.io l'écrit dans l'attribut `modified` de `<mxfile>`. L'export draw.io de la version corrigée reprend les positions d'origine et celles des étapes ajoutées (voir **Mise en page**). Les process d'exemple ne se modifient pas.

<details>
<summary>Tests</summary>

**Tests.** Dix tests pour `edit.ts` (modification sans toucher à l'original, acteur et délai retirés, branches renommées, décision avec branches nommées, liste des acteurs, étape insérée ou ajoutée en suite, cas vers une étape nouvelle ou existante, étape de passage supprimée avec pont, décision supprimée avec ses branches) et quatre de plus pour la synchronisation (envoi d'une modification, version du serveur reprise, modification pendant l'envoi gardée, marque effacée après envoi). Trois de plus pour la version corrigée : positions d'origine gardées et étapes ajoutées sans chevauchement, nouvelle étape sous celle qui y mène (`layout.test.ts`), export draw.io d'un process corrigé qui se réimporte avec sa date (`drawio.test.ts`) ; et un pour la date gardée par le serveur (`process-row.test.ts`).

</details>

**Web (développement).** Avec le chargement des écrans à la demande (`asyncRoutes`), la fiche n'affiche la modification qu'après rechargement de la page ; l'app iOS et Android, en un seul paquet, n'est pas concernée.

![« Importer et corriger », un cas ajouté à une décision, puis une étape ajoutée après](captures/etape-L2b-ajout.png)

![Une tâche reliée à une étape existante, la fiche datée de la correction, puis le schéma avec les étapes ajoutées à leur place](captures/etape-L2c-corrige.png)

</details>

### Simulation (`src/app/simulation/[id].tsx`, `src/components/simulator.tsx`)

Il reprend l'écran 4 de la maquette, ouvert par « Lancer la simulation » depuis le détail. L'écran ne fait que retrouver le process ; tout le simulateur est dans le composant `Simulator` (`src/components/simulator.tsx`), réutilisé tel quel par la page d'un lien de consultation. Son option `exportable={false}` retire seulement le bouton d'export de l'en-tête (le process d'un lien n'est pas dans la liste du téléphone) : la simulation elle-même ne change pas. L'option `editable` ajoute le crayon « Modifier le workflow » (voir plus bas).

**Refonte R9 à R11.** L'en-tête montre le nom et « Pas à pas · étape 2 », avec un bouton rond d'export. Sous les modes (contrôle segmenté), le schéma remplit toute la place mesurée, et la **carte de l'étape** est posée en bas : pastille du rôle, jours ouvrés cumulés, titre, acteur et délai ; si le process a un SLA, une barre « SLA client · 3 sur 6 jours ouvrés » (verte, orange aux trois quarts, rouge au-delà) ; « Étape suivante », ou un bouton par sortie côte à côte (« oui », « vers … ») ; les encadrés « Fin atteinte » (avec « SLA tenu » ou « SLA dépassé ») et « Impasse » ; puis « Retour » (pas à pas seulement) et « Recommencer ». En mode « Tous », la liste des familles prend la place de la carte. Le **schéma** (`process-diagram.tsx`) a une barre d'outils verticale de boutons ronds (plein écran, suivre l'étape, voir tout, zoom + et −), une pastille « Suivi auto » (le cadrage suit l'étape en cours ; un glissement, un pincement ou un zoom l'arrête, le bouton cible la relance), une **minicarte** en bas à droite quand le schéma est bien plus large que le cadre (points des étapes, rectangle de la zone vue, toucher pour y aller), et les étapes à venir en fantôme (flèches en pointillés). **Plein écran** : l'en-tête disparaît, la carte flotte sur le schéma. **Paysage** (largeur plus grande que la hauteur et au moins 600 points) : le schéma à gauche, une colonne de 360 points à droite avec les modes et la carte. `app.json` passe donc `orientation` de `portrait` à `default` : après ce changement, `npx expo prebuild --clean --platform ios`, puis recompiler (`npm run ios:iphone`). Le « Déroulé » en liste n'est plus affiché : la carte et le schéma le remplacent. Test d'écran : `simulation-ecran.test.tsx` (étape suivante, retour, décision, fin).

![Simulation (refonte R9 à R11) : pas à pas avec la minicarte, puis en plein écran](captures/etape-r9-simulation.png)

**Corriger le workflow pendant la simulation.** Pour un process importé (`isImported`), dont le workflow d'un formulaire (créé dans la liste par `processForForm`), l'écran passe `editable` au `Simulator` : un crayon « Modifier le workflow » s'ajoute dans l'en-tête, à côté de l'export, et ouvre l'éditeur (`/process/modifier/[id]`). L'écran relit le process à chaque correction (`useImportedProcesses`). Quand le process change, le `Simulator` reprend l'état sur la nouvelle version avec `sim.resume(state)` (moteur) : mêmes choix, tant que l'étape de départ et les liens existent encore ; un lien disparu est ignoré, comme dans `step`. Un cas simple ou complexe en cours de rejeu repart en pas à pas, depuis le départ. Côté formulaire, `syncShownWorkflowEdits` (`form-chain.ts`, appelé quand l'écran du formulaire revient au premier plan) recopie le process corrigé dans le workflow lié (`setShownWorkflow`), et dans le formulaire gardé s'il l'est. Une situation d'un classeur SLA / OLA corrigée reste corrigée le temps de la session, sans changer le classeur lié. Tests : `engine.test.ts` (reprise après ajout d'une étape, départ disparu), `form-bundle.test.ts` (formulaire gardé mis à jour).

![La simulation avec le crayon « Modifier le workflow », puis la reprise à la même étape après avoir ajouté un SLA dans l'éditeur](captures/etape-66-simulation-modifier.png) ![](captures/etape-66-simulation-reprise.png)

![Simulation en paysage : le schéma à gauche, la carte de l'étape à droite](captures/etape-r11-paysage.png)

**Tâches en parallèle.** Quand plusieurs branches sont ouvertes (`activeBranches` en renvoie plus d'une) ou qu'une jonction en attend (`waiting`), la carte d'étape devient « En parallèle » (pastille verte) : le titre dit combien de branches avancent en même temps, puis `ParallelBranches` (`src/components/parallel-branches.tsx`) affiche une ligne par branche (acteur, étape, jours cumulés sur la branche, bouton « Terminer cette étape » ou un bouton par sortie). On avance les branches dans l'ordre que l'on veut ; chaque bouton appelle `step(état, lien)`. Sous les branches, chaque jonction dit qui elle attend encore (`waitingFor`), et une branche arrivée sur sa fin est notée « Branche arrivée au bout ». Sur le schéma, toutes les étapes en cours ont leur halo (`otherCurrentIds` dans `DiagramProgress`), et une étape « En parallèle » est un losange vert (`isDiamond` dans `layout.ts`). Si une branche ne peut plus atteindre sa jonction, la carte affiche « Bloqué » et ce que la jonction attend encore. « Retour » annule le dernier choix, quelle que soit la branche. Sans tâches en parallèle, la carte est exactement celle d'avant.

![Simulation de tâches en parallèle : deux branches en même temps](captures/etape-49-parallele-branches.png)

![La jonction « Tout est prêt » attend encore la branche du colis (mode sombre)](captures/etape-49-parallele-attente.png)

L'ancienne description, avant la refonte :

- **Quatre modes** en onglets : « Pas à pas » ; « Simple », qui rejoue le chemin le plus court (`simpleCase`, c'est-à-dire `shortestPath` sans tâches en parallèle) ; « Complexe », le plus long sans repasser par une étape (`complexCase`, `longestPath` sans parallèle) ; « Tous », la vue de tous les cas (voir plus bas). « Simple » et « Complexe » rejouent le chemin étape par étape (une toutes les 450 ms) pour que le schéma se construise sous les yeux ; avec « Réduire les animations », le chemin s'affiche d'un coup.
- **Schéma** en haut de l'écran (voir ci-dessous).
- **Déroulé** : une ligne par étape parcourue, avec une pastille de couleur selon le rôle (départ, tâche, décision, fin), le délai, l'acteur et la sortie empruntée (« par « oui » »). La ligne en cours est surlignée, le total des jours est dans le titre, et la liste défile jusqu'à la dernière étape. Chaque nouvelle ligne apparaît en glissant (Reanimated `FadeInDown`), sauf avec « Réduire les animations ».
- **Panneau du bas** : le rôle, l'acteur et le titre de l'étape en cours, puis « Étape suivante » s'il n'y a qu'une sortie, ou un bouton par sortie à une décision. À la fin : « Fin atteinte » avec le nombre d'étapes et de jours. Dans une impasse : « Impasse » et le nom de l'étape. « Revenir en arrière » et « Recommencer pas à pas » selon le cas.
- Un process sans départ affiche « Rien à simuler ».

![Écran Simulation : une décision, une impasse, le cas complexe jusqu'à la fin, et le mode sombre](captures/etape-6-simulation.png)

<details>
<summary>Détail</summary>

« Suivre les deux branches » (maquette, écran 4) : fait avec les tâches en parallèle (voir plus haut).

Les délais s'écrivent à la française (« 0,5 JO ») grâce à `formatNumber` (`src/utils/format.ts`), aussi utilisé par `plural` : le détail d'un process en profite.

![Le schéma qui se construit : une décision avec ses sorties en pointillés, une impasse, le cas complexe arrivé à la fin, et le mode sombre](captures/etape-6b-schema.png)

**Accessibilité.** Les modes sont des onglets qui annoncent celui qui est choisi. Chaque ligne du déroulé est lue d'un bloc (titre, sortie, acteur, délai, « étape en cours »). À chaque nouvelle étape, le lecteur d'écran l'annonce (`AccessibilityInfo.announceForAccessibility`). Les boutons de sortie disent où ils mènent (« Choisir oui : aller à … »).

</details>

### Export (`src/export/`, `src/app/export/[id].tsx`, maquette écran 12)

Le bouton de partage en haut à droite de la simulation ouvre la modale « Exporter le schéma ». On choisit un format, on coche ou non « Colorer les familles de chemins », puis « Partager » prépare le fichier et ouvre la feuille de partage du téléphone (Mail, Fichiers, AirDrop…). Les couleurs des familles sont celles du mode clair (`FamilyColors.light`), car le fichier est fait pour une page blanche.

- **PDF** : `processToPdfHtml(process, options)` (`pdf.ts`) écrit une page HTML : le nom et les chiffres du process, le résumé « En bref », le schéma, le tableau des familles (chemins, délais, badge « critique »), le chemin critique et l'acteur le plus chargé, puis le diagnostic (titre et phrase de chaque anomalie, comme dans le détail). Le schéma est une image SVG en texte, produite par `diagramSvg(layout, strokes)` (`svg.ts`) avec la même mise en page et les mêmes traits côte à côte que dans l'app ; une étape « En parallèle » y est un losange vert, comme dans l'app. `expo-print` (`printToFileAsync`, format A4) transforme la page en PDF, que l'on renomme d'après le process.
- **En bref** : `briefOf(process, overview, { colorNames })` (`brief.ts`) écrit le résumé en clair, sans IA, à partir des familles de chemins (`overviewOf`) et du diagnostic : le départ et les acteurs, la question où le process se sépare, puis une ligne par cas (au plus six) avec la couleur de sa famille sur le schéma (`FamilyColorNames` : bleu, vert, orange…, seulement si le schéma est coloré), son nombre d'étapes ou de variantes, son délai, sa fin ou ses impasses, et « le cas le plus rapide / le plus long » ; un chemin unique tient en une phrase. Avec des tâches en parallèle, une phrase dit que certaines étapes se font en même temps et que le délai compte la branche la plus longue ; les losanges « En parallèle » ne sont pas comptés comme des étapes. La dernière phrase dit s'il reste des anomalies. Tests : `__tests__/brief.test.ts`.
- **draw.io** : `processToDrawio(process, layout, options)` (`drawio.ts`) écrit un fichier `.drawio` non compressé. Chaque acteur devient un couloir (`swimlane`) qui contient ses étapes ; un process venu de draw.io garde ses positions. Chaque étape a sa forme (rectangle arrondi, losange, ellipse pour le départ et la fin), son délai dans son texte (« 2 JO ») et son acteur dans une propriété `acteur` ; une étape « En parallèle » est un losange vert et porte la propriété `parallele="1"`, que l'import lit pour que la jonction « Attendre toutes les branches » reste en parallèle. Les flèches gardent leur libellé et les coins du tracé de l'app ; avec les familles, chaque flèche prend la couleur de sa famille (gris si plusieurs familles la partagent, épaisse sur le chemin critique). L'import lit cette propriété `acteur` quand une étape n'est dans aucun couloir : un fichier exporté se réimporte sans perte, ce que vérifient les tests.
- **BPMN 2.0** : `processToBpmn(process)` (`bpmn.ts`, voir [`bpmn.md`](bpmn.md)) écrit un fichier `.bpmn` : une `collaboration` avec un participant (pool) au nom du process, un `process` avec un `laneSet` (un couloir par acteur, dans l'ordre où ils apparaissent ; les étapes sans acteur vont dans un couloir sans nom, qui n'en donne aucun à l'import ; aucun couloir s'il n'y a aucun acteur), les éléments et les `sequenceFlow` (libellé de la branche en `name`, `incoming` / `outgoing` sur chaque élément). Départ → `startEvent`, fin → `endEvent`, décision → `exclusiveGateway` (ou la passerelle d'origine), étape « En parallèle » → `parallelGateway`, étape → `task`, ou le genre d'origine gardé dans `shape` pour un process importé de BPMN (`userTask`, `serviceTask`, `intermediateCatchEvent`, `parallelGateway`…). Le délai est ajouté au nom (« Diagnostiquer (2 JO) ») s'il n'y est pas déjà, pour être lisible dans tous les outils ; les attributs `simuflow:duree` et `simuflow:titre` (espace de noms `https://mloick.github.io/SIMUFLOW/bpmn`, ignoré des autres outils) gardent le délai et le titre exacts, et l'import BPMN les lit : un fichier exporté se réimporte sans perte. Le dessin (`BPMNDiagram`) est calculé à la manière des outils BPMN : couloirs en bandes horizontales, une colonne de 170 px par niveau (`computeRanks`), les étapes d'un même niveau et d'un même couloir l'une sous l'autre ; tâches 110 × 80, événements 36 × 36, passerelles 50 × 50. Les flèches sont à angles droits : à droite dans un même couloir ; une passerelle part par le haut ou le bas vers un autre couloir (un côté par flèche) ; une flèche qui saute des colonnes tourne juste avant l'arrivée ; un retour en arrière passe sous les formes. Le libellé de chaque branche (`BPMNLabel`) est placé juste après le départ. Vérifié en ouvrant les fichiers exportés dans bpmn-js (le moteur de bpmn.io et de Camunda Modeler) : aucun avertissement. Tests (`__tests__/bpmn.test.ts`) : aller-retour sans perte de l'exemple fictif, de `demande-achat.bpmn` et d'un process sans acteur ou à moitié attribué ; XML bien formé ; nombre de couloirs, d'éléments et de formes dessinées ; caractères spéciaux.
- **JSON** : `processToJson` (`src/import/json.ts`), au format que l'import relit.

![Export BPMN : le choix « BPMN 2.0 », puis le fichier exporté ouvert dans bpmn.io](captures/etape-31-export-bpmn.png)

<details>
<summary>Détail</summary>

`exportFileName` tire le nom du fichier du nom du process (« Gestion d’un incident » → `gestion-d-un-incident.pdf`). `src/utils/share-file.ts` écrit le fichier dans le cache de l'app (`Paths.cache`), puis appelle `Sharing.shareAsync`. Sur iOS, on ne passe pas de type MIME : il ajouterait une seconde extension (`.drawio.xml`). Sur le web, `share-file.web.ts` télécharge le fichier, et le PDF s'ouvre dans une fenêtre d'impression (« Enregistrer en PDF »). Neuf tests couvrent l'aller-retour draw.io (avec et sans couloirs, caractères spéciaux), les couleurs, le contenu du PDF, le nom du fichier et le JSON.

**Anonymiser.** La case « Anonymiser les noms » passe le process par `anonymizeProcess` avant l'export : le fichier et son nom ne gardent ni les acteurs ni les mots masqués, et le process enregistré ne change pas. Le même choix existe à l'import, sous l'aperçu : le process gardé est alors l'anonymisé, nom compris. Un test d'écran (`export-anonyme-ecran.test.tsx`) partage un JSON anonymisé et vérifie qu'aucun acteur ni mot masqué n'y reste.

**Accessibilité.** Les formats sont des boutons radio, les cases « Colorer » et « Anonymiser » sont des cases à cocher qui annoncent leur état, et une erreur de partage s'affiche dans un encadré annoncé (`alert`).

![Export du schéma : choix du format, puis le PDF obtenu](captures/etape-6b-export.png)

![Le résumé « En bref » en tête du PDF](captures/etape-35-en-bref.png)

![Anonymiser : à l'import, le process importé, puis à l'export](captures/etape-26-anonymisation.png)

</details>

**Fiche Catalog Builder d'un formulaire** (`catalog-builder-sheet.ts`, ligne « Fiche Catalog Builder » de la feuille « Plus » de `src/app/formulaire.tsx`). Le Catalog Builder de ServiceNow, un outil de tickets parmi d'autres, n'a pas d'import : on y construit le formulaire à la main. `formToBuilderSheet(form, { date })` écrit, en Markdown, une fiche qui suit ses écrans dans l'ordre, avec leurs libellés anglais : 0 Avant de commencer (update set au nom de l'item), 1 Template (déduit du type de ticket par `builderTemplate` : « Request » → Standard Catalog Item, « Incident » → Incident Record Producer, « Case » → Case Record Producer, sinon « à choisir »), 2 Details (Description : la description longue « Item Details », sinon la courte), 3 Destination (table attendue), 4 Location (catalogues et catégories), 5 Questions (une fiche par question : type et sous-type du Builder, Question label, Name, Mandatory, Annotation pour l'aide, Example text, choix un par ligne), 6 UI Policy, 7 Settings (« Hide attachment button » à décider : le template n'en dit rien), 8 Access (Available for, Not available for), puis les contrôles avant de soumettre et les points à vérifier. Un catalogue ou un « Available for » manquant est écrit « à renseigner » et ajouté aux points à vérifier. Release viendra plus tard. `BUILDER_TYPES` ne contient que les types relevés sur le Builder (texte court et long, menu déroulant, pièce jointe, texte mis en forme et texte d'information) ; les autres sont marqués « à relever » et regroupés, par format, dans les points à vérifier. `variableName` tire un nom technique de l'intitulé (sans accents, mots reliés par « _ », 40 caractères au plus, coupé à la fin d'un mot), rendu unique (`nom_2`). `uiPolicies` fait une règle par ensemble de conditions : les questions affichées sous les mêmes conditions sont les actions d'une même règle (Visible = True). La fiche rappelle les pièges du Builder : « -- None -- » sans valeur par défaut pour un menu, ne pas cocher Hidden sur une question conditionnelle, enregistrer chaque action. Tests (`__tests__/catalog-builder-sheet.test.ts`) : l'exemple fictif `template-formulaire.xlsx` (ordre des parties, 21 fiches, 7 règles regroupées, conditions et actions), Location et Access repris du template, noms en double, texte d'information, type de ticket inconnu, catalogue et accès manquants, retours à la ligne, nom du fichier (`builderSheetFileName` : « fiche-catalog-builder-demande-sur-un-dossier.md »).

Sur l'écran du formulaire, la ligne « Fiche Catalog Builder » de la feuille « Plus » (« Exporter la fiche à suivre (PDF) ») écrit la fiche à partir du formulaire affiché (corrections et anonymisation comprises) et la passe à `sharePdf` : feuille de partage sur le téléphone, page imprimable dans un nouvel onglet sur le web. Le lien « Ou en texte (.md) » sous la ligne passe la même fiche à `shareTextFile` (`text/markdown`, téléchargement sur le web). Le PDF vient de `formToBuilderSheetHtml` (`catalog-builder-pdf.ts`) : `builderSheetMarkdownToHtml` met en page le Markdown de la fiche (titres, listes, sous-listes, cases à cocher, gras, code), sans autre source, si bien que les deux formats disent toujours la même chose. Chaque valeur d'une ligne « **Libellé** : valeur » et chaque élément de sous-liste (choix, conditions, actions) est seul dans un encadré à police fixe, pour qu'un double ou triple clic le copie sans déborder ; « à renseigner », « à relever »… ne sont pas encadrés. Tests (`__tests__/catalog-builder-pdf.test.ts`) : encadrés, choix, cases, HTML échappé, fiche d'exemple complète (11 parties, 28 sous-titres, aucune marque Markdown restante). Une erreur s'affiche sous la carte du haut. Les textes fixes de la fiche sont en français, quelle que soit la langue de l'app ; seule la ligne est traduite. Test d'écran (`formulaire-ecran.test.tsx`) : la ligne exporte le PDF, le lien le fichier texte.

![La feuille « Plus » avec « Fiche Catalog Builder » et son lien « Ou en texte (.md) », puis la première page du PDF : chaque valeur à copier dans son encadré (étape 64)](captures/etape-64-fiche-pdf.png)

![L'écran du formulaire : la carte du haut avec ses pastilles et les boutons Modifier, Partager et Plus, puis la feuille « Plus » (étape 62)](captures/etape-62-formulaire-plus.png)

![La pastille « 1 point à vérifier », puis la feuille « Plus » avec le point déplié et « Après l'envoi » replié (étape 63)](captures/etape-63-formulaire-points-a-verifier.png)

## 5. Suivre une vraie demande

La simulation rejoue un process sur le papier ; le suivi accompagne une vraie demande, avec des échéances en jours ouvrés et des rappels programmés par le téléphone lui-même.

### Suivi en vrai (`src/tracking/`, `src/app/suivi/[id].tsx`)

La simulation rejoue un process sur le papier ; le suivi accompagne une **vraie demande** : chaque étape a une échéance réelle, calculée en jours ouvrés.

**Calendrier** (`calendar.ts`, TypeScript pur, testé). Jours ouvrés français : du lundi au vendredi, sans les onze jours fériés de métropole. Pâques est calculé chaque année (`easterSunday`, méthode de Meeus) ; le lundi de Pâques, l'Ascension (Pâques + 39 jours) et le lundi de Pentecôte (+ 50) en découlent. Une journée de travail va de 9 h à 17 h : un délai de 0,5 jour ouvré fait 4 heures de travail. `addWorkingDays(début, jours)` avance dans ces heures seulement (1 jour ouvré commencé le vendredi à 14 h finit le lundi à 14 h ; commencé un samedi, il part du lundi 9 h). `workingDaysBetween` mesure le temps de travail écoulé entre deux moments, en jours ouvrés arrondis au dixième ; `workingMinutesBetween` donne la même mesure en minutes, sans arrondi (pour les chronos du mode Délais).

![Suivi en vrai : la section de la fiche, une demande en cours avec ses étapes passées, puis l'étape suivante](captures/etape-11b-suivi.png)

![Suivi en vrai avec des tâches en parallèle : deux étapes en cours, chacune avec son chrono OLA](captures/etape-51-suivi-branches.png)

![La facture est faite : « Tout est prêt » attend la branche du colis (mode sombre)](captures/etape-51-suivi-attente.png)

<details>
<summary>Détail</summary>

**Suivi** (`tracking.ts`, TypeScript pur, testé). Un suivi (`Tracking`) garde la demande (nom, début, fin) et la liste des étapes passées (`TrackedStep` : étape, lien emprunté, début, échéance, fin), en dates ISO. Comme le moteur de simulation, chaque fonction prend un suivi et en renvoie un nouveau :

- `startTracking` commence au premier départ du process ; l'échéance de l'étape vaut début + délai (`addWorkingDays`), absente si l'étape n'a pas de délai ;
- `completeStep` termine l'étape en cours (ou, avec des tâches en parallèle, celle d'indice `index` dans `steps`). S'il n'y a qu'une suite, la branche y passe ; à une décision, il faut choisir la branche (sans choix, rien ne bouge) ; sans suite, la branche s'arrête. La demande est close (`finishedAt`) quand plus aucune étape n'est en cours ;
- **tâches en parallèle** (`enterAll`) : entrer dans un partage « En parallèle » le passe aussitôt et commence toutes ses branches, chacune avec son échéance (OLA). `currentSteps` donne alors plusieurs étapes en cours. Une branche qui arrive à une jonction y est notée `waiting: true` (`waitingSteps`) ; quand la dernière arrive, les branches qui attendaient sont terminées et la suite commence. Les étapes « En parallèle » n'ont pas de délai et ne sont pas listées dans les étapes passées. Le SLA ne change pas : il court sur toute la demande. Sans étape « En parallèle », il n'y a jamais qu'une étape en cours, la dernière, comme avant (`currentStep` la donne toujours) ;
- `timingOf` dit où en est une étape : `late` (échéance dépassée, ou terminée après), `soon` (échéance dans moins d'une demi-journée de travail), `on-time`, ou `none` (pas de délai). `timingBadge` (`format.ts`) en fait une pastille : « À l'heure », « Échéance proche », « En retard de 0,4 jour ouvré », « Terminée avec 0,5 jour ouvré de retard ».

**Stockage** (`src/data/tracking-store.ts`). Les suivis sont gardés sur le téléphone (`localStorage`, clé `simuflow.suivis`), pas sur le serveur : ce sont les rappels de ce téléphone. `useTrackings(processId)` les donne en cours d'abord, puis du plus récent au plus ancien.

**Écrans.** Sur la fiche d'un process, la section « Suivi en vrai » liste ses demandes (étape en cours, échéance, pastille) et propose « Suivre une demande », qui en commence une (nommée « Demande du 31 oct. à 15:42 ») et ouvre son écran. L'écran de suivi (`/suivi/[id]`) montre l'étape en cours (acteur, échéance, pastille) avec « Étape terminée », ou un bouton par branche à une décision (« oui → Faire viser »), puis les étapes passées, la plus récente en haut, chacune avec sa date de fin et sa pastille. Une demande close affiche sa durée totale en jours ouvrés. « Arrêter ce suivi » le retire, après confirmation. Les échéances sont relues chaque minute. L'écran cherche le suivi et son process dans les listes renvoyées par `useTrackings` et `useImportedProcesses` (et non avec `getTracking` ou `getProcess` seuls, que le React Compiler laisserait sur l'ancienne version).

**Refonte R14.** L'étape en cours est une grande carte sans bordure : pastille « Étape en cours » et « 3 étapes faites », titre en grand, acteur et échéance avec une icône, pastille de délai ; à une décision, un bouton secondaire par branche. Les étapes passées forment une frise : une pastille cochée par étape, reliées par un trait. Une demande close a une coche verte. Même refonte pour les autres écrans secondaires : alertes (icône dans une tuile teintée selon le type), partage, validation, lien acteur, formulaire et export (cartes sans bordure aux coins de 22, champs de 50 points, formats d'export en tuiles entourées une fois choisies). Le comportement ne change pas.

![Écrans secondaires (refonte R14) : le suivi d'une demande et l'export](captures/etape-r14-ecrans.png)

<details>
<summary>Tests</summary>

Tests : 6 sur le calendrier (Pâques, jours fériés mobiles, week-end, jour férié, demi-journées, temps écoulé), 4 sur le suivi (départ et échéance, avance et branche, fin, état d'une étape), 2 sur les pastilles.

</details>

</details>

### Mode Délais (SLA / OLA) (`src/domain/delays.ts`, `src/tracking/delays.ts`)

Deux délais, en jours ouvrés : l'**OLA** d'une étape (le délai de son équipe, `Step.duration`) et le **SLA** du process (le délai promis au client, `Process.sla`, facultatif). Le SLA est gardé dans la colonne `content` (JSON) de la table `processes`, à côté des étapes et des liens (`src/backend/process-row.ts`) : **aucun script SQL à lancer**.

**Règles** (`src/domain/delays.ts`, TypeScript pur, testé). `delayLevel(consommé, prévu)` rend `ok` (vert), `warning` (orange, à partir de `WARNING_RATIO` = 75 % du délai) ou `late` (rouge, délai dépassé) ; `delayRatio` donne la part consommée entre 0 et 1 ; `slaOf`, `hasDelays` et `setSla` lisent, testent et changent le SLA.

**Lecture à l'import.** Workflow SLA / OLA (`src/import/tableau/modeles/parcours.ts`) : chaque situation reçoit son SLA (`Process.sla`) et chaque task son OLA (`duration`, déjà lu avant). Tableau simple (`modeles/simple.ts`) : une colonne « OLA » vaut une colonne « Délai » (`src/scan/table.ts`), et `sheetSla` cherche dans l'onglet une cellule « SLA : 5 JO », ou « SLA » suivi de « 5 JO » dans la cellule d'à côté. Texte (`src/import/texte.ts`) : une ligne qui commence par « SLA » donne le SLA et n'est pas une étape. `slaFromText` (`src/import/text.ts`) lit « SLA : 6 JO », « SLA client 4,5 jours ouvrés », « SLA = 3 », mais pas « SLA 95 % ». JSON : champ `sla`. BPMN : attribut `simuflow:sla` sur `<bpmn:process>`, écrit à l'export et relu à l'import.

**Chronos d'une demande suivie** (`src/tracking/delays.ts`, TypeScript pur, testé). Au départ, `startTracking` garde le SLA du process et son échéance (`Tracking.sla`, `Tracking.slaDueAt`) : changer le process ensuite ne déplace pas l'échéance d'une demande en cours. `clockOf(début, échéance, maintenant, fin?)` rend un `DelayClock` : niveau, jours ouvrés restants (négatifs = retard), part consommée, délai prévu, arrêté ou non, en minutes de travail exactes (`workingMinutesBetween`). `slaClock` et `olaClock` l'appliquent au SLA de la demande et à l'OLA d'une étape ; `splitWorkingTime` découpe un temps en jours de 8 h, heures et minutes (« 1 j 4 h », « 3 h 05 », « 12 min »). `delayReport` fait le bilan d'une demande close : SLA tenu ou non (temps passé, avance ou retard), OLA tenus sur le nombre d'étapes qui en ont, et les étapes en retard.

**Écrans.**

- **Suivi** (`src/app/suivi/[id].tsx`) : la carte du chrono SLA en haut, celle de l'OLA dans l'étape en cours (une carte et un chrono par branche avec des tâches en parallèle, sous « 2 étapes en cours en même temps », et « « Tout est prêt » attend les autres branches » sous les cartes) (`DelayMeter`, `src/components/delay-meter.tsx` : titre, temps restant ou retard en grand, pastille « Dans les temps », « Bientôt dépassé » ou « Dépassé », barre de progression, échéance). L'icône clignote doucement une fois le délai dépassé, sauf avec « Réduire les animations ». L'heure est relue toutes les 15 secondes. Une demande close affiche le « Bilan des délais ».
- **Fiche** (`src/app/process/[id].tsx`) : la section « Délais (SLA / OLA) » donne le SLA, le chemin le plus long en additionnant les OLA (chemin critique de `overviewOf`), le nombre d'étapes avec un OLA, et dit si le chemin le plus long tient dans le SLA (la section est orange sinon).
- **Éditeur** : le champ « SLA client » ; **simulation** : la barre du SLA (voir ces écrans).
- **Rappels** : « SLA bientôt dépassé » puis « SLA dépassé » (voir « Notifications »).

Les exemples « Demande d'accès » (SLA 3 JO, tenu par tous les chemins) et « Gestion d'un incident » (SLA 4 JO, dépassé par le chemin le plus long, 5 JO) le montrent sans rien importer.

![Mode Délais pendant un suivi : le chrono du SLA en orange et celui de l'OLA en vert, puis le bilan d'une demande terminée](captures/etape-35-delais-suivi.png)

![Simulation : la barre du SLA pendant le parcours, puis un chemin qui dépasse le SLA](captures/etape-35-delais-simulation.png)

![La section Délais de la fiche, et le champ SLA client dans l'éditeur](captures/etape-35-delais-editeur.png)

<details>
<summary>Tests</summary>

Tests : 4 sur les règles (`src/domain/__tests__/delays.test.ts` : niveaux, part consommée, SLA ajouté et retiré, OLA sans SLA), 7 sur les chronos, les rappels et le bilan (`src/tracking/__tests__/delays.test.ts`), 5 sur la lecture du SLA à l'import (`src/import/__tests__/sla.test.ts` : texte, classeur SLA / OLA, tableau simple, texte libre, aller-retour JSON et BPMN).

</details>

### Notifications (`src/notifications/`)

Des **notifications locales** : le téléphone les programme et les affiche lui-même, sans serveur, avec `expo-notifications`. Elles servent aux rappels d'échéance des demandes suivies en vrai (voir « Suivi en vrai »). Pas de notification « push » envoyée par un serveur : sur iPhone, il faudrait un compte Apple Developer payant. Le plugin est donc configuré sans elles.

- **Configuration** (`app.json`, plugin `expo-notifications`) : `enableRemoteNotifications: false`, ce qui évite l'autorisation « Push Notifications » qu'un compte Apple gratuit ne peut pas signer. Sur Android, `icon` (l'icône monochrome de l'app) et `color` (#007ec5) pour la barre d'état. Après ce changement : `npx expo prebuild --clean --platform ios`, puis recompiler.
- **Au démarrage** (`configureNotifications`, appelé dans `src/app/_layout.tsx`) : `setNotificationHandler` affiche aussi les notifications quand l'app est ouverte (bannière, liste, son). Sur Android, un canal « Échéances des process » (`echeances`, importance haute) que l'utilisateur peut régler dans les réglages du téléphone.
- **Autorisation** : `getNotificationPermission` la lit sans rien demander, `requestNotificationPermission` affiche la fenêtre du système (une seule fois). Les deux rendent `granted`, `denied` (refusée pour de bon) ou `undetermined` (pas encore demandée). Une autorisation « provisoire » d'iOS compte comme accordée.
- **Notification d'essai** (`sendTestNotification`) : programmée 5 secondes plus tard (`TIME_INTERVAL`), le temps de verrouiller le téléphone.
- **Web** : `notifications.web.ts` répond `unavailable` ; les Réglages le disent.

![Profil : la section Notifications, notification d'essai envoyée (clair) et mode sombre](captures/etape-11a-notifications.png)

<details>
<summary>Détail</summary>

**Rappels d'échéance** (`src/tracking/reminders.ts`, TypeScript pur, testé). Pour l'étape en cours de chaque demande suivie qui a une échéance, `remindersFor` prévoit deux rappels : le jour de l'échéance à 9 h (« Aujourd'hui : Commander », « Demande du 31 oct. · échéance à 14:00. »), puis à l'échéance (« En retard : Commander »). Un rappel déjà passé n'est pas prévu. Chaque rappel a un identifiant stable (suivi, rang de l'étape, « jour » ou « retard »). Si la demande a un SLA (mode Délais), deux rappels de plus pour toute la demande : « SLA bientôt dépassé » quand les trois quarts du SLA sont consommés (`warningMoment`), puis « SLA dépassé » à son échéance (identifiants `…-sla-bientot` et `…-sla-depasse`). `allReminders` les réunit pour toutes les demandes en cours dont le process existe encore. Quatre tests, plus un sur les rappels du SLA (`delays.test.ts`).

**Programmation** (`useDeadlineReminders`, `src/notifications/use-deadline-reminders.ts`, appelé dans `src/app/_layout.tsx`). À chaque changement d'une demande suivie (étape terminée, suivi commencé ou arrêté), d'un process ou du réglage « Rappels d'échéance », `scheduleReminders` retire les rappels programmés (reconnus à `data.kind = 'echeance'`, les autres notifications restent) et programme les nouveaux à leur date (`SchedulableTriggerInputTypes.DATE`, canal Android « Échéances »). Rappels coupés dans les Réglages : aucun. L'autorisation est demandée au premier rappel à programmer, si elle ne l'a jamais été. Toucher un rappel ouvre l'écran de suivi de la demande (`useLastNotificationResponse`, aussi quand le rappel lance l'app).

**Réglages, groupe « Notifications ».** Un interrupteur « Rappels d'échéance », activé par défaut et gardé sur le téléphone (`settings.ts`, `localStorage`). L'activer demande l'autorisation si elle n'a jamais été demandée ; le couper retire les notifications programmées (`cancelAllScheduledNotificationsAsync`). Quand tout est accordé, « Envoyer une notification d'essai ». Une phrase dit l'état : autorisation refusée (avec « Ouvrir les réglages »), à demander, notification envoyée. L'autorisation est relue au retour dans l'app (`AppState`), si l'utilisateur l'a changée dans les réglages.

</details>

## 6. Données et backend

Les données vivent d'abord sur le téléphone. Connecté, le compte en garde une copie sur Supabase, synchronisée dans les deux sens.

### Process importés enregistrés sur le téléphone

`src/data/process-store.ts` garde la liste des process importés dans un petit magasin lu avec `useSyncExternalStore`, et l'enregistre à chaque changement (ajout, suppression) :

- sur iOS et Android, dans le fichier `process-importes.json` du dossier Documents de l'app (`src/data/saved-file.ts`, avec `File` et `Paths.document` d'`expo-file-system`). Le système ne vide pas ce dossier ; le fichier disparaît seulement si l'app est désinstallée ;
- sur le web, dans le stockage local du navigateur (`saved-file.web.ts`).

Le fichier contient `{ "format": "simuflow-imports", "version": 2, "entries": [...] }` : chaque entrée est un process, avec son identifiant sur le serveur (`cloudId`) une fois envoyé, et une marque `deleted` tant que sa suppression n'est pas faite sur le serveur. Un fichier de la version 1 (`processes`, une simple liste) est encore relu. Il est relu au démarrage de l'app : un fichier abîmé ou d'un autre format donne une liste vide, et une entrée qui n'a pas la forme d'un process est ignorée (`parseSaved`). Si l'écriture échoue, l'app continue et le signale dans la console.

Un process importé a un bouton « Supprimer ce process » en bas de son détail. Il demande une confirmation (`confirmAction` : `Alert` sur téléphone, `window.confirm` sur le web, qui précise « et de votre compte » si le process est sur le serveur), retire le process de la liste et du fichier, puis revient à la liste. Les process d'exemple n'ont pas ce bouton.

![Process importé relu après redémarrage, en tête de liste, et son bouton Supprimer en clair et en sombre](captures/etape-5c-garder.png)

### Synchronisation avec le serveur (`src/data/sync.ts`, `src/data/cloud-sync.ts`)

Connecté, les process importés sont aussi enregistrés sur le compte (table `processes`, étape 7) : on les retrouve sur un autre téléphone. Les projets passent juste avant, à chaque tour (voir [Projets](#projets-srcdataproject-storets-srcappprojet)).

**Le principe** (`syncEntries`, sans dépendance, testé avec un faux serveur). Une synchronisation lit les process du compte, puis :

1. supprime sur le serveur ceux retirés du téléphone (`deleted`) ;
2. envoie ceux qui n'y sont pas encore (pas de `cloudId`) ;
3. envoie les modifications faites sur le téléphone (`modified`, posé par l'éditeur) avec `updateCloudProcess` ;
4. reprend la version du serveur des autres, modifiés peut-être depuis un autre appareil ;
5. retire du téléphone ceux supprimés depuis un autre appareil (un `cloudId` absent du serveur) ;
6. ajoute ceux créés ailleurs (leur identifiant sur le téléphone est celui du serveur).

![Synchronisation : un process venu du compte dans la liste, le Profil synchronisé, hors connexion, le mode sombre](captures/etape-8-synchro.png)

<details>
<summary>Détail</summary>

Un process envoyé garde son identifiant local : un écran ouvert pendant l'envoi ne le perd pas.

**Modifié à deux endroits** (le téléphone hors connexion, puis la version web avant qu'il se synchronise). Chaque entrée garde `base`, la dernière version connue du serveur (envoyée ou reçue). À la synchronisation suivante, si le process est marqué `modified` et que la version du serveur n'est plus la base (`sameProcess` : nom, source, étapes, liens, SLA, projet), `syncEntries` fait une fusion à trois versions (`mergeProcess`, `src/domain/merge.ts`), comme Git : étapes et liens comparés un par un par leur identifiant, ainsi que le nom, la source, le SLA et le projet. Un élément changé d'un seul côté (ajouté, modifié ou supprimé) prend ce changement ; changé de la même façon des deux côtés, il est gardé. Le résultat est envoyé, et l'ordre est celui du serveur, suivi des étapes ajoutées sur le téléphone. Si un même élément a changé différemment des deux côtés (deux titres pour la même étape, ou une étape modifiée d'un côté et supprimée de l'autre), l'app ne devine pas : la version du serveur reste, et celle du téléphone est envoyée comme un nouveau process, « <nom> (version de cet appareil) ». Le Profil le dit après « Process synchronisés à … ». Une entrée sans `base` (enregistrée avant cette version de l'app) garde l'ancienne règle une fois : la version du téléphone remplace celle du serveur. Les projets suivent la même idée, champ par champ (`mergeProject`, dans `syncProjects` de `src/data/project-sync.ts`, avec `base` dans chaque `ProjectEntry`) : un nom changé sur le téléphone et une description changée sur le web sont gardés tous les deux ; un même champ changé différemment des deux côtés garde la version du téléphone qui se synchronise (un projet n'a pas d'étapes, le dupliquer pour un nom n'aurait pas de sens). Limite : un process ou un projet modifié d'un côté et supprimé de l'autre suit toujours la suppression. Tests : `src/domain/__tests__/merge.test.ts` (modifications sur des étapes différentes, suppression d'un seul côté, ajout, conflit, même changement des deux côtés, projet, date) et `src/data/__tests__/sync.test.ts` (fusion envoyée, copie en cas de conflit, entrée sans base, rien d'envoyé si le serveur a déjà tout) ; pour les projets, `merge.test.ts` (fusion d'un projet) et `src/data/__tests__/project-sync.test.ts` (nom et description réunis, ma version en cas de conflit, rien d'envoyé sans différence).

**Changements pendant l'envoi.** Si l'on importe, modifie ou supprime pendant une synchronisation, `mergeAfterSync` garde ces changements par-dessus le résultat (un process supprimé pendant son envoi est marqué `deleted`), et une nouvelle synchronisation suit.

**Quand** (`useCloudSync`, appelé une fois dans `src/app/_layout.tsx`) : à la connexion, au retour de l'app au premier plan, quand le réseau revient (`addNetworkStateListener` d'`expo-network`), après chaque import, modification ou suppression, et avec « Synchroniser » dans le Profil. Une seule synchronisation tourne à la fois. Sans réseau, l'erreur est affichée dans le Profil et rien n'est perdu : les changements partent la fois suivante.

**Sans compte** (déconnexion, compte supprimé), les copies déjà envoyées sont retirées du téléphone : elles restent sur le serveur, et un autre compte connecté sur ce téléphone ne les voit pas. Les process jamais envoyés restent, et partiront sur le prochain compte connecté.

**Profil.** Sous l'adresse : « Process synchronisés à 18:29 », « Synchronisation… » ou « Hors connexion : vos process seront envoyés plus tard », avec le bouton « Synchroniser ». Après un conflit, la phrase ajoute « Modifié à deux endroits : votre version est gardée à part, « <nom> (version de cet appareil) » » (`copies` dans l'état `done` de `SyncStatus`).

<details>
<summary>Tests</summary>

**Tests.** Quatre tests pour l'état de la liste (`list-state.ts`), onze pour `sync.ts` (envoi, pas de double envoi, suppression, récupération et disparition depuis un autre appareil, serveur injoignable, changements pendant l'envoi) et trois pour le fichier (relecture de la version 1, marque « à supprimer » gardée au redémarrage, oubli immédiat d'un process jamais envoyé).

</details>

</details>

### Backend Supabase (`src/backend/`, `supabase/`)

Supabase fournit le backend : une base PostgreSQL, l'authentification et une API générée automatiquement à partir des tables. Le projet est hébergé dans la région West EU (Paris), sur l'offre gratuite.

**Réglages de sécurité choisis à la création du projet.**

- **Data API activée** : l'app lit et écrit les tables par l'API REST de Supabase, via `@supabase/supabase-js`.
- **Pas d'exposition automatique des nouvelles tables** : une table créée n'est pas accessible par l'API tant qu'on ne lui donne pas les droits explicitement (`grant`). Rien n'est ouvert par oubli.
- **Row Level Security automatique** : chaque nouvelle table a la RLS activée. Sans règle (`policy`), personne ne lit ni n'écrit rien ; les règles diront, par exemple, qu'un utilisateur ne voit que ses propres process.

**Clés.** `config.ts` contient l'adresse du projet et la clé **publishable** (`sb_publishable_…`). Elles sont publiques par conception : elles sont dans l'app installée, et n'ouvrent que ce que les règles RLS permettent. La clé secrète (`service_role`), qui passe outre ces règles, et le mot de passe de la base ne sont jamais dans l'app ni dans le dépôt.

**Client.** `client.ts` crée le client Supabase partagé. La session (le jeton de connexion) est gardée dans le trousseau chiffré du téléphone : `secure-session-storage.ts` branche `expo-secure-store` (Keychain sur iOS, clé du Keystore sur Android), avec `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` : lisible dès le premier déverrouillage du téléphone, jamais copiée vers un autre appareil. `createSessionStorage` (`session-storage.ts`, sans dépendance, cinq tests) fait le lien : une session laissée par une version précédente dans `localStorage` (base SQLite, non chiffrée) est déplacée dans le trousseau à la première lecture puis effacée, sans déconnecter personne ; la déconnexion efface les deux emplacements. Sur le web, `secure-session-storage.web.ts` garde la session dans le `localStorage` du navigateur. `localStorage` reste fourni sur iOS et Android par `expo-sqlite/localStorage/install` (`local-storage.ts`, version web vide `local-storage.web.ts`) pour les réglages et les demandes suivies. Le plugin `expo-secure-store` est déclaré dans `app.json` avec `faceIDPermission: false` : l'app n'utilise pas Face ID et ne demande donc pas cette autorisation. Le jeton expire au bout d'une heure ; le client le renouvelle tant que l'app est au premier plan (`startAutoRefresh` / `stopAutoRefresh` selon `AppState`). `react-native-url-polyfill` complète l'objet `URL` de React Native, dont le client a besoin. `expo-sqlite` et `expo-secure-store` étant des modules natifs, l'app compilée par Xcode doit être recompilée (`npx expo prebuild --clean --platform ios`, puis `npm run ios:iphone`).

**Test du serveur.** `checkServer()` (`health.ts`) interroge `/auth/v1/health` avec la clé publique et renvoie `ok`, `error` (le serveur répond mal) ou `unreachable` (pas de réseau, serveur en pause ou plus de 8 secondes). Les Réglages l'affichent en bas du groupe « À propos » (toucher l'état réessaie), en cas d'échec. Quatre tests couvrent l'adresse appelée, la clé envoyée, l'erreur et l'absence de réseau.

![Profil : le serveur joignable (clair), puis injoignable (sombre)](captures/etape-7a-serveur.png)

#### Compte : connexion, création, déconnexion (`auth.ts`, `src/app/connexion.tsx`)

Supabase Auth, par adresse e-mail et mot de passe.

- **Actions.** `signIn`, `signUp` et `signOut` appellent `supabase.auth` et renvoient `{ ok: true }` ou `{ ok: false, message }`, le message étant déjà en français. Après une création de compte sans session (confirmation par e-mail activée sur Supabase), `needsConfirmation` est vrai et l'écran dit d'ouvrir le lien reçu. Si l'adresse a déjà un compte et que la confirmation est active, Supabase ne renvoie pas d'erreur, pour ne pas révéler qui est inscrit, mais un compte sans identité : `signUp` le détecte et répond « Un compte existe déjà ».
- **Messages** (`auth-messages.ts`, sans dépendance, testé). `checkCredentials` vérifie les champs avant l'envoi : adresse présente et bien formée, mot de passe présent, à la création, la règle du mot de passe (`passwordProblem` : au moins 8 caractères, une minuscule, une majuscule, un chiffre et un symbole de la liste de Supabase ; le message dit ce qui manque). Ce sont les réglages du projet Supabase (« Minimum password length » : 8, « Password requirements » : minuscules, majuscules, chiffres et symboles), qui les vérifie aussi ; `passwordRule()` est la phrase affichée sous le champ. À la connexion, aucune règle : un ancien compte de 6 caractères peut toujours se connecter. `checkNewPassword` (mot de passe oublié) applique la même règle. `authErrorMessage` traduit les codes d'erreur de Supabase (`invalid_credentials`, `user_already_exists`, `weak_password`, limites d'envoi…) ; une coupure réseau donne « Serveur injoignable » ; tout autre cas un message générique, jamais le texte brut du serveur. Ces messages sont dans la langue de l'app (`getT().auth`, voir « Langue de l'app »).
  ![Création de compte : l'app dit ce qui manque au mot de passe](captures/etape-14c-mot-de-passe.png)
- **Session** (`session-store.ts`). `createSessionStore(auth)` garde la session en mémoire et prévient les écrans quand elle change (`onAuthStateChange`). Il ne contacte Supabase qu'au premier écran abonné. `undefined` veut dire « pas encore lu », `null` « personne n'est connecté ». `useSession()` (`auth.ts`) le branche sur React avec `useSyncExternalStore`. Le magasin reçoit `auth` en paramètre : les tests lui donnent un faux client.
- **Écran Connexion** (refonte R5, plein écran, sans barre du haut). En haut, `LaunchIllustration` (`src/components/launch-illustration.tsx`, purement décorative, cachée aux lecteurs d'écran) : sur le fond teinté de la palette, le chemin en S du logo se trace (pointillé `strokeDashoffset` animé par Reanimated, 1,4 s), puis quatre étapes de process (Départ, Qualifier, une décision, Valider · 2 JO, une fin cochée) apparaissent l'une après l'autre (`FadeInDown`). Le dessin fait 390 points de large, centré : plus étroit, l'écran coupe les bords ; `top` le descend sous la barre d'état. Le logo et « SimuFlow » sont posés dessus. En bas, une feuille arrondie : « Connectez-vous » (ou « Créez votre compte »), adresse, mot de passe avec un œil pour l'afficher ou le masquer, « Mot de passe oublié ? », le bouton principal, puis « Pourquoi un compte ? », qui ouvre l'explication dans la feuille d'aide des boutons « ? » (`HelpSheet`), et en bas « Pas encore de compte ? Créer un compte ». Au premier lancement seulement, « ou » puis « Continuer sans compte » ; ouvert depuis l'app (Profil, partage…), une croix en haut à droite le ferme. Le clavier propose l'adresse et les mots de passe enregistrés (`textContentType`, `autoComplete`), « Suivant » passe au mot de passe et « OK » envoie. Une erreur est annoncée par VoiceOver et TalkBack (`accessibilityRole="alert"`). Une fois connecté, l'écran se ferme (ou mène à la présentation au premier lancement). Avec « Réduire les animations », le dessin est affiché d'un coup.

  ![Lancement et connexion (refonte R5) : clair, sombre, et « Pourquoi un compte ? »](captures/etape-r5-connexion.png)
- **Mot de passe oublié** (`requestPasswordReset`, `openRecoveryLink`, `updatePassword` ; `src/components/reset-password-form.tsx`, `src/app/nouveau-mot-de-passe.tsx`). Sous le mot de passe, « Mot de passe oublié ? » demande l'adresse. `resetPasswordForEmail(adresse, { redirectTo })` fait envoyer par Supabase l'e-mail par défaut, avec un lien. La réponse est la même que l'adresse ait un compte ou non (« Si un compte existe… »). Le lien passe par Supabase, qui le vérifie, puis rouvre l'app sur `redirectTo` : sur le téléphone `Linking.createURL('nouveau-mot-de-passe')`, soit `simuflow://nouveau-mot-de-passe#access_token=…&refresh_token=…&type=recovery` ; sur le web `recoveryWebUrl` (`auth-messages.ts`), qui ajoute le `baseUrl` d'app.json à l'adresse du site, soit `https://mloick.github.io/SIMUFLOW/app/nouveau-mot-de-passe#…` (`Linking.createURL` ignore ce sous-dossier sur le web et menait à une page 404 de GitHub Pages). L'écran « Nouveau mot de passe » lit cette adresse (`useLinkingURL`), `parseRecoveryLink` en tire la session (ou l'erreur `otp_expired` d'un lien expiré ou déjà servi), `setSession` l'ouvre, puis `updateUser({ password })` enregistre le nouveau mot de passe : on reste connecté. Le lien doit être ouvert sur le téléphone où l'app est installée ; il est valable une heure. **Réglage Supabase** : Authentication > URL Configuration > Redirect URLs doit contenir `simuflow://**`, sinon le lien renvoie vers l'adresse du site (Site URL) au lieu de l'app. Un code à taper dans l'app serait plus souple (e-mail lu sur un autre appareil), mais il faut modifier le modèle d'e-mail, ce que Supabase n'autorise qu'avec un serveur d'e-mails personnel (SMTP). Avec le serveur intégré (offre gratuite), les envois sont limités à quelques-uns par heure.

  ![Mot de passe oublié : l'adresse, l'e-mail envoyé, le nouveau mot de passe, la confirmation, puis un lien expiré](captures/etape-13a-mot-de-passe-oublie.png)
- **Profil.** Section « Compte » : pendant la lecture, un indicateur ; sans compte, un lien « Se connecter ou créer un compte » ; connecté, les initiales (pastille de 48 points, texte limité à ×1,4 pour qu'il y tienne), l'adresse et « Se déconnecter ».
- **Tests.** Dix-sept tests : vérification des champs (dont le nouveau mot de passe, la lecture du lien « Mot de passe oublié » et son adresse sur le web), traduction des erreurs, et la session (lecture au démarrage, connexion puis déconnexion, pas de retour en arrière si la connexion arrive avant la lecture).

#### Suppression du compte (`supabase/migrations/20261030170000_suppression_compte.sql`)

L'app ne peut pas effacer un compte elle-même : seul l'administrateur a le droit de toucher à `auth.users`, et sa clé secrète ne doit jamais être dans l'app. La fonction SQL `delete_my_account()` le fait à sa place :

- `security definer` : elle s'exécute avec les droits de son créateur (l'administrateur), pas ceux de l'appelant ;
- elle n'efface que le compte qui l'appelle (`auth.uid()`), et refuse si personne n'est connecté ;
- `search_path = ''` : chaque nom est écrit en entier (`auth.users`), on ne peut pas lui faire utiliser une autre table du même nom ;
- seul le rôle `authenticated` peut l'appeler (`revoke` pour `public` et `anon`, puis `grant`) ;
- les process du compte partent avec lui (`on delete cascade` de la table `processes`).

<details>
<summary>Tests</summary>

**Test** (`supabase/tests/suppression_compte.sql`) : sans connexion, l'appel est refusé ; un compte connecté ne peut toujours pas effacer `auth.users` directement ; quand A supprime son compte, A et ses process disparaissent, B et son process restent. Lancé avec PostgreSQL 16 : tout passe, et si la fonction efface tous les comptes au lieu du seul appelant, le test échoue bien.

</details>

**Côté app.** `deleteAccount()` (`auth.ts`) appelle la fonction (`supabase.rpc('delete_my_account')`), puis efface la session du téléphone (`signOut({ scope: 'local' })`, le compte n'existant plus sur le serveur). Dans le Profil, connecté, « Supprimer mon compte » ouvre un encadré rouge qui dit ce qui sera effacé ; seul « Supprimer » dans cet encadré supprime. La confirmation est dans l'écran plutôt qu'une alerte système : elle est lue par VoiceOver et TalkBack (`accessibilityRole="alert"`). Les copies des process sur le téléphone disparaissent aussi (voir « Synchronisation avec le serveur »).

![Suppression du compte : le bouton, la confirmation, un échec réseau, le Profil après suppression, le mode sombre](captures/etape-7d-suppression.png)

![Connexion : l'écran vide, un mot de passe incorrect, la création de compte, le Profil connecté, le mode sombre](captures/etape-7c-connexion.png)

#### Table des règles de lecture (`supabase/migrations/20261031120000_regles_lecture.sql`)

Une ligne par compte : `owner_id` (clé, rempli avec le compte connecté, `on delete cascade`), `rules` (`jsonb`, une liste d'au plus 500 règles, au format de l'app) et `updated_at` (tenue à jour par le même déclencheur `set_updated_at` que les process : appliquer d'abord la migration des process). Mêmes règles de sécurité que les process : RLS, rien pour `anon`, et pour `authenticated` une règle par action limitée à `(select auth.uid()) = owner_id`. L'app lit la ligne (`getCloudRules`, une liste vide s'il n'y en a pas) et la remplace en entier (`saveCloudRules`, `upsert`) : `src/backend/reading-rules.ts`.

<details>
<summary>Tests</summary>

**Test** (`supabase/tests/regles_lecture_rls.sql`), même méthode que pour les process : A crée puis remplace sa ligne, ne peut ni écrire au nom de B, ni enregistrer autre chose qu'une liste, ni donner sa ligne à B ; B ne voit ni ne change rien ; sans connexion, refusé ; supprimer A supprime ses règles. Lancé avec PostgreSQL 16 : tout passe, et en remplaçant les règles par `using (true)`, le test échoue bien.

</details>

#### Table des formulaires gardés (`supabase/migrations/20261112230000_formulaires.sql`)

Même forme que la table des règles : une ligne par compte, `owner_id` (clé, `on delete cascade`), `forms` (`jsonb`, une liste d'au plus 200 formulaires et de 5 Mo au plus, au format de l'app : formulaire, fichier d'origine, workflow lié, dates) et `updated_at`. Mêmes règles de sécurité : RLS, rien pour `anon`, une règle par action limitée à `(select auth.uid()) = owner_id`. L'app lit la ligne (`getCloudForms`) et la remplace en entier (`saveCloudForms`, `upsert`) : `src/backend/saved-forms.ts`. **À coller dans Supabase** (SQL Editor) comme les autres migrations ; tant qu'elle n'y est pas, les formulaires restent sur le téléphone, sans erreur affichée.

![Mes formulaires dans Profil, avec la phrase qui dit où ils sont gardés](captures/etape-27-formulaires-compte.png)

<details>
<summary>Détail</summary>

**Synchronisation** (`syncSavedForms`, `reconcileForms`, `src/data/form-store.ts`, lancée par `cloud-sync.ts` après les règles). Le fichier du téléphone (version 2) garde, en plus des formulaires, `pending` (un changement pas encore envoyé) et `removed` (les formulaires déjà envoyés puis retirés ici). Chaque formulaire porte `updatedAt` (posé à chaque modification, toujours après la version modifiée) et `cloud` (déjà envoyé, propre au téléphone : pas envoyé au serveur). L'accord se fait formulaire par formulaire : présent des deux côtés, le plus récent gagne ; seulement sur le compte, il arrive, sauf s'il vient d'être retiré ici ; seulement sur le téléphone, il part s'il est nouveau, et disparaît s'il avait déjà été envoyé (retiré sur un autre appareil). La liste n'est renvoyée que si elle a changé. Sans compte, `forgetCloudForms` retire du téléphone les formulaires déjà envoyés et garde les autres.

<details>
<summary>Tests</summary>

**Tests.** `form-store.test.ts` : l'accord (chaque cas), puis un aller-retour avec un faux serveur (envoi, réception, modification qui repart, rien de renvoyé sans changement, retrait, déconnexion). `supabase/tests/formulaires_rls.sql`, même méthode que pour les règles, plus le refus de plus de 200 formulaires. Lancé avec PostgreSQL 16 : tout passe, et en remplaçant les règles par `using (true)`, le test échoue bien.

</details>

</details>

#### Table des profils (`supabase/migrations/20261116000000_profils.sql`)

Première brique du partage d'un process : pour inviter quelqu'un, il faudra le retrouver par son identifiant. Une ligne par compte : `id` (clé, le compte, `on delete cascade`), `first_name` et `last_name` (1 à 60 caractères), `username` (unique, `^[a-z0-9][a-z0-9._-]{2,29}$` : minuscules sans accent, chiffres, point, tiret, tiret bas), `role` (`chef_de_projet`, `collaborateur` ou vide : une mention déclarée, non vérifiée), `created_at`, `updated_at`. Mêmes règles de sécurité que les autres tables : RLS, rien pour `anon`, une règle par action limitée à `(select auth.uid()) = id`. Pour l'instant, personne ne lit le profil d'un autre compte ; la recherche par identifiant viendra avec le partage, par une fonction dédiée qui ne renverra que le strict nécessaire. **À coller dans Supabase** (SQL Editor) ; tant qu'elle n'y est pas, « Mon profil » affiche « Le serveur n'a pas encore la table des profils ».

**Dans l'app.** `src/domain/profile.ts` (pur) : `suggestUsername` (« Élodie Le Gall » → `elodie.le-gall`), `nextUsername` (`julie.martin` → `julie.martin2`), `usernameProblem` et `profileProblem` (mêmes règles que la base, messages dans la langue de l'app), `displayName`, `roleLabel`. `src/backend/profiles.ts` : `getMyProfile` et `saveMyProfile` (`upsert`), et `ProfileError` avec un message en français (identifiant déjà pris pour le code `23505`, table absente, valeur refusée). `src/data/profile-store.ts` : `useMyProfile` lit le profil une fois par compte et le garde en mémoire, `updateMyProfile` l'enregistre ; rien sans connexion. Dans le Profil, la section Compte a une ligne `ProfileRow` : « Compléter mon profil », ou le nom avec `@identifiant · Rôle`, qui ouvre la modale **Mon profil** (`src/app/mon-profil.tsx`, formulaire `src/components/profile-form.tsx`) : Prénom, Nom, Identifiant (proposé d'après le nom tant qu'il n'est pas modifié à la main), Fonction habituelle (boutons radio Chef de projet, Collaborateur, Ne pas préciser ; simple mention, le rôle de chef se décide dans chaque projet), Enregistrer. Si l'identifiant est pris, le formulaire propose la variante suivante et le dit. Sans connexion, la modale invite à se connecter.

![Mon profil : l'identifiant proposé d'après le nom, puis un identifiant déjà pris et la variante proposée](captures/etape-38-mon-profil.png)

**Tests.** `src/domain/__tests__/profile.test.ts` (identifiant proposé, variante, règles). `supabase/tests/profils_rls.sql`, même méthode que pour les autres tables : A crée puis modifie son profil, ne peut ni écrire au nom de B, ni prendre un identifiant invalide, un prénom vide ou un rôle inconnu, ni donner son profil à B ; B ne voit ni ne change le profil de A et ne peut pas prendre son identifiant ; sans connexion, refusé ; supprimer A supprime son profil. Lancé avec PostgreSQL 16 : tout passe.

#### Partage d'un process (`supabase/migrations/20261117000000_partage.sql`)

Le propriétaire d'un process invite des membres (100 au plus) ; un membre lit le process, sans pouvoir le modifier ni le supprimer.

- **Table `process_members`** : `process_id` (le process, `on delete cascade`), `member_id` (le compte invité, `on delete cascade`), `actor` (l'acteur du schéma dont il s'occupe, facultatif), `invited_by`, `created_at` ; clé (`process_id`, `member_id`). RLS : le propriétaire voit les membres de ses process, un membre voit sa propre ligne ; seul le propriétaire change l'acteur d'un membre ; le propriétaire retire un membre, un membre peut se retirer. Pas d'`insert` direct : on invite par la fonction `invite_member`.
- **`is_process_owner` et `is_process_member`** : petites fonctions `security definer` utilisées par les règles. Elles lisent `processes` et `process_members` sans repasser par leurs règles, sinon les règles des deux tables s'appelleraient sans fin.
- **Lecture par les membres** : la règle « Lire les process partagés avec moi » s'ajoute à « Lire ses process » sur `processes` (les règles de lecture se cumulent). Modifier et supprimer restent réservés au propriétaire. Pour que la synchronisation ne prenne pas les process partagés pour les siens, `listCloudProcesses` (`src/backend/processes.ts`) ne lit plus que ceux dont le compte est propriétaire (`owner_id`).
- **`invite_member(process, qui, acteur)`** (`security definer`) : seulement pour le propriétaire du process ; `qui` est un identifiant (« julie.martin » ou « @julie.martin », cherché dans `profiles`) ou une adresse e-mail (cherchée dans `auth.users`, sans tenir compte des majuscules). Réinviter change l'acteur, sans doublon. Ne renvoie que le compte trouvé : son nom et son identifiant s'il a un profil. Erreurs : `42501` pas le propriétaire, `P0002` compte introuvable, `22023` s'inviter soi-même, `54000` plus de 100 membres. L'app ne lit jamais la liste des comptes ni leurs adresses.
- **`members_of(process)`** (`security definer`) : nom, identifiant et acteur de chaque membre (le profil d'un autre compte n'est pas lisible directement), pour le propriétaire et les membres du process seulement ; vide pour les autres.

**Dans l'app.** `src/backend/sharing.ts` : `listMembers`, `inviteMember`, `removeMember`, `memberName` (« Julie Martin », sinon `@julie.martin`, sinon « Membre sans profil ») et `SharingError` (message en français pour chaque code, et « script SQL à appliquer » si la fonction n'existe pas encore). La fiche d'un process importé a une section **Partage** avec « Partager avec les acteurs », qui ouvre la modale `src/app/partage/[id].tsx`. Elle demande d'abord d'être connecté, refuse les exemples, et attend que le process soit sur le compte (`useCloudId`, `src/data/process-store.ts`, avec « Synchroniser maintenant »). Puis `SharePanel` (`src/components/share-panel.tsx`) : « Qui inviter ? » (identifiant ou e-mail), « Pour l'acteur » (boutons radio : Aucun en particulier, puis les acteurs du schéma), Inviter, un message de réussite ou d'erreur annoncé, et la liste « Membres · N » (nom, `@identifiant · acteur`, Retirer avec confirmation).

![Partager : la liste des membres avec leur acteur, puis une invitation pour « Service B »](captures/etape-39-partage.png)

**Tests.** `supabase/tests/partage_rls.sql`, avec trois comptes (A propriétaire, B invité, C ni l'un ni l'autre) : A invite B par identifiant puis par e-mail (l'acteur change, sans doublon), ne peut ni inviter un compte inconnu, ni s'inviter, ni ajouter un membre sans la fonction ; B lit le process mais ne le modifie ni ne le supprime, voit les membres, n'invite personne et ne change pas son acteur ; C ne voit ni le process ni ses membres ; sans connexion, refusé ; B se retire et ne voit plus le process ; A invite C sans profil par son adresse, puis le retire ; supprimer le process supprime ses membres. Lancé avec PostgreSQL 16 : tout passe, ainsi que les tests des autres tables. Côté app : `src/backend/__tests__/sharing.test.ts` (messages, nom affiché) et le test d'écran `partage-ecran.test.tsx` (membres chargés, invitation refusée puis réussie pour un acteur).

#### Avis des membres (`supabase/migrations/20261118000000_avis.sql`)

Côté membre : voir les process partagés avec soi et donner son avis sur chaque étape. **À coller dans Supabase** après le script du partage.

- **`shared_with_me()`** (`security definer`) : les process dont le compte est membre (contenu, date, acteur confié) avec le nom et l'identifiant du propriétaire, dont le profil n'est pas lisible directement. Seulement pour `authenticated`.
- **Table `step_reviews`** : `process_id`, `member_id` (par défaut `auth.uid()`), `step_id` (l'identifiant de l'étape dans `content.steps`), `status` (`valide` ou `a_revoir`), `comment` (1 000 caractères au plus, obligatoire pour `a_revoir` : contrainte `check`), `updated_at` (trigger `set_updated_at`). Clé : `(process_id, member_id, step_id)`, un avis par étape et par membre. La clé étrangère `(process_id, member_id)` vers `process_members` (`on delete cascade`) fait qu'on ne peut donner un avis que sur un process dont on est membre, et que retirer un membre ou supprimer le process retire ses avis.
- **Règles** : lire ses avis, ou tous ceux d'un process dont on est propriétaire ; donner, changer et retirer seulement les siens, et seulement en restant membre. Les autres membres ne voient pas vos avis. Depuis `20261124000000_avis_sa_partie.sql`, on ne donne ou ne change un avis que sur une étape de sa partie (voir « Avis sur sa partie seulement »).

**Dans l'app.** `src/backend/shared.ts` : `listSharedWithMe` (process lu par `fromRow`, avec l'identifiant `partage-<id serveur>` sur le téléphone, pour ne jamais le confondre avec un process importé), `listMyReviews`, `saveReview` (`upsert` sur la clé), `removeReview`. `src/data/shared-store.ts` garde la liste dans `localStorage` (`simuflow.partages`) pour l'ouvrir sans réseau. Elle est relue à chaque synchronisation (`refreshShared`, à la fin de `syncNow` dans `cloud-sync.ts`) et oubliée à la déconnexion. `getProcess` (`process-store.ts`) cherche aussi dans cette liste, si bien que la fiche, la simulation et le suivi marchent tels quels. Ils ne sont pas `isImported` : ni Modifier, ni Supprimer, ni Partager.

- **Liste** (`src/app/(tabs)/index.tsx`) : section « Partagés avec moi · N » entre vos process et les exemples ; `ProcessCard` affiche « Partagé par Julie Martin » (prop `sharedBy`).
- **Fiche** (`src/app/process/[id].tsx`) : « Partagé par … · votre partie : Achats » sous le titre, et une section **Ma partie** qui ouvre `src/app/ma-partie/[id].tsx`.
- **Ma partie** : `ReviewPanel` (`src/components/review-panel.tsx`) charge vos avis, affiche le compte (« 1 validée · 0 à revoir · 1 à relire », puis « Merci : votre partie est relue »), le choix « Ma partie · N / Tout le process · N » (boutons radio), puis une carte par étape : numéro, titre, acteur et délai, pastille Validée ou À revoir, commentaire. « ✓ Valider » enregistre tout de suite ; « À revoir… » ouvre le choix du statut, le commentaire et « Enregistrer mon avis » ; « Changer mon avis » et « Retirer mon avis » ensuite. Un message d'erreur s'affiche dans la carte (`alert`). Dans « Tout le process », les étapes des autres acteurs sont en lecture seule (prop `readOnly` de `StepCard`, d'après `canReviewStep`) : la carte dit « Lecture seule », ou propose seulement « Retirer mon avis » pour un avis donné avant la règle ; une phrase au-dessus invite à expliquer un souci venu d'une étape d'avant dans le commentaire de sa propre étape.
- **Règles pures** (`src/domain/review.ts`) : `reviewableSteps` (sans départ ni fin), `myPartSteps` (étapes de l'acteur confié, sans tenir compte des majuscules ni des accents ; tout le process sans acteur), `reviewProgress`, `reviewProblem` (commentaire obligatoire pour « à revoir », 1 000 caractères au plus), `canReviewStep` (peut-on donner un avis sur cette étape : seulement sur sa partie ; sans acteur, ou si l'acteur n'a plus d'étape, sur tout le process ; jamais sur le départ ni la fin).

![Ma partie : le process partagé dans la liste, sa fiche, puis une étape validée et une étape à revoir avec son commentaire](captures/etape-40-ma-partie.png)

**Tests.** `supabase/tests/avis_rls.sql`, avec quatre comptes (A propriétaire, B et D membres, C ni l'un ni l'autre). B voit le process partagé, son acteur et le nom de A. Il donne puis change son avis. Il ne peut pas mettre « à revoir » sans commentaire, ni écrire au nom de D. D ne voit pas les avis de B et ne peut ni les changer ni les retirer. C ne voit rien et ne peut rien écrire. A lit tous les avis sans pouvoir les changer, et ses propres process ne sont pas « partagés avec lui ». Sans connexion, tout est refusé. Retirer B retire ses avis, et supprimer le process retire le reste. Lancé avec PostgreSQL 16 : tout passe, ainsi que les tests des autres tables. Côté app, trois fichiers de tests :
- `src/domain/__tests__/review.test.ts` : partie d'un acteur, avancement, commentaire obligatoire, avis seulement sur sa partie (`canReviewStep`) ;
- `src/backend/__tests__/shared.test.ts` : identifiant sur le téléphone, nom du propriétaire, process mal enregistré ;
- le test d'écran `ma-partie-ecran.test.tsx` : avis chargé, une étape validée, « à revoir » refusé sans commentaire puis enregistré, et dans « Tout le process » les étapes des autres en lecture seule, sans bouton.

#### Suivi de la validation (côté propriétaire)

Pas de nouveau script SQL : la règle « Lire ses avis, ou ceux sur ses process » de `step_reviews` donne déjà au propriétaire tous les avis de ses process, et `members_of` le nom et l'acteur de chaque membre.

- **Lecture** : `listProcessReviews` (`src/backend/sharing.ts`) lit les avis d'un process. `useValidationData` (`src/data/validation-data.ts`) lit ensemble les membres et les avis, avec un état chargement / erreur / prêt et `reload`.
- **Calcul** (pur, `src/domain/validation.ts`) : `validationOverview(process, members, reviews)` donne pour chaque membre sa partie (`myPartSteps`, ou tout le process si son acteur n'a plus d'étape), ses étapes validées et à revoir, et son état (`termine`, `en_cours`, `pas_commence`). Pour chaque étape : qui l'a validée, et qui l'a mise à revoir avec quel commentaire. Les avis d'un ancien membre sont ignorés. `fullyValidated` est vrai quand il y a au moins un membre, que tous ont fini et que rien n'est à revoir.
- **Fiche** (`src/app/process/[id].tsx`) : sous « Partager avec les acteurs », `ValidationCard` (`src/components/validation-card.tsx`) affiche `validationSummary` (« 2 membres sur 3 ont fini · 1 étape à revoir », ou « Process entièrement validé par les 3 membres. ») avec une pastille. La carte n'apparaît qu'une fois connecté, sur un process déjà sur le compte, et quand quelqu'un est invité.
- **Écran** `src/app/validation/[id].tsx`, réservé au propriétaire (process importé, connecté, sur le compte). `ValidationPanel` (`src/components/validation-panel.tsx`) contient :
  - l'encadré de synthèse (vert si tout est validé, orange s'il y a des étapes à revoir), avec **Actualiser** ;
  - la liste **Membres** : acteur, `2/2 validées`, et une pastille Terminé, À revoir, En cours ou Pas commencé ;
  - **Étapes** avec le filtre **Toutes** / **À revoir** (boutons radio) : une carte par étape avec les commentaires « à revoir » et leur auteur, puis « Validée par … ».

![Suivi de la validation : la carte sur la fiche, les membres et leur avancement, une étape à revoir avec son commentaire, puis « Process entièrement validé »](captures/etape-41-suivi-validation.png)

**Tests.** `src/domain/__tests__/validation.test.ts` vérifie l'avancement de trois membres, dont un sans acteur. Il vérifie aussi le passage à « entièrement validé », le refus sans membre ou avec une étape à revoir, et les cas d'un acteur sans étape et d'un ancien membre. Le test d'écran `validation-ecran.test.tsx` vérifie la synthèse, les membres, le commentaire à revoir et le filtre, puis « Process entièrement validé » après **Actualiser**.

#### Alertes du partage

Pas de serveur de notifications : un « push » sur iPhone demande un compte Apple Developer payant. L'app compare donc ce qu'elle voit à chaque synchronisation avec ce qu'elle avait vu, et en tire des alertes locales. Pas de nouveau script SQL.

- **Détection** (pure, `src/domain/share-alerts.ts`) : `detectShareAlerts(previous, snapshot, now)` renvoie les nouvelles alertes et l'état à garder. L'état note les process partagés avec moi, les avis « à revoir » (process, membre, étape et date de l'avis) et mes process entièrement validés. Trois sortes d'alertes :
  - `partage` : un process partagé avec moi qui n'était pas noté, ouvre `/process/partage-…` ;
  - `a_revoir` : des avis « à revoir » nouveaux ou changés, une alerte par process qui nomme les étapes, ouvre `/validation/…` ;
  - `valide` : le passage à « entièrement validé » (`validationOverview`), signalé de nouveau s'il est perdu puis retrouvé.

  La première fois (pas d'état), rien n'est signalé : l'existant est seulement noté.
- **Lecture** : `listSharingActivity(cloudIds)` (`src/backend/sharing.ts`) lit en deux requêtes les membres (`process_members`) et les avis (`step_reviews`, avec `updated_at`) de tous mes process sur le compte.
- **Sur le téléphone** (`src/data/share-alerts-store.ts`) : `checkShareAlerts` construit l'instantané à partir des process importés (`getImportEntries`) et des partages reçus (`getSharedProcesses`). Il garde l'état (`simuflow.alertes-etat`) et les 30 dernières alertes (`simuflow.alertes`, avec la date de dernière lecture), puis envoie chaque alerte avec `notifyNow` si le réglage est actif et l'autorisation accordée. La vérification est lancée par `syncNow` (`cloud-sync.ts`) juste après `refreshShared`. Un échec ne change rien. À la déconnexion, `forgetShareAlerts` efface tout : le compte suivant repart de zéro, sans alertes sur l'existant.
- **Notifications** (`src/notifications/notifications.ts`) : `notifyNow` affiche tout de suite (`trigger: null`, canal Android « Partage des process »). Elle porte `data.kind = 'partage'` et le chemin de l'écran, que `useShareAlertTaps` ouvre quand on la touche (`useShareAlertNavigation`, dans `_layout.tsx`). Dans le navigateur (`notifications.web.ts`), rien. Réglage « Alertes du partage » dans `settings.ts`, qui partage maintenant `createSwitch` avec « Rappels d'échéance ». L'activer demande l'autorisation si elle n'a jamais été demandée.
- **Écrans** : la cloche de l'accueil, avec le nombre de nouvelles alertes en pastille (`useShareAlerts().unread` ; un bandeau jusqu'à la refonte R6), l'écran `src/app/alertes.tsx` (icône, titre, texte, date ; toucher ouvre l'écran ; l'ouvrir marque tout comme vu, `markShareAlertsSeen`), et dans le Profil l'interrupteur et « Voir les alertes · N nouvelles ».

![Alertes du partage : le bandeau sur la liste des process, l'écran Alertes, puis le réglage dans le Profil](captures/etape-42-alertes.png)

**Tests.** `src/domain/__tests__/share-alerts.test.ts` vérifie quatre cas :
- rien la première fois ;
- un nouveau partage ;
- une étape à revoir signalée une seule fois, puis de nouveau quand l'avis change, avec plusieurs étapes dans une alerte ;
- « entièrement validé » une fois, puis de nouveau après une perte.

`src/data/__tests__/share-alerts-store.test.ts`, avec le serveur et les notifications simulés, vérifie que l'existant est noté sans alerte. Il vérifie ensuite qu'un nouveau partage est gardé, notifié avec son chemin et compté comme nouveau. Enfin, il vérifie le marquage « vu » et l'oubli à la déconnexion.

#### Liens d'acteur (`supabase/migrations/20261119000000_liens_acteurs.sql`)

Pour relire sa partie sans compte. **À coller dans Supabase** après les scripts du partage et des avis.

- **Table `actor_links`** :
  - colonnes : `id`, `process_id` (`on delete cascade`), `actor`, `token` et `created_at`, avec un lien par acteur et par process (`unique`) ;
  - le jeton fait 64 caractères hexadécimaux tirés de deux `gen_random_uuid()`, soit 244 bits de hasard, et il est `unique` ;
  - règles : seul le propriétaire du process voit, crée et retire ses liens (`is_process_owner`).
- **Table `link_reviews`** :
  - colonnes : `link_id` (`on delete cascade`), `step_id`, `status`, `comment` (obligatoire pour `a_revoir`), `reviewer_name` (le nom confirmé, 1 à 80 caractères) et `updated_at` ;
  - clé `(link_id, step_id)` ;
  - règles : lecture seule pour le propriétaire (`is_link_owner`, `security definer`) ; aucune écriture directe, même pour un compte.
- **Sans compte (`anon`)** : rien sur les tables. Trois fonctions `security definer`, qui demandent le jeton :
  - `link_open(jeton)` renvoie le nom et le contenu du process, l'acteur, le nom du propriétaire et les avis déjà donnés (sinon `P0002`) ;
  - `link_review(jeton, nom, étape, statut, commentaire)` vérifie que l'étape est dans le process (sinon `22023`), puis, depuis `20261124000000_avis_sa_partie.sql`, qu'elle fait partie de l'acteur du lien (sinon `42501`), et enregistre ou remplace l'avis avec le nom ;
  - `link_unreview(jeton, étape)` retire un avis.

**Dans l'app.** `src/backend/links.ts` contient :
- `linkUrl` : `https://mloick.github.io/SIMUFLOW/app/lien/<jeton>`, la page de la version web, qui s'ouvre aussi depuis un téléphone sans l'app ;
- `listActorLinks`, `createActorLink`, `removeActorLink` ;
- `openLink`, `reviewByLink`, `unreviewByLink` et `linkErrorMessage` ;
- `listLinkActivity` : les avis des liens, pour le propriétaire.

Côté propriétaire :
- **Partager** : `ActorLinks` (`src/components/actor-links.tsx`), sous les membres de `SharePanel`, donne une ligne par acteur du schéma : « Créer un lien », ou l'adresse avec « Envoyer » et « Retirer » (avec confirmation).
- **Envoyer** : `shareLink` (`src/utils/share-link.ts`). Sur téléphone, c'est `Share.share`. Sur le web (`share-link.web.ts`), c'est `navigator.share` s'il existe, sinon le lien est copié avec `navigator.clipboard`.

La page `src/app/lien/[token].tsx` :
1. lit le lien ;
2. présente la demande ;
3. demande le nom (« Vous êtes « Achats » ? ») ;
4. affiche `ReviewPanel` avec une source d'avis propre au lien (prop `api`) et sa phrase (prop `note`).

`ReviewPanel` (`src/components/review-panel.tsx`) prend désormais une source d'avis (`ReviewApi` : `load`, `save`, `remove`) : celle du compte connecté par défaut, celle du lien ici.

La liste des process ne pousse plus la présentation du premier lancement par-dessus une page `/lien/…` (`usePathname`).

Dans le suivi et les alertes, chaque lien compte comme un membre :
- son identifiant est `lien:<id>` ;
- son nom est « Inès Moreau (lien) », ou « Lien « Achats », pas encore ouvert » (`linkMember`, `src/data/validation-data.ts`) ;
- son acteur est celui du lien.

`useValidationData` et les alertes (`share-alerts-store.ts`) lisent `listLinkActivity`. Un échec de cette lecture, par exemple quand le script n'est pas encore appliqué, ne casse ni le suivi ni les alertes.

![Lien pour les acteurs sans compte : les liens dans Partager, la page du lien qui demande le nom, la relecture, puis l'avis dans le suivi de la validation](captures/etape-43-lien-acteur.png)

**Tests.** `supabase/tests/liens_acteurs_rls.sql`, avec le propriétaire A, un autre compte C et un visiteur sans compte :
- **A** crée un lien (jeton de 64 caractères) et ne peut pas écrire un avis de lien directement.
- **C** ne voit pas le lien et ne peut pas en créer sur le process de A.
- **Le visiteur sans compte** ne lit aucune table. Il ouvre le lien et y voit le process, l'acteur et le nom du propriétaire. Il donne un avis avec son nom, le change, puis le retire. Sont refusés : un lien inconnu, une étape absente, un nom vide, « à revoir » sans commentaire et un mauvais jeton.
- **A** lit l'avis ; **C** ne le lit pas.
- **Lien retiré** : ses avis partent et il ne s'ouvre plus.

Lancé avec PostgreSQL 16 : tout passe, ainsi que les autres tests SQL. Côté app :
- `src/backend/__tests__/links.test.ts` : adresse, messages, lien compté comme membre ;
- le test d'écran `lien-ecran.test.tsx` : nom demandé, puis avis enregistré avec ce nom.

#### Projets (`src/data/project-store.ts`, `src/app/projet/`)

Un projet regroupe plusieurs process et une équipe. Le compte qui le crée en est le chef ; il invite des collaborateurs et peut passer son rôle (étape 2, plus bas).

**Base** (`supabase/migrations/20261120000000_projets.sql`, **à coller dans Supabase** après les scripts précédents). Table `projects` : `id` (UUID, choisi par le téléphone), `chef_id` (le compte, rempli tout seul, `on delete cascade`), `name` (1 à 200 caractères), `description` (facultative, 1000 au plus), `created_at`, `updated_at`. RLS : une règle par action, limitée à `(select auth.uid()) = chef_id`, rien pour `anon`. Sur `processes`, une colonne facultative `project_id` (`references projects on delete set null` : supprimer un projet laisse ses process, hors projet). La clé étrangère ignore les règles de sécurité : le déclencheur `processes_check_project` refuse de ranger un process dans un projet dont on n'est pas le chef (fonction `can_use_project`, `security definer`, élargie à toute l'équipe par l'étape 2).

**Dans l'app.** `Project` (`src/domain/types.ts`) : `id`, `name`, `description`, `createdAt` ; un process garde `projectId` (`null` : sorti d'un projet, en attente d'envoi). `project-store.ts` garde les projets dans `localStorage` (clé `simuflow.projets`), avec `synced`, `modified` et `deleted` comme les process : `createProject` (identifiant `newUuid()`, `src/utils/uuid.ts`, le même hors connexion et sur le serveur), `updateProject`, `removeProject` (ses process sortent du projet, `clearProjectFromProcesses`), `useProjects`, `getProject`. `process-store.ts` ajoute `setProcessProject(process, projet | null)`. `project-sync.ts` (`syncProjects`, `mergeProjectsAfterSync`, sans dépendance) suit les mêmes étapes que la synchronisation des process ; `cloud-sync.ts` la lance avant les process, sans bloquer s'il échoue (table pas encore créée). `toRow` n'envoie `project_id` que si le process a été rangé ou sorti : un compte sans le script continue de synchroniser ses autres process. Sans compte, les projets déjà envoyés sont oubliés du téléphone. `src/backend/projects.ts` lit et écrit la table.

**Écrans.** L'onglet Projets (étape 3, plus bas) ; `/projet/[id]` (pastille « Chef de projet : vous », nom, description, « Process du projet · N » avec les cartes habituelles, « Ajouter des process », menu « … » : renommer, ajouter, supprimer après confirmation) ; `/projet/nouveau` (nom obligatoire, description ; avec `?process=`, le process y est rangé et l'app revient à sa fiche) ; `/projet/ajouter/[id]` (vos process importés, cases à cocher, « Dans « autre projet » » pour ceux d'un autre projet) ; `/projet/ranger/[id]` (boutons radio : vos projets, « Aucun projet », puis « Nouveau projet »).

![Mes projets sur l'accueil, puis l'écran d'un projet avec ses process](captures/etape-46-projets.png)

![La fiche d'un process et sa pilule de projet, Ranger dans un projet, puis Ajouter des process](captures/etape-46-ranger-process.png)

**Tests.** `supabase/tests/projets_rls.sql` : A crée un projet (identifiant donné par le téléphone) et y range un process, ne peut ni créer un projet sans nom ni au nom de B ; B ne voit pas le projet de A, ne le change pas et ne peut pas y ranger son process ; sans connexion, refusé ; modifier un process rangé reste possible ; supprimer le projet garde ses process, hors projet ; supprimer le compte supprime ses projets. Lancé avec PostgreSQL 16 : tout passe. Côté app : `src/data/__tests__/project-sync.test.ts` (création sous le même identifiant, renommage, suppression, changements faits ailleurs, changements pendant la synchronisation), `project-store.test.ts` (création, renommage, ranger et sortir un process, suppression, déconnexion), `process-row.test.ts` (`project_id`), et le test d'écran `projet-ecran.test.tsx` (créer, ranger, voir, supprimer).

#### Équipe d'un projet (`supabase/migrations/20261121000000_equipe_projet.sql`)

Étape 2 des projets. **À coller dans Supabase** après `20261120000000_projets.sql`.

- **Table `project_members`** : `project_id` (`on delete cascade`), `member_id` (`on delete cascade`), `added_by`, `created_at` ; clé (`project_id`, `member_id`). Le chef n'y est pas : il reste dans `projects.chef_id`, ce qui garantit un seul chef. RLS : l'équipe voit l'équipe ; le chef retire un collaborateur, un collaborateur peut se retirer. Pas d'`insert` direct.
- **`is_project_chef`, `is_in_project`** (`security definer`) servent aux règles. `can_use_project` devient `is_in_project` : un collaborateur range ses propres process dans le projet.
- **Lecture** : « Lire les projets de mon équipe » sur `projects`, « Lire les process de mes projets » sur `processes` (les règles de lecture se cumulent ; renommer, supprimer et modifier restent au chef ou au propriétaire).
- **`invite_to_project(projet, qui)`** : le chef seulement, par identifiant ou adresse e-mail, mêmes codes d'erreur que `invite_member` (`42501`, `P0002`, `22023`, `54000` au-delà de 100). **`team_of(projet)`** : le chef puis les collaborateurs, avec nom, identifiant et rôle, pour l'équipe seulement. **`team_projects()`** : les projets dont je suis collaborateur, avec le nom du chef. **`transfer_chef(projet, membre)`** : le chef seulement, vers un collaborateur (`P0002` sinon) ; l'ancien chef devient collaborateur.
- **`shared_with_me()`** est remplacée : en plus des process où je suis membre, ceux rangés dans un projet de mon équipe dont je ne suis pas propriétaire, avec `project_id` et `is_member` (seuls les membres d'un process donnent leur avis).
- **Déclencheurs** : `project_members_release_processes` sort du projet les process d'un collaborateur qui le quitte ou en est retiré (pas quand il en devient chef) ; `users_hand_over_projects` (avant la suppression d'un compte) passe ses projets au collaborateur le plus ancien, un projet sans collaborateur part avec le compte.

**Dans l'app.** `src/backend/project-team.ts` : `listTeam`, `inviteToProject`, `removeFromTeam`, `leaveProject`, `transferChef`, `listTeamProjects`, `personName`, `teamErrorMessage` (« Seul le chef de projet… »). `listCloudProjects` ne lit plus que les projets dont le compte est chef, pour que la synchronisation ne prenne pas ceux de l'équipe pour les siens. `src/data/team-projects-store.ts` garde les projets d'équipe (`localStorage`, clé `simuflow.projets-equipe`), relus à chaque synchronisation avant les process partagés, oubliés sans compte. `src/data/project-view.ts` : `useAllProjects` (mes projets avec mon rôle, ceux d'équipe ensuite ; juste après un passage de rôle, la liste d'équipe l'emporte) et `projectProcesses` (mes process du projet, puis ceux de l'équipe). `SharedProcess` gagne `member` et le process son `projectId` : la fiche d'un process d'équipe montre « Projet : … » et cache « Ma partie » si l'on n'est pas membre du process.

**Écrans.** Sur l'écran du projet, `TeamPanel` (`src/components/team-panel.tsx`) : « Équipe · N » avec son « ? », une ligne par personne (initiales, nom, « (vous) », `@identifiant`, pastille « ★ Chef » ou « Collaborateur ») ; pour le chef, « Inviter dans l'équipe » et, en touchant un collaborateur, un menu du bas « Nommer chef de projet » / « Retirer du projet », chacun confirmé. Sans compte, ou tant que le projet n'est pas sur le serveur, une phrase l'explique. La pastille du haut dit « Chef de projet : vous » ou « Collaborateur · chef : … » ; le menu « … » d'un collaborateur propose « Ajouter des process » et « Quitter le projet ». `SharePanel` propose l'équipe du projet (sans moi ni les membres déjà invités) au-dessus des acteurs. Le profil appelle le rôle « Fonction habituelle ».

![L'équipe d'un projet vue par le chef, le menu d'un collaborateur, puis un projet vu par un collaborateur](captures/etape-47-equipe-projet.png)

![Mes projets avec le rôle dans chacun, puis Partager qui propose l'équipe du projet](captures/etape-47-partage-equipe.png)

**Tests.** `supabase/tests/equipe_projet_rls.sql`, avec A (chef), B et D (collaborateurs) et C (hors projet) : A invite B par identifiant et D par adresse (sans doublon), ne peut ni inviter un inconnu, ni s'inviter, ni ajouter quelqu'un sans la fonction ; B voit le projet, l'équipe et les deux process, y range le sien, mais ne renomme rien, ne modifie pas le process de A, n'invite personne, ne se nomme pas chef et ne retire pas D ; C ne voit rien et ne peut pas y ranger son process ; A ne peut pas nommer chef quelqu'un hors de l'équipe, puis nomme B et devient collaborateur (il ne peut plus renommer) ; B retire D ; A quitte le projet et ses process en sortent ; sans connexion, refusé ; B supprime son compte et le projet passe à C, puis un projet sans collaborateur part avec son chef. Lancé avec PostgreSQL 16 : tout passe, ainsi que les tests des projets, du partage, des avis et des liens. Côté app : `src/backend/__tests__/project-team.test.ts`, `shared.test.ts` (`project_id`, `is_member`), `src/data/__tests__/project-view.test.ts`, et le test d'écran `equipe-projet-ecran.test.tsx` (le chef invite, voit une erreur, puis nomme un collaborateur chef ; un collaborateur ne gère rien).

**Onglet Projets** (étape 3, `src/app/(tabs)/projets.tsx`). Quatrième onglet, entre Scanner et Réglages (icône dossier : `folder` en SF Symbols et en Material Symbols), dans `(tabs)/_layout.tsx` et `(tabs)/_layout.web.tsx`. L'écran prend `useAllProjects` et compte les process de chaque projet parmi les vôtres et ceux partagés avec vous (`projectId`). Titre « Projets » et une phrase ; filtres `FilterChips` Tous / Je pilote / Collaborateur ; sections « JE PILOTE » et « JE SUIS COLLABORATEUR », chacune avec ses cartes (tuile dossier, nom, « 3 process », « chef : … » pour un collaborateur, pastille « Chef » ou « Collaborateur ») qui ouvrent `/projet/[id]` ; bouton flottant « Nouveau projet » (`/projet/nouveau`). Sans projet, `StateMessage` explique et propose « Nouveau projet ». La section « Mes projets » de l'accueil est retirée. Test : `src/components/__tests__/onglet-projets-ecran.test.tsx` (sections, nombre de process, nom du chef, filtre, état vide).

![L'onglet Projets, le filtre Collaborateur, puis l'accueil avec ses quatre onglets](captures/etape-48-onglet-projets.png)

#### Tableau de bord d'un projet (`supabase/migrations/20261122000000_tableau_de_bord.sql`)

Étape 1 du tableau de bord : les données et le calcul ; l'écran vient à l'étape 2 (plus bas). **À coller dans Supabase** après `20261121000000_equipe_projet.sql`.

- **Pourquoi.** Avant, seuls le propriétaire d'un process et le membre lui-même lisaient `process_members` et `step_reviews`. Le chef ne voyait donc rien de la relecture des process rangés par ses collaborateurs.
- **`in_my_project(process)`** (`security definer`) : vrai si le process est rangé dans un projet dont je suis chef ou collaborateur (`is_in_project`).
- **Lecture seulement** : les règles « Voir les membres de ses process » (`process_members`) et « Lire ses avis, ou ceux sur ses process » (`step_reviews`) sont remplacées, avec `or in_my_project(process_id)` en plus. `members_of` (noms des membres) suit la même règle. Ajouter, changer ou retirer un avis ou un membre reste réservé comme avant.

**Calcul** (pur, `src/domain/dashboard.ts`). `projectDashboard(entrées)` prend, pour chaque process du projet, ses membres et leurs avis, et appelle `validationOverview` process par process. Chaque process reçoit un état (`dashboardStatus`) : `pas_partage` sans membre, `a_revoir` si une étape est signalée, `valide` si tout le monde a tout relu, sinon `en_relecture`. Les process sont triés pour mettre d'abord ce qui demande une action (à revoir, en relecture, pas partagé, validé). Les totaux : `counts` par état, `reviewed` sur `expected` relectures (une étape relue par un membre = une relecture) et `percent` arrondi (0 s'il n'y a rien à relire), `issues` (chaque étape signalée avec le process, le membre et son commentaire) et `waitingOn` (les personnes qui n'ont pas fini au moins un process, une seule fois chacune).

**Écran** (étape 2). Sur `/projet/[id]`, une carte **Tableau de bord** (sous le titre) ouvre `/projet/tableau/[id]` (`src/app/projet/tableau/[id].tsx`). L'écran rassemble les process du projet (les miens avec `getCloudId`, ceux de l'équipe avec leur `cloudId`) ; sans compte, `StateMessage` demande de se connecter. `src/data/project-dashboard-data.ts` : `loadDashboard` lit, pour chaque process sur le serveur, ses membres et leurs avis avec `loadValidation` (sortie de `validation-data.ts`, qui la réutilise pour le suivi d'un process) ; un process pas encore envoyé compte comme pas partagé. `useDashboardData` relit quand la liste des process change, et `reload` après une erreur ou quand on tire l'écran. L'affichage est dans `src/components/project-dashboard.tsx` : titre et « projet · N process », une carte avec un cercle d'avancement (`react-native-svg`, lu « 82 % des relectures faites » par le lecteur d'écran), la phrase des relectures, les trois compteurs ; « À traiter » (une carte par étape signalée, qui ouvre le process) ; « Process du projet » avec `FilterChips` (« En cours » = en relecture ou pas partagé) et une carte par process : nom, « À moi » ou « À Julie Martin » et son nombre d'étapes, pastille d'état, barre verte et orange, initiales de chaque membre avec une pastille (a tout relu, en cours, a signalé un point, pas commencé, aussi dite au lecteur d'écran) ; « Partager » seulement sur mon process pas partagé (seul le propriétaire invite), à côté de la carte et non dedans (pas de bouton dans un bouton). Une légende des pastilles termine l'écran. Avis donnés par lien : `loadValidation(cloudId, { team: true })` passe par `listTeamLinkActivity` (`src/backend/links.ts`), qui appelle `link_activity_of` ; sans ce script, il revient à la lecture du propriétaire.

**Liens d'acteur pour l'équipe** (`supabase/migrations/20261123000000_liens_equipe.sql`, **à coller dans Supabase** après `20261122000000_tableau_de_bord.sql`). Les tables `actor_links` et `link_reviews` restent lisibles par le seul propriétaire, car le jeton d'un lien permet de relire et de donner un avis à la place de l'acteur. La fonction `link_activity_of(process)` (`security definer`) renvoie, au propriétaire et à l'équipe du projet (`in_my_project`), chaque lien (acteur) et ses avis (étape, avis, commentaire, nom confirmé, date), **sans le jeton** ; un lien sans avis donne une ligne sans étape, pour compter l'acteur comme « pas commencé ».

![Le tableau de bord d'un projet : l'avancement, l'étape à traiter et l'état de chaque process, le filtre « À revoir », puis en mode sombre](captures/etape-53-tableau-de-bord.png)

**Tests.** `supabase/tests/tableau_de_bord_rls.sql`, avec A (chef), B (collaborateur), C (relit le process de B, hors équipe) et D (hors de tout) : A lit l'avis et le nom de C sur le process de B rangé dans le projet, mais rien sur un autre process de B hors projet ; par `link_activity_of`, A voit les deux liens du process (l'avis de « Sami Aït » par lien, et un lien sans avis), mais ni la table des liens (les jetons) ni celle de leurs avis ; A ne peut ni changer ni retirer l'avis ou le membre ; D ne voit rien, liens compris ; quand B sort le process du projet, A ne voit plus ni ses avis ni ses liens. Lancé avec PostgreSQL 16 : tout passe, ainsi que les tests du partage, des avis, des liens et de l'équipe. Côté app : `src/domain/__tests__/dashboard.test.ts` (état et ordre des process, 4 relectures sur 6 = 67 %, étape signalée avec son commentaire, personnes en attente sans doublon, projet vide), et le test d'écran `src/components/__tests__/tableau-de-bord-ecran.test.tsx` (pourcentage, étape à traiter avec son commentaire, état de chaque process, « Partager » seulement sur mon process, pastilles des membres, avis donné par un lien d'acteur, filtre « À revoir », puis « Réessayer » après une erreur), et `src/backend/__tests__/links.test.ts` (`listTeamLinkActivity` : liens sans jeton, lien sans avis).

#### Avis sur sa partie seulement (`supabase/migrations/20261124000000_avis_sa_partie.sql`)

**À coller dans Supabase** après les scripts des avis et des liens d'acteur. Avant, l'écran ouvrait « Ma partie », mais le serveur acceptait un avis sur n'importe quelle étape du process : l'onglet « Tout le process » laissait valider l'étape d'un autre acteur, et un appel direct au serveur aussi. La règle est maintenant la même dans l'app (`canReviewStep`, `src/domain/review.ts`) et sur le serveur :

- un avis ne porte que sur une étape à relire (ni départ, ni fin) ;
- avec un acteur confié, seulement sur les étapes de cet acteur, comparé sans majuscules, sans accents et avec des espaces simples (`actor_key`, l'équivalent SQL de `normalize`) ;
- sans acteur confié, ou si l'acteur n'a plus d'étape dans le schéma, sur tout le process, comme avant.

Les étapes des autres restent lisibles : un souci venu d'une étape d'avant s'explique dans le commentaire de sa propre étape, et le chef tranche.

- `is_step_of_actor(process, étape, acteur)` (`security definer`, réservée à `authenticated`) applique la règle en lisant `content.steps` ;
- `is_my_step(process, étape)` la fait avec l'acteur confié au membre connecté (`process_members.actor`) ;
- les règles « Donner son avis » et « Changer son avis » de `step_reviews` ajoutent `is_my_step(process_id, step_id)` ; retirer son avis reste toujours possible ;
- `link_review` refuse une étape hors de la partie du lien avec le code `42501`.

Les avis déjà donnés ne sont pas touchés. Dans l'app, `42501` donne le message « Cette étape ne fait pas partie de votre partie… » (`saveReview` dans `src/backend/shared.ts`, `linkErrorMessage` dans `src/backend/links.ts`).

![Relire par un lien d'acteur : dans « Tout le process », l'étape d'Achats garde son avis, les étapes des autres acteurs sont en lecture seule](captures/etape-54-avis-sa-partie.png)

**Tests.** `supabase/tests/avis_sa_partie_rls.sql`, avec A (propriétaire), B (membre « Achats »), D (membre sans acteur), E (membre « Logistique », acteur sans étape) et un visiteur sans compte : B donne un avis sur l'étape « achats » (écrite en minuscules), change son avis et le retire, mais ne peut ni valider l'étape de Finance ou le départ, ni déplacer son avis sur Finance ; D et E relisent tout le process ; le lien « Achats » donne un avis sur son étape, pas sur celle de Finance ni sur la fin ; sans compte, la vérification n'est pas appelable directement. Lancé avec PostgreSQL 16 : tout passe, ainsi que les 11 autres scripts de test, et en remplaçant la vérification de l'acteur par « toujours vrai », le test échoue bien.

#### Expiration des liens d'acteur (`supabase/migrations/20261125000000_liens_expiration.sql`)

**À coller dans Supabase** après le script « Avis sur sa partie seulement ». Avant, un lien d'acteur restait valable tant que le propriétaire ne le retirait pas : un lien oublié dans une boîte mail ouvrait encore le process des mois plus tard.

- `actor_links.expires_at` : un nouveau lien vaut 30 jours. Les liens déjà créés reçoivent 30 jours à partir du script.
- `valid_link(jeton)` (`security definer`, appelable seulement par les fonctions du lien) lit le lien et refuse un jeton inconnu (`P0002`) ou un lien expiré (`SF410`, un code propre à SimuFlow).
- `link_open`, `link_review` et `link_unreview` sont redéfinies avec `valid_link`. Elles gardent les règles d'avant, dont la partie de l'acteur (`42501`). Un lien expiré ne s'ouvre plus et ne prend plus d'avis ; les avis déjà donnés restent visibles pour le propriétaire et l'équipe.
- `link_extend(lien)` (`authenticated`) : le propriétaire du process seul repousse la fin à 30 jours à partir d'aujourd'hui. Personne ne peut écrire la date à la main (pas de droit `update` sur la table), donc pas de lien valable dix ans.

**Dans l'app.** `ActorLink.expiresAt`, `isLinkExpired`, `linkNeedsExtension` et `extendActorLink` (`src/backend/links.ts`) ; `linkErrorMessage` traduit `SF410` par « Ce lien a expiré. Demandez à qui vous l'a envoyé de le prolonger. ». Dans **Partager**, chaque lien affiche « Valable jusqu’au 17 déc. » ou, en rouge, « Expiré le … ». **Prolonger** apparaît moins d'une semaine avant la fin et après ; un lien expiré n'a plus **Envoyer**. La page du lien titre « Lien expiré » au lieu de « Lien introuvable » (`src/app/lien/[token].tsx`). Tant que le script n'est pas collé, les liens n'ont pas de date et rien ne change à l'écran, mais la lecture des liens dans **Partager** échoue (colonne inconnue) : coller le script avant de publier l'app.

![Expiration des liens : les dates de fin et un lien expiré dans Partager, le lien prolongé de 30 jours, puis la page d'un lien expiré](captures/etape-55-lien-expire.png)

**Tests.** `supabase/tests/liens_expiration_rls.sql`, avec A (propriétaire), B (membre « Achats ») et un visiteur sans compte : un lien créé avant le script reçoit 30 jours ; valable, il s'ouvre et prend un avis ; sans compte, ni `valid_link` ni `link_extend` ne sont appelables ; expiré, `link_open`, `link_review` et `link_unreview` répondent `SF410`, et un jeton inconnu toujours `P0002` ; B ne peut ni prolonger ni écrire la date ; A prolonge de 30 jours, pas plus, et le lien se rouvre avec son avis. Lancé avec PostgreSQL 16 : tout passe, ainsi que les 12 autres scripts de test, et sans la vérification de la date, le test échoue bien. Côté app : `src/backend/__tests__/links.test.ts` (dates, code `SF410`), `src/components/__tests__/liens-acteurs.test.tsx` (date affichée, un lien expiré se prolonge puis s'envoie de nouveau) et `lien-ecran.test.tsx` (« Lien expiré »).

#### Liens de consultation (`supabase/migrations/20261126000000_liens_consultation.sql`)

**Passe sur la base par la CLI** (`npm run db:envoyer`) après le script d'expiration des liens d'acteur. Un lien de consultation montre, sans compte, un **formulaire seul**, un **workflow seul**, ou un **formulaire et le workflow qui le suit**, pour qu'un acteur voie le process sans formation ni import. Contrairement au lien d'acteur, la personne ne laisse rien (pas d'avis) : il n'y a donc pas de nom à confirmer, et aucune fonction d'écriture pour `anon`.

- **Table `view_links`** : `owner_id` (le compte, le lien part avec lui), `kind` (`form`, `workflow` ou `form_workflow`), `title`, `content` (la **copie** prise à la création, au format de l'app : `{ form }`, `{ workflow }` ou `{ form, workflow }`, 5 Mo au plus), `note` (le mot de celui qui envoie, 1 000 caractères au plus), `token` (64 caractères tirés au hasard), `created_at`, `expires_at`. Une contrainte vérifie que la sorte correspond à la copie. Modifier le formulaire ou le process ensuite ne change pas le lien : on en crée un nouveau.
- **Droits** : rien pour `anon` ; le propriétaire seul voit, crée et retire ses liens (RLS). Pas de droit `update` : personne ne change une copie ni une date à la main.
- **Trigger `view_links_before_insert`** : au plus 100 liens par compte (`SF429`), et le jeton, la date de création et la date de fin (30 jours) sont toujours ceux de la base, même si l'app en envoie d'autres.
- **`view_link_open(jeton)`** (`anon` et `authenticated`, `security definer`) : la sorte, le titre, la copie, le mot, la date de fin et le nom de celui qui envoie. Jeton inconnu ou lien retiré : `P0002` ; lien expiré : `SF410` (mêmes codes que le lien d'acteur).
- **`view_link_extend(lien)`** (`authenticated`) : le propriétaire seul repousse la fin à 30 jours à partir d'aujourd'hui (`42501` sinon).

**Dans l'app** (`src/backend/view-links.ts`). `viewContentOf(formulaire, workflow)` choisit la sorte et prépare la copie, sans les avertissements de lecture du formulaire, ni le projet et la date de correction du process ; `processWorkflow(process)` présente un process seul comme un workflow. `createViewLink`, `listViewLinks`, `extendViewLink`, `removeViewLink` pour le propriétaire ; `openViewLink(jeton)` pour la page du lien, qui relit la copie avec `readViewContent` (une copie qui ne correspond pas à sa sorte donne « Ce lien ne peut pas s'afficher »). `viewLinkUrl(jeton)` donne l'adresse `…/app/voir/<jeton>`.

**Créer un lien** (`src/app/partager-lien.tsx`, fenêtre modale). Ouvert par le bouton « Lien » de l'écran Formulaire (le formulaire affiché et son workflow : sorte `form` ou `form_workflow`), ou par le bouton « Lien » sous le titre du détail d'un process ou « Partager par lien de consultation » dans son menu « … » (`processWorkflow` : sorte `workflow`). Sans compte, l'écran demande de se connecter. Sinon : la sorte, le titre affiché (le nom du formulaire ou du process, modifiable), un mot facultatif, un avertissement (toute personne qui a le lien voit le contenu pendant 30 jours ; anonymiser avant si besoin ; le lien garde une copie), puis « Créer le lien ». Le lien créé s'affiche avec son adresse, sa date de fin, « Envoyer » (`shareLink` : feuille de partage, ou copie sur le web) et « Ouvrir ». En bas, « Mes liens de consultation » : titre, sorte, « Valable jusqu'au … » ou, en rouge, « Expiré le … », avec « Envoyer » (pas pour un lien expiré), « Prolonger » (moins d'une semaine avant la fin, et après) et « Retirer » (après confirmation).

**La page du lien** (`src/app/voir/[token].tsx`), dans la version web, sans compte (comme la page d'un lien d'acteur, elle passe par le `404.html` de GitHub Pages). Elle appelle `openViewLink` ; un lien expiré affiche « Lien expiré », un lien inconnu ou retiré « Lien introuvable ». Puis, selon la sorte :

- **Formulaire** (seul ou suivi d'un workflow) : un **guide** en haut (la sorte, « Envoyé par … · Lien valable jusqu'au … », le mot de l'expéditeur, et « Comment lire cette page » en quatre points numérotés), puis le formulaire, avec les mêmes règles que l'écran Formulaire de l'app (`visibleQuestions`, `checkAnswers`, compléments, réponses obligatoires) mais sans rien garder : pas de `keepSentAnswers`, pas de process ajouté à la liste. « Envoyer la demande » montre le récapitulatif, puis, s'il y a un workflow, « La suite de la demande » : le process lié, ou la situation choisie par les réponses (`chosenSituation`, `situationToProcess`), et « Voir le workflow qui suit ». « Modifier les réponses » et « Recommencer » restent sur la page.
- **Workflow** : la simulation s'ouvre tout de suite (`Simulator` sans export). Sur un grand écran (900 points de large et plus), le guide reste dans une colonne de 340 points à gauche ; sur un téléphone, il est replié au-dessus des modes (« Voir le guide et le mot de l'expéditeur »), pour laisser la place au schéma. Un workflow fait de plusieurs situations (classeur SLA / OLA) commence par la liste des situations à choisir. Depuis la simulation, « Revenir au formulaire » (ou « Choisir une autre situation ») ramène à l'étape d'avant.

Il n'y a pas de vérification du nom, contrairement au lien d'acteur : la personne ne laisse rien sur la page, donc il n'y a rien à signer. Le contenu du lien est affiché comme du texte (React Native n'interprète pas de HTML), et une copie qui ne correspond pas à sa sorte est refusée par `readViewContent`.

![Partager par lien : le formulaire de création avec l'avertissement, puis le lien créé et la liste « Mes liens de consultation »](captures/etape-56-partager-lien.png)

![La page d'un lien de consultation sur un téléphone : le guide et le formulaire, la demande prête avec « Voir le workflow qui suit », puis le workflow simulé avec le guide replié](captures/etape-56-lien-formulaire-workflow.png)

![Sur un grand écran, le guide reste à côté de la simulation](captures/etape-56-lien-grand-ecran.png)

**Tests.** `supabase/tests/liens_consultation_rls.sql`, avec A (propriétaire), B (un autre compte) et un visiteur sans compte : A crée un lien de chaque sorte, mais pas une sorte qui ne correspond pas à la copie, ni un titre vide, ni un lien au nom de B ; le jeton et les 30 jours viennent de la base même si A en demande d'autres ; A ne modifie pas un lien à la main ; B ne voit, ne retire ni ne prolonge les liens de A ; sans compte, le lien s'ouvre par son jeton (espaces autour compris), avec sa copie, son mot et le nom de A, mais la table n'est ni lisible ni modifiable ; expiré : `SF410`, puis A le prolonge de 30 jours et il se rouvre ; retiré : `P0002` ; le 101e lien est refusé (`SF429`) ; les liens partent avec le compte. Lancé avec PostgreSQL 16 : tout passe, ainsi que les 13 autres scripts de test, et en ouvrant la lecture de la table à tous, le test échoue bien. Côté app : `src/backend/__tests__/view-links.test.ts` (adresse, sorte, copie, relecture, ouverture, messages d'erreur), `src/components/__tests__/voir-lien-ecran.test.tsx` (formulaire puis workflow choisi par les réponses, simulation sans export, retour au formulaire ; workflow seul avec le guide replié ; lien expiré) et `partager-lien-ecran.test.tsx` (le formulaire affiché part avec son workflow et le mot, le lien créé s'affiche ; sans compte, se connecter).

#### Table des process (`supabase/migrations/20261030150000_processes.sql`)

La base est décrite par des fichiers SQL versionnés dans le dépôt (des « migrations »), et non par des clics dans l'interface de Supabase : on sait exactement ce qui a été créé, et on peut le recréer. Le script peut être relancé sans risque (`if not exists`, `create or replace`, `drop … if exists`).

**Appliquer les scripts SQL (CLI Supabase).** Jusqu'au 17 novembre 2026, chaque script était collé à la main dans l'éditeur SQL de Supabase : un oubli laissait la base en retard sur l'app, et rien ne disait quels scripts étaient passés. Les scripts passent maintenant par la CLI Supabase, depuis le Mac :

- `supabase/config.toml` (créé par `supabase init`, sans aucun secret) dit à la CLI où sont les scripts ;
- la CLI n'est pas installée : `npx --yes supabase@3.2.0` la télécharge (version fixée, la même pour tous). L'installer par Homebrew demande des Command Line Tools à jour, ce qui a échoué sur le Mac de Loïck. Depuis la version 3, chaque commande vise par défaut une base locale (Docker) : `--remote` vise le projet relié ;
- une fois par ordinateur : `npx supabase@3.2.0 login` (dans le navigateur), puis `npx supabase@3.2.0 link --project-ref szcdixoqdlclhzxrrznr` (le mot de passe de la base est demandé et reste sur l'ordinateur ; le lien est gardé dans `supabase/.temp/`, exclu du dépôt) ;
- ensuite, après la fusion d'une PR qui ajoute un script : `npm run db:etat` montre les scripts du dépôt et ceux déjà passés (table `supabase_migrations.schema_migrations`, tenue par Supabase), puis `npm run db:envoyer` passe les nouveaux, dans l'ordre, après confirmation.

**Une seule fois, au passage à la CLI**, il faut lui dire que les 18 scripts collés à la main sont déjà passés, sans les relancer : relancer `20261110150000_source_tableau.sql` remettrait une liste d'origines plus courte, refusée par les process importés en texte. `supabase/verifier-migrations.sql`, collé dans l'éditeur SQL, ne change rien : il dit « oui » pour chaque script dont il trouve la trace (table, fonction ou origine acceptée). Si tout est « oui », `npx supabase@3.2.0 migration repair --status applied <versions> --remote` les marque comme passés. Testé sur un PostgreSQL vide : 18 « NON » avant les scripts, 18 « oui » après, et « NON » pour `source_texte` quand on retire l'origine « texte ».

Pas de GitHub Action pour l'instant : il faudrait donner à GitHub un jeton d'accès Supabase et le mot de passe de la base.

| Colonne | Type | Rôle |
| --- | --- | --- |
| `id` | `uuid` | Identifiant, tiré au hasard par la base (`gen_random_uuid()`) |
| `owner_id` | `uuid` | Compte propriétaire, rempli tout seul avec le compte connecté (`default auth.uid()`). Supprimer le compte supprime ses process (`on delete cascade`) |
| `name` | `text` | Nom, de 1 à 200 caractères hors espaces (contrainte `check`) |
| `source` | `text` | Origine : `drawio`, `scan`, `json`, `tableau` (Excel ou CSV), `bpmn`, `visio` ou `texte`, ou vide. Les valeurs `tableau`, `bpmn`, `visio` et `texte` sont ajoutées par `supabase/migrations/20261110150000_source_tableau.sql`, `20261113000000_source_bpmn.sql`, `20261114000000_source_visio.sql` puis `20261115000000_source_texte.sql` (qui les contient toutes), à appliquer de la même façon ; sans elles, un process importé d'un tableau, d'un fichier BPMN, Visio ou d'un texte reste sur le téléphone et n'est pas envoyé |
| `content` | `jsonb` | Étapes et liens, au format de l'app : `{ "steps": [...], "links": [...] }` ; la base refuse un contenu sans ces deux listes |
| `created_at`, `updated_at` | `timestamptz` | Dates de création et de modification ; `updated_at` est tenue à jour par un déclencheur (`set_updated_at`) |

Un index sur `owner_id` accélère la lecture des process d'un compte. Les étapes sont gardées en JSON plutôt qu'en tables séparées : un process se lit et s'écrit toujours en entier, et son format est déjà celui de l'export JSON.

**Sécurité.** La RLS est activée. Le rôle `anon` (sans connexion) n'a aucun droit sur la table ; le rôle `authenticated` (connecté) a `select`, `insert`, `update` et `delete`, chacun limité par une règle : `(select auth.uid()) = owner_id`. Un compte ne voit, ne crée, ne modifie et ne supprime que ses propres process ; il ne peut pas non plus donner un process à un autre compte (`with check` sur la modification). `auth.uid()` est écrit `(select auth.uid())` pour être calculé une fois par requête, et non une fois par ligne.

<details>
<summary>Tests</summary>

**Test des règles** (`supabase/tests/processes_rls.sql`). Sur un PostgreSQL vide, le script imite Supabase (rôles, `auth.users`, `auth.uid()`), applique la migration deux fois, puis vérifie avec deux faux comptes : A voit son process et `owner_id` est rempli seul ; A ne peut ni créer au nom de B, ni enregistrer un contenu ou un nom invalide, ni donner son process à B ; B ne voit rien et ses modifications ou suppressions n'ont aucun effet ; sans connexion, la lecture est refusée ; supprimer le compte A supprime ses process. Lancé avec PostgreSQL 16 : tout passe, et en remplaçant les règles par `using (true)`, le test échoue bien.

</details>

**Côté app.** `process-row.ts` convertit un process en ligne (`toRow` : nom nettoyé, origine, contenu ; l'identifiant, le propriétaire et les dates sont laissés à la base) et une ligne en process (`fromRow`, qui refuse une ligne sans étapes ni liens). Quatre tests couvrent l'aller-retour. `processes.ts` lit, crée, modifie et supprime les process du compte connecté avec le client Supabase ; la synchronisation (`src/data/cloud-sync.ts`) s'en sert.

## 7. Interface

Couleurs, icône, écran de démarrage et vérifications d'accessibilité.

### Thème

Les couleurs viennent de la maquette et sont rangées dans `src/constants/theme.ts` :

- `Brand` : les deux couleurs du logo, bleu `#007ec5` et marine `#0b2540`.
- `Palettes` : quatre palettes (`ocean`, `aurore`, `menthe`, `corail` ; type `PaletteId`, liste `PALETTES`, par défaut `DEFAULT_PALETTE` = `ocean`), chacune avec `light` et `dark`. Chaque mode donne la même liste de couleurs nommées par leur rôle (type `ThemeColors` : `background`, `surface`, `surfaceMuted`, `field`, `text`, `textSecondary`, `link`, `primary`, `onPrimary`, `primaryBackground`, `accent`, `border`, et les couleurs du diagnostic `success`, `warning`, `danger` avec leur fond). Fonds, textes et diagnostic sont communs aux quatre ; seuls `primary`, `link`, `primaryBackground` et `accent` changent. `Colors` reste un raccourci vers Océan.
- `Radius` (arrondis), `Spacing` (espacements), `Fonts` (polices système, pour le code), `FontFaces` et `fontFaceFor(graisse)` (Plus Jakarta Sans).

Le hook `useTheme()` (`src/hooks/use-theme.ts`) renvoie les couleurs de la palette choisie (`usePalette()`, `src/data/palette-setting.ts`, gardée dans `localStorage` sous `simuflow.palette` ; test : `src/data/__tests__/palette-setting.test.ts`) dans le mode actif, clair ou sombre. Ce mode vient de `useColorScheme()` (`src/hooks/use-color-scheme.ts`, et `.web.ts` pour le rendu statique du web) : le réglage « Apparence » du Profil (`src/data/theme-setting.ts` : `auto`, `light` ou `dark`, gardé dans `localStorage` sous `simuflow.apparence`), ou le mode du téléphone en automatique (`resolveScheme`). Sur iOS et Android, le choix est aussi passé au système (`Appearance.setColorScheme`, `unspecified` pour automatique) pour que le clavier et les fenêtres du système suivent. `_layout.tsx` et `SplashOverlay` utilisent ce hook, jamais celui de React Native directement. `ThemedText` et `ThemedView` l'utilisent, ainsi que la barre d'onglets et les en-têtes de navigation (thème construit dans `src/app/_layout.tsx`). Un écran ne doit jamais écrire une couleur en dur : il prend `useTheme().text`, `useTheme().surface`, etc. Dans les tests, `jest/stockage-memoire.js` remplace `localStorage` (la base SQLite du téléphone n'existe pas) ; test : `src/data/__tests__/theme-setting.test.ts`.

Chaque couleur de texte respecte un contraste d'au moins 4,5:1 sur son fond (règle WCAG AA). C'est pourquoi `primary` en mode clair (`#0078bd`) est un peu plus foncé que le bleu du logo : le texte blanc des boutons reste lisible.

![Apparence : Automatique en clair, Sombre choisi dans le Profil, puis la liste en sombre après rechargement](captures/etape-37-apparence.png)

**Palettes (refonte, étape R1).** Dans les Réglages, le groupe Apparence commence par quatre pastilles (`AppearanceGroup`, boutons radio) : la couleur principale et, dans un quart, la couleur d'accent ; un anneau entoure la palette choisie. Contrastes vérifiés selon WCAG pour chaque palette : texte blanc sur `primary` (4,8:1 au plus bas, Océan), `link` sur le fond, sur `surfaceMuted` et sur `primaryBackground` (5:1 au plus bas). En clair, `link` est un peu plus foncé que `primary` pour cette raison.

![Les quatre palettes : Océan, Aurore dans le Profil, Menthe en sombre, Corail](captures/etape-r1-palettes.png)

**Briques communes (refonte, étape R2).** Les pièces des écrans refaits ensuite, dans `src/components/` :

| Brique | Rôle |
| --- | --- |
| `PressableScale` | Zone à toucher qui se tasse à 96 % sous le doigt (Reanimated, 120 ms). Avec « Réduire les animations » (`useReducedMotion`), elle s'éclaircit seulement. |
| `PrimaryButton` | Bouton de 52 points de haut, coins de 16, texte en gras 800. `variant` : `primary` (plein, couleur de la palette) ou `secondary` (fond teinté, texte couleur lien). Passe par `PressableScale`. |
| `Card` | Carte arrondie (`Radius.large`, 22 points) sur `surface`. Avec `onPress`, toute la carte est un bouton, avec son `accessibilityLabel`. |
| `Badge` | Pastille ; nouveau ton `primary` (fond teinté, texte couleur lien) en plus des tons du diagnostic. |
| `Toggle` | Interrupteur de 52 × 32 : la pastille glisse et le fond passe à `primary`. Rôle `switch` avec son état `checked`. Sans glissement si les animations sont réduites. |
| `HelpButton`, `HelpSheet` | Bouton « ? » rond de 36 points (libellé « Expliquer : … ») qui ouvre une feuille en bas de l'écran (`Modal` transparent, coins `Radius.sheet` de 28) : titre, explication, bouton « Compris ». Elle se ferme aussi en touchant le fond ou par le geste retour ; fondu au lieu de glisser si les animations sont réduites. Remplacera les longues phrases d'aide sous les réglages. |

Ces briques suivent la palette et le mode choisis. Les Réglages s'en servent (R3). Test de composant : `src/components/__tests__/briques.test.tsx`.

![Les briques : le bouton « Lancer la simulation », le bouton « ? » d'Apparence, sa feuille d'explication en Aurore, puis en Menthe sombre](captures/etape-r2-briques.png)

**Police.** Plus Jakarta Sans (paquet `@expo-google-fonts/plus-jakarta-sans`, graisses 400 à 800) est chargée au démarrage par `useFonts` dans `src/app/_layout.tsx` ; l'écran de démarrage reste affiché le temps du chargement, et si elle échoue l'app s'affiche avec la police du système. Chaque graisse est un fichier à part : `ThemedText` lit la graisse demandée et prend le bon fichier (`fontFaceFor`), avec `fontWeight: 'normal'` pour que le système ne grossisse pas le trait une seconde fois. Les en-têtes de navigation l'utilisent aussi (`fonts` du thème de navigation). Sur le web, `--font-display` (`src/global.css`) la nomme en premier. Restent en police système : les champs de saisie et les libellés de la barre d'onglets (repris aux étapes suivantes de la refonte).

### Langue de l'app (`src/i18n/`)

L'app parle français ou anglais. Le réglage « Langue » des Réglages vaut `auto`, `fr` ou `en`. Il est gardé dans `localStorage` sous `simuflow.langue` (rien n'est gardé pour `auto`).

- **Automatique** : `resolveLanguage` prend le français si la langue du téléphone commence par `fr`, l'anglais sinon. La langue du téléphone est lue par `Intl.DateTimeFormat().resolvedOptions().locale` (`device-locale.ts`), intégré à Hermes et aux navigateurs : pas de module natif, donc pas de nouvelle build.
- **Textes** : `messages/fr.ts` est la référence. `messages/en.ts` est typé `Messages` (`typeof fr`) : une clé manquante ou en trop est une erreur TypeScript. Les textes des écrans (liste, fiche, simulation, suivi, éditeur, import, Scanner, export, formulaires, partage, alertes, messages du serveur) sont rangés par écran dans `messages/fr-ecrans.ts` et `messages/en-ecrans.ts` (typé `ScreenMessages`), puis repris dans les deux catalogues. Une valeur est un texte, ou une fonction quand le texte contient un nombre ou un nom (`seeAlerts(2)` donne « Voir les alertes · 2 nouvelles » ou « See alerts · 2 new »). `common.locale` (`fr-FR` ou `en-GB`) sert aux dates et aux heures.
- **Dans un écran** : `const t = useT()`, puis `t.profil.title`. `useT` lit la langue avec `useSyncExternalStore` : changer la langue redessine tout de suite chaque écran ouvert, titres de la barre et onglets compris (`_layout.tsx`, `(tabs)/_layout.tsx` et `.web.tsx`).
- **Nombres, pluriels, dates** : `t.format.num` (virgule en français, point en anglais), `t.format.count(n, t.words.step)` (« 0 étape », « 0 steps » : le pluriel français commence à 2, l'anglais dès que n ≠ 1), `t.dates.moment`, `full`, `short` et `time` (`fr-FR` ou `en-GB`).
- **Hors d'un écran** (messages d'erreur du serveur dans `backend/`, de la synchronisation, de `auth-messages.ts` et `profile.ts`, alertes du partage, rappels et notifications, étapes d'installation) : `getT()`, lu au moment de l'appel. Les fonctions du domaine qui produisent un texte affiché (`describeIssue`, `explainIssue`, `overviewOf`, `formatMoment`, `timingBadge`, `describeRule`, `reviewProblem`, `answerProblem`, `situationMeta`, `detectShareAlerts`) prennent un dernier paramètre `t`, qui vaut `getT()` par défaut.
- **React Compiler** : il mémorise ce qu'un écran calcule à partir de ses entrées. Un appel à `getT()` pendant l'affichage garderait donc l'ancienne langue. Dans un écran, on prend toujours les textes de `useT()` et on les passe aux fonctions d'aide (`syncText(t, status)` dans le Profil, `overviewOf(process, t)` dans la simulation) ; un `useMemo` qui calcule un texte a `t` dans ses dépendances.
- **Version web** : la page annonce sa langue (`document.documentElement.lang`), pour les lecteurs d'écran et la traduction du navigateur.

**Ce qui reste en français.** Tous les écrans sont traduits. Restent en français :
- le contenu importé (noms, étapes, acteurs, questions d'un formulaire), qui reste tel qu'il a été écrit ;
- les quatre process d'exemple et l'exemple du texte à coller, dont le format (« 2. Acteur : intitulé (2 JO) → 4 ») est lu en français ;
- les remarques détaillées des modèles de lecture des tableaux Excel (`import/tableau/modeles/`), et la valeur « Oui » ou « Non » gardée pour une question oui / non (l'écran affiche « Yes » ou « No ») ;
- le contenu des fichiers exportés (PDF, draw.io, BPMN, JSON), sauf le diagnostic et les familles de chemins du PDF, écrits dans la langue de l'app ;
- les mots qui remplacent une donnée anonymisée (« Service A », « [masqué] »).

**Tests.**
- Dans Jest, `jest/langue-fr.js` remplace la langue du téléphone par `fr-FR` (`moduleNameMapper`) : les tests lisent l'app en français, quelle que soit la machine.
- `src/i18n/__tests__/i18n.test.ts` vérifie :
  - la langue automatique ;
  - les mêmes clés, types et longueurs de listes dans les deux catalogues, sans texte vide ;
  - le changement de langue sur les messages (connexion, profil, rôle, pluriel) et sur les écrans (nombres, pluriels, dates, règle de lecture, avis à revoir, suivi de validation).
- `src/components/__tests__/langue-ecran.test.tsx` passe l'écran de connexion en anglais, avec son message d'erreur, puis le remet en français.

![Langue : la présentation et la connexion en anglais sur un téléphone en anglais, le réglage Langue du Profil, puis Français choisi](captures/etape-44-langue.png)

![L'app en anglais : la liste, la fiche d'un process, la simulation et l'import](captures/etape-45-anglais.png)

### Identité de l'app : icône, écran de démarrage, identifiant

**Identifiant.** `fr.simuflow.app`, le même sur iOS (`ios.bundleIdentifier`) et Android (`android.package`), dans `app.json`. C'est le nom unique de l'app pour le téléphone et pour les stores : il ne doit plus changer. Il remplace `com.anonymous.simuflow` du modèle Expo ; le téléphone voit donc une nouvelle app. L'ancienne, et les process gardés seulement sur le téléphone, ne sont pas repris. Les process synchronisés reviennent à la connexion.

**Icônes** (`assets/images/`), tirées du tracé SVG du logo (`docs/logo/`) :

| Fichier | Usage |
| --- | --- |
| `icon.png` (1024 px) | Icône iOS et icône par défaut : symbole sur fond blanc, iOS arrondit les coins |
| `android-icon-foreground.png` | Icône adaptative Android : symbole sur fond transparent, réduit pour tenir dans la zone toujours visible (le téléphone découpe un rond, un carré arrondi…) ; le fond est la couleur `#ffffff` |
| `android-icon-monochrome.png` | Icônes à thème d'Android 13 et plus : symbole noir, le système le recolore |
| `splash-icon.png` | Logo de l'écran de démarrage : symbole dans sa tuile blanche arrondie |
| `favicon.png` | Version web |

![L'icône sur iOS et Android, et l'écran de démarrage en mode clair et sombre](captures/etape-9-identite.png)

<details>
<summary>Détail</summary>

Les images et le code du modèle Expo (logos Expo et React, `animated-icon`, `scripts/reset-project.js`) sont supprimés.

**Écran de démarrage.** Le plugin `expo-splash-screen` (dans `app.json`) affiche `splash-icon.png` (120 de large) sur le fond de l'app : `#f3f6fa` en mode clair, `#0c121b` en mode sombre (les fonds de la refonte) (option `dark`). C'est un écran natif, montré avant que le JavaScript soit chargé. Ensuite `SplashOverlay` (`src/components/splash-overlay.tsx`, monté dans `src/app/_layout.tsx`) affiche le même logo sur le même fond, cache l'écran natif (`SplashScreen.hideAsync()`) et s'efface en fondu de 300 ms. Avec « Réduire les animations », il disparaît sans fondu (`useReducedMotion`). Sur le web, il ne fait rien (`splash-overlay.web.tsx`).

Une modification de ces fichiers ou d'`app.json` demande de régénérer le dossier `ios/` puis de recompiler l'app (voir « Build de développement »). L'écran de démarrage dure le temps du chargement, sans attente ajoutée : dans un build de développement, Metro charge vite et il ne reste visible qu'un instant.

</details>

### Accessibilité

À refaire à chaque nouvel écran, et pour l'audit croisé du TP.

| Point vérifié | Comment | État |
| --- | --- | --- |
| Contrastes | Chaque couleur de texte sur son fond, pour les quatre palettes, en clair et en sombre, calculée selon WCAG : tous au-dessus de 4,5:1 (le plus bas : texte blanc sur le bouton Océan, 4,8:1) | OK |
| Lecteur d'écran | Cartes, tuiles, anomalies et étapes lues d'un bloc ; boutons et champ de recherche nommés ; titres marqués comme en-têtes | OK |
| Zones à toucher | Au moins 44 × 44 points (boutons, « Voir », options de démo, bouton « + », sources et pages de l’import, modes et boutons de la simulation) | OK |
| Grande taille de texte | Aucune hauteur fixe sur les textes. À partir de ×1,5 (`useLargeText`, `src/hooks/use-large-text.ts`, d'après `fontScale`), les tuiles du détail passent une par ligne, les modes de la simulation sur deux lignes et son schéma rapetisse. Les textes dans une case de taille fixe sont plafonnés (`maxFontSizeMultiplier` : initiales du Profil, formats de l'export, coche) | Vérifié sur le web avec un texte ×2 ; à vérifier sur l'iPhone |
| Animations | Coupées avec « Réduire les animations » | OK |
| Mode sombre | Toutes les couleurs viennent de `useTheme()` | OK |

![Texte agrandi (×2) : le détail d'un process, tuiles empilées, et la simulation, modes sur deux lignes](captures/etape-13d-grands-textes.png)

Pour tester sur l'iPhone : Réglages > Accessibilité > VoiceOver ; Réglages > Accessibilité > Affichage et taille du texte > Police plus grande ; Réglages > Accessibilité > Mouvement > Réduire les animations.

## 8. Tests et CI

Trois niveaux de tests : unitaires sur le cœur en TypeScript pur (dans les dossiers `__tests__/` à côté du code, décrits dans chaque partie), tests de composants qui lisent l'écran comme un utilisateur, et un test de bout en bout sur la vraie app. Les règles d'accès de la base ont leurs propres tests SQL (`supabase/tests/`, voir [Backend Supabase](#backend-supabase-srcbackend-supabase)). Les tests Jest (unitaires et composants) sont lancés à chaque pull request ; les tests SQL et le test de bout en bout se lancent à la main (PostgreSQL local, Simulateur iOS).

### Tests de composants (`src/components/__tests__/`)

Les tests unitaires vérifient des fonctions ; un test de composant affiche un vrai composant, comme sur le téléphone, puis le lit et le touche comme le ferait un utilisateur : par son texte et son rôle d'accessibilité (« bouton », « titre »), jamais par son code. Bibliothèque : React Native Testing Library (`@testing-library/react-native`, avec `test-renderer`), dans Jest avec `jest-expo`.

- **`state-message.test.tsx`** : le message des états « vide » et « erreur » de la liste. Le titre est annoncé comme un titre, le message et le bouton sont affichés, et toucher le bouton lance l'action (deux tests).
- **`parallel-branches.test.tsx`** : les tâches en parallèle dans la carte de la Simulation. Une ligne par branche avec son acteur, toucher « Étape suivante » avance la bonne branche, et la jonction dit ce qu'elle attend encore (deux tests).
- **`process-card.test.tsx`** : la carte d'un process dans la liste, avec le process fictif de demande de matériel. Elle affiche le nom, « 6 étapes · 1 décision · 4 acteurs » et « Aucune anomalie » ; avec une étape isolée, « 1 avertissement » ; avec `sharedBy`, « Partagé par Hugo » ; et la toucher ouvre le détail du process (`router.push` vers `/process/[id]`, remplacé par une fonction espion) (quatre tests).
- **`accueil-ecran.test.tsx`** : l'accueil, avec la liste, le suivi et la session remplacés par des valeurs fixes. Il dit « Bonjour Sans compte », montre « Vos process » et les filtres avec leur nombre (pas de « Partagés » sans partage) ; « À corriger » ne garde que le process qui a un avertissement ; « Reprendre » ouvre le suivi en cours ; la cloche ouvre les alertes et « Nouveau » l'import ; puis les états : squelette, « Réessayer » qui relance, liste vide dont « Voir les exemples » réactive le réglage, et bandeau hors ligne (huit tests).
- **`situation-list.test.tsx`** : la liste des situations d'un workflow SLA / OLA (voir [Importer](#importer-srcappimporttsx)).
- **`form-field.test.tsx`**, **`formulaire-ecran.test.tsx`**, **`formulaire-modifier-ecran.test.tsx`** : une question de formulaire, l'écran du formulaire et son éditeur (voir [Formulaire](#formulaire-srcappformulairetsx-srcappformulaire-modifiertsx)).
- **`onglet-projets-ecran.test.tsx`** : l'onglet Projets, ses sections, son filtre et son état vide.
- **`equipe-projet-ecran.test.tsx`** : l'équipe d'un projet, vue par le chef puis par un collaborateur (voir [Projets](#projets-srcdataproject-storets-srcappprojet)).
- **`projet-ecran.test.tsx`** : créer un projet (nom obligatoire), y ranger un process, le voir dans le projet, puis supprimer le projet sans perdre le process (voir [Projets](#projets-srcdataproject-storets-srcappprojet)).
- **`export-anonyme-ecran.test.tsx`** : l'export d'un JSON anonymisé (voir [Export](#export-srcexport-srcappexportidtsx-maquette-écran-12)).
- **`connexion-ecran.test.tsx`** : l'écran Connexion. Au premier lancement, « Continuer sans compte » et une connexion réussie mènent à la présentation ; ouvert depuis l'app, une croix le ferme ; le mot de passe s'affiche à la demande.
- **`liens-acteurs.test.tsx`** : les liens d'acteur dans Partager. Chaque lien montre sa date de fin ; un lien expiré n'a plus « Envoyer », se prolonge, puis s'envoie de nouveau (voir [Expiration des liens d'acteur](#expiration-des-liens-dacteur-supabasemigrations20261125000000_liens_expirationsql)).

Les autres tests de composants sont décrits avec leur écran : `briques.test.tsx` (boutons, cartes, interrupteur, « ? »), `reglages-ecran.test.tsx`, `profil-ecran.test.tsx`, `langue-ecran.test.tsx`, `partage-ecran.test.tsx`, `ma-partie-ecran.test.tsx`, `lien-ecran.test.tsx`, `tableau-de-bord-ecran.test.tsx`… En tout, au 17 novembre 2026 : 101 fichiers de tests Jest (unitaires et composants) et 584 tests, plus 13 scripts de tests SQL et un test Maestro.

`theme.ts` importe `global.css` (pour le web) ; Jest ne sait pas lire le CSS, donc `package.json` le remplace par un module vide (`moduleNameMapper` vers `jest/style-vide.js`). De même, `expo-sqlite/localStorage/install` (le `localStorage` du téléphone, en SQLite) est remplacé par `jest/stockage-memoire.js`, un `localStorage` en mémoire. Reanimated n'a pas de module natif dans Jest : `jest/reanimated.js` (`setupFiles`) le remplace par une version immobile, où les valeurs prennent tout de suite leur état final et les composants animés sont les composants ordinaires. Avec React Native Testing Library 14, `fireEvent` se termine de façon asynchrone : l'écrire `await fireEvent.press(…)`. Ces tests tournent avec les autres : `npm test`, et dans la CI.

### Test de bout en bout (`.maestro/`)

Un test de bout en bout pilote la vraie app, installée dans le Simulateur iOS, comme le ferait un utilisateur : il touche l'écran et vérifie ce qui s'affiche. Outil : [Maestro](https://maestro.dev), qui lit un fichier YAML d'actions et trouve les éléments par leur texte ou leur libellé d'accessibilité.

**`simuler-un-process.yaml`** : ouvrir l'app, passer la présentation du premier lancement si elle s'affiche, attendre la liste, toucher « Demande d’accès », descendre jusqu'à « Lancer la simulation », avancer deux fois (« Étape suivante »), choisir « oui » à « Accès justifié ? », avancer encore, puis vérifier « Fin atteinte » et « 5 étapes · 2 JO ». Le parcours traverse trois écrans (Liste, Détail, Simulation), la navigation, le moteur de simulation et le calcul des délais. Il ne vide pas les données de l'app : les process de démonstration sont toujours dans la liste.

<details>
<summary>Détail</summary>

**Lancer sur le Mac** (une fois : Java et Maestro, avec Homebrew) :

```bash
brew install openjdk@17
brew tap mobile-dev-inc/tap
brew install mobile-dev-inc/tap/maestro
```

Puis, l'app installée dans le Simulateur (`npm run ios:simulateur`) et `npx expo start` en marche dans un terminal, dans un autre terminal : `npm run e2e`. Maestro affiche chaque action en vert ou en rouge.

Résultat sur le Simulateur iOS : `[Passed] Simuler un process pas à pas (16s)`. Le parcours avait d'abord été rejoué dans la version web avec Playwright (mêmes libellés). Un disque presque plein empêche de compiler pour le Simulateur (« No space left on device ») : il faut environ 10 Go libres. Maestro ne tourne pas dans la CI GitHub, qui n'a pas de Simulateur iOS.

</details>

### Vérifications automatiques (CI)

`.github/workflows/verifications.yml` lance, à chaque pull request et à chaque push sur `main`, sur un serveur GitHub (Ubuntu, Node 22), avec un accès en lecture seule au dépôt (`permissions: contents: read`) :

1. `npm ci` : installe exactement les versions de `package-lock.json` ;
2. crée `expo-env.d.ts`, qui n'est pas versionné (en local, `npx expo start` le crée) ;
3. `npx tsc --noEmit` : les types ;
4. `npx expo lint` : l'analyse du code ;
5. `npx jest --ci` : les tests.

Le résultat s'affiche sur la pull request (« Vérifications / verifier ») : vert, on peut fusionner ; rouge, le journal du job dit quelle étape a échoué. Les types des routes (`.expo/types/`) ne sont pas générés en CI ; sans eux, les liens sont vérifiés comme du texte simple.

### Garder le serveur éveillé

Avec l'offre gratuite, Supabase met le projet en pause quand la base ne reçoit aucune requête pendant environ 7 jours : l'app affiche alors « serveur injoignable » jusqu'à un clic sur « Restore » dans le tableau de bord Supabase. `.github/workflows/garder-serveur-eveille.yml` l'évite : chaque jour à 6 h 17 UTC (et à la main par « Run workflow »), il appelle `link_open` avec un lien qui n'existe pas. La base cherche le lien et répond `P0002` (lien inconnu) : rien n'est lu ni écrit, mais la requête compte comme une activité. `/auth/v1/health` ne suffirait pas : il ne passe pas par la base.

- Il lit l'adresse et la clé publique dans `src/backend/config.ts` (aucun secret, jamais la clé `service_role`). Renommer ces deux constantes casse le workflow.
- Trois essais à une minute d'intervalle ; si la base ne répond toujours pas (projet déjà en pause), le job échoue et GitHub envoie un e-mail.
- GitHub désactive les workflows planifiés d'un dépôt public après 60 jours sans commit : le réactiver dans l'onglet Actions (« Enable workflow »).

## 9. Build et publication

Comment l'app est compilée, installée, mise à jour et publiée sur le web.

### Build de développement

L'app se teste avec un build de développement compilé par Xcode, et non avec Expo Go : le module natif de lecture de texte (Kotlin et Swift) ne peut pas tourner dans Expo Go. `npx expo run:ios` génère le dossier `ios/` (génération native continue), le compile et lance l'app. Les dossiers `ios/` et `android/` ne sont pas versionnés : la configuration native passe par `app.json` et les plugins de configuration.

#### Compilation et nettoyage

Avant de compiler, `scripts/ios.sh` lance `npx expo install --check` et s'arrête si des paquets ne correspondent pas aux versions attendues par le SDK Expo (vérification sautée sans réseau). Sans ce contrôle, la compilation réussit mais l'app plante au lancement : les modules natifs Expo sont précompilés, et un module construit pour une version plus récente d'`ExpoModulesCore` ne trouve pas ses symboles (« Symbol not found … ExpoModulesCore » dans le rapport de crash). Correction : `npx expo install --fix`, puis `cd ios && pod install`.

<details>
<summary>Détail</summary>

`scripts/ios.sh` lance ensuite `npx expo run:ios` (avec les options passées, par exemple `--device`). Les fichiers intermédiaires de Xcode (plusieurs Go) sont gardés : la compilation suivante ne recompile que ce qui a changé, en une minute environ au lieu de plusieurs. Si le disque a moins de 10 Go libres, le script le signale avant de compiler.

**Quand recompiler.** Seulement après l'ajout d'un module natif (une bibliothèque avec du code Swift ou Kotlin) ou un changement d'`app.json`. `npx expo run:ios` ne régénère pas un dossier `ios/` qui existe déjà : après un changement d'`app.json` (icône, écran de démarrage, identifiant, permissions), lancer d'abord `npx expo prebuild --clean --platform ios`, puis choisir à nouveau l'équipe de signature dans Xcode. Pour le reste, l'app déjà installée suffit : `npx expo start`, puis ouvrir l'app, et Metro envoie le nouveau code JavaScript en quelques secondes.

**Nettoyage.** `npm run nettoyer` lance `scripts/nettoyer-ios.sh`, qui ne fait rien hors de macOS et supprime :

- `~/Library/Developer/Xcode/DerivedData/SimuFlow-*` : les fichiers compilés par Xcode pour ce projet ;
- le contenu de `ios/build`, sauf `ios/build/generated` : ce dossier contient le code natif que React Native génère pendant `pod install` (codegen). S'il est effacé, la compilation suivante échoue avec « Build input file cannot be found … ReactCodegen », et il faut relancer `cd ios && pod install` ;
- les caches Metro dans le dossier temporaire (`metro-*`, `haste-map-*`) ;
- les simulateurs iOS devenus inutilisables (`xcrun simctl delete unavailable`).

Il affiche ensuite l'espace libéré. Le dossier `ios/` et ses `Pods` sont gardés : `ios/` contient la signature (équipe Apple choisie dans Xcode), et garder les `Pods` évite de les retélécharger. Contrepartie : la compilation suivante repart de zéro et prend quelques minutes.

</details>

### Build installable (EAS Build)

EAS Build compile l'app sur les serveurs d'Expo, sans Xcode ni Android Studio. Le projet appartient au compte Expo `milock` (`owner` dans `app.json`) ; `npx eas-cli@latest init` le relie à un projet EAS et ajoute son identifiant (`extra.eas.projectId`) dans `app.json`.

`eas.json` définit deux profils :

| Profil | Pour quoi | Résultat |
| --- | --- | --- |
| `preview` (canal `preview`) | Tester l'app sans câble, la faire essayer à d'autres | Android : un fichier APK à installer directement ; iOS : build interne (voir limite ci-dessous) |
| `production` (canal `production`) | Stores, plus tard | AAB Android, IPA iOS ; numéro de build augmenté à chaque fois (`autoIncrement`, version gardée par EAS : `appVersionSource: remote`) |

Contrairement au build de développement, un build `preview` contient le JavaScript : il s'ouvre sans Metro ni Mac allumé.

```bash
npx eas-cli@latest login                                   # une fois
npx eas-cli@latest init                                    # une fois : relie le projet
npx eas-cli@latest build --platform android --profile preview
```

À la fin, EAS affiche un lien et un QR code : ouvert sur un téléphone Android, il télécharge l'APK à installer (autoriser l'installation depuis le navigateur). La clé de signature Android est créée et gardée par EAS, pas dans le dépôt.

#### Mises à jour à distance (EAS Update)

`expo-updates` permet d'envoyer un nouveau JavaScript (code et images) à l'app déjà installée, sans nouveau build. Dans `app.json` :

- `updates.url` : l'adresse du service de mises à jour du projet EAS (`https://u.expo.dev/<projectId>`) ;
- `runtimeVersion` avec la règle `appVersion` : une mise à jour n'est proposée qu'aux builds de la même `version` (1.0.0). Après l'ajout d'un module natif, il faut changer `version` et refaire un build : une mise à jour JavaScript ne peut pas ajouter de code natif.

Dans `eas.json`, chaque profil de build a son canal (`channel`) : `preview` ou `production`. Un build écoute son canal. Un build compilé sur le Mac (`npx expo run:ios --configuration Release`) ne passe pas par `eas.json` : il prend le canal de `updates.requestHeaders` dans `app.json` (`expo-channel-name` : `preview`). Sans ce réglage, il ne reçoit aucune mise à jour. Un build EAS remplace ce canal par celui de son profil.

```bash
npx eas-cli@latest update --channel preview --message "Correction du texte de l'import"
```

Au lancement, l'app vérifie s'il y a une mise à jour, la télécharge en arrière-plan et l'applique au lancement suivant (comportement par défaut). Les builds de développement (Xcode, Metro) ne l'utilisent pas. Dans la section « À propos » des Réglages, `AboutGroup` (`src/components/settings-screen.tsx`) affiche la version (`expo-constants`) et, si l'app tourne sur une mise à jour, sa date (`Updates.createdAt`, `Updates.isEmbeddedLaunch`).

![La version de l'app en bas du Profil](captures/etape-9-version.png)

**Limite iOS.** Installer un build EAS sur un iPhone (distribution interne ou TestFlight) demande un compte Apple Developer payant (99 $ par an). Avec le compte Apple gratuit, l'iPhone garde le build de développement compilé par Xcode, valable 7 jours.

### Version web (`https://mloick.github.io/SIMUFLOW/app/`)

Pas de code à part : c'est l'app elle-même, exportée pour le navigateur par `npx expo export -p web` (React Native Web). Ce qui la règle, dans `app.json` :

- `web.output: "single"` : une seule page `index.html` et ses scripts, sans serveur. L'app n'a pas de route d'API, un hébergement de fichiers suffit.
- `experiments.baseUrl: "/SIMUFLOW/app"` : les adresses des scripts et des écrans commencent par ce chemin, celui de l'app sur GitHub Pages. `app.config.js` ne le garde que si la variable `SIMUFLOW_WEB` est définie, ce que fait `npm run export:web` : dans une version Release native (`npx expo run:ios --configuration Release`), Metro mettrait ce chemin devant celui des images intégrées à l'app, et la compilation échouerait (« ENOTDIR … SimuFlow.app/SIMUFLOW/app/assets »).

![Le guide d'installation dans la présentation : iPhone (clair) et Android (sombre)](captures/etape-18-installer-web.png)

<details>
<summary>Détail</summary>

**Web app (ajout à l'écran d'accueil).** Le dossier `public/` est copié tel quel dans l'export :

- `public/index.html` remplace la page de base d'Expo (Expo prend ce fichier s'il existe) : langue `fr`, description, lien vers le manifeste, icône Apple (`apple-touch-icon`), nom court sous l'icône (`apple-mobile-web-app-title` : « SimuFlow »), plein écran sur iPhone (`apple-mobile-web-app-capable`), couleur de la barre d'état et fond de la page en clair et en sombre (pas de flash blanc au lancement).
- `public/manifest.webmanifest` : nom, adresse de départ et périmètre (`/SIMUFLOW/app/`), affichage `standalone` (sans barre du navigateur), portrait, couleurs, icônes 192 et 512 px, et une version « maskable » (marge de 10 %) qu'Android peut découper en rond.
- `public/icones/` : les icônes, tirées de `assets/images/icon.png` (180 px pour l'iPhone, 192 et 512 px).

**Guide d'installation.** Dans un navigateur, la présentation du premier lancement a une deuxième page, « Installez SimuFlow », avec les gestes pour ajouter l'app à l'écran d'accueil. `src/utils/install-guide-platform.web.ts` lit l'appareil dans `navigator` et `src/utils/install-guide.ts` (fonctions pures, testées) choisit les étapes : iPhone ou iPad (Safari : ••• puis Partager, « Sur l'écran d'accueil », « Ajouter » ; un iPad récent se présente comme un Mac tactile), Android (Chrome : ⋮, « Ajouter à l'écran d'accueil » ou « Installer l'application »), ou ordinateur (ouvrir le lien sur le téléphone, ou « Installer » dans Chrome et Edge). La page n'apparaît pas quand la web app est déjà ouverte depuis l'écran d'accueil (`display-mode: standalone`, ou `navigator.standalone` sur iPhone), ni sur téléphone dans l'app native (`install-guide-platform.ts` rend `null`). Elle n'a pas d'icône, pour que les trois étapes tiennent sur l'écran d'un téléphone.

Les adresses y sont écrites en entier (`/SIMUFLOW/app/…`) : la même page sert aussi de `404.html` à la racine du site, où un chemin relatif ne marcherait pas. Chrome confirme que l'app est installable (aucune erreur d'installabilité ni de manifeste). Il n'y a pas de service worker : l'app web a besoin du réseau pour s'ouvrir.

**Ouvrir un écran par son adresse.** GitHub Pages ne connaît que des fichiers : `/SIMUFLOW/app/process/gestion-incident` n'en est pas un. La publication copie donc `index.html` en `404.html` à la racine du site. Pour toute adresse inconnue, GitHub Pages sert cette page : l'app démarre et Expo Router ouvre l'écran demandé. Le rechargement d'une page et les liens partagés marchent ainsi.

**Ce qui change dans le navigateur.** Les données sans compte sont dans le stockage local du navigateur (`localStorage`), la session aussi (`secure-session-storage.web.ts`). Les fichiers exportés sont téléchargés, le PDF passe par la fenêtre d'impression. Le Scanner lit la photo dans le navigateur (voir « Scanner dans la version web »), et les notifications ne sont pas disponibles (les Réglages le disent). Pour « Mot de passe oublié », l'adresse de retour est celle de la version web (`https://mloick.github.io/SIMUFLOW/app/nouveau-mot-de-passe`) : elle doit être autorisée dans Supabase (Authentication > URL Configuration > Redirect URLs : `https://mloick.github.io/SIMUFLOW/**`), et Site URL doit être `https://mloick.github.io/SIMUFLOW/app/` (pas `http://localhost:3000`, la valeur par défaut). La page s'ouvre grâce à `404.html`, copie de l'app.

**Vérifié** avec Playwright sur l'export servi comme sur GitHub Pages (même chemin, même page 404) : accueil du site, bouton « Ouvrir l'app web », présentation, liste, détail, simulation, Profil, Scanner, et rechargement d'un écran par son adresse, sans erreur dans la console.

![Version web : l'accueil du site, la liste, la simulation et le Scanner dans le navigateur](captures/etape-16-version-web.png)

**Dans l'app.** `src/constants/links.ts` donne `SITE_URL` et `PRIVACY_URL`. Les Réglages (« À propos ») et l'écran de création de compte ouvrent la politique dans le navigateur intégré (`WebBrowser.openBrowserAsync`, `expo-web-browser`). À la création du compte, une phrase dit où sont gardées les données avant l'envoi.

![Le site : accueil et politique de confidentialité en clair, accueil en sombre](captures/etape-14a-site.png)

![Dans l'app : le lien du Profil, et la phrase sous « Créer mon compte »](captures/etape-14a-liens-app.png)

</details>

### Site, politique de confidentialité et manuel (`docs/site/`)

Des pages HTML statiques, sans script, en clair et en sombre (`prefers-color-scheme`) et lisibles sur téléphone : l'accueil en français (`index.html` : ce que fait l'app, pour qui, ses données) et sa version anglaise (`en/index.html`, publiée sur https://mloick.github.io/SIMUFLOW/en/, qui reprend les images et le style du dossier parent avec `../`) ; chaque page a un lien « English » / « Français » en haut et en bas, et des balises `hreflang` vers l'autre ; la politique de confidentialité (`confidentialite.html`, mise à jour le 22 novembre 2026 : chaque donnée, pourquoi, où elle est gardée, y compris le profil, les projets et partages, les avis de relecture et les liens d'acteur ; autorisations ; services utilisés, Supabase et Expo ; durée ; droits et suppression du compte), avec sa traduction anglaise `en/privacy.html` ; la version française fait foi. Contact : les tickets GitHub du projet, pour ne pas publier d'adresse e-mail.

**Manuel d'utilisation** (`docs/site/manuel/`). Une page unique, `index.html`, publiée sur https://mloick.github.io/SIMUFLOW/manuel/ et liée depuis l'accueil du site. Elle ne charge que la police Plus Jakarta Sans (Google Fonts) ; le reste (styles, script, logo) est dans la page. Ses images sont dans `img/` : un écran par fichier, en WebP de 600 px de large, tirés des captures de `docs/captures/` et du kit de présentation. **Version anglaise** : `docs/site/en/manual/index.html`, publiée sur https://mloick.github.io/SIMUFLOW/en/manual/, est une copie traduite de la page (mêmes styles, même script, mêmes identifiants de guides, donc `en/manual/#partager` ouvre le même guide) ; elle prend ses images dans `../../manuel/img/` (captures de l'app en français pour l'instant) et le dit en tête des guides. Les deux pages se lient (« English » / « Français », balises `hreflang`) et partagent les mêmes clés `localStorage`. Le contenu est écrit dans le script, en tableaux : `CHAPTERS` (7 chapitres), `G` (20 guides, chacun avec ses étapes et l'image de chaque étape), `ROLES` (3 parcours : « Je pilote un projet », « On m'a demandé de valider », « Je veux juste essayer »), `LEX` (lexique) et `FAQ`. La page les affiche : recherche sans accents sur les guides, le lexique et la FAQ ; un guide s'ouvre dans une fenêtre (`<dialog>`) en pas à pas ; une adresse comme `manuel/#partager` ouvre directement le guide « partager ». En haut, une mini-simulation jouable d'un process fictif (« Demande de matériel », SLA 10 JO) dessinée en SVG. Les guides cochés « C'est fait », le parcours choisi et le thème forcé sont gardés dans le navigateur (`localStorage`, clés `sf-done`, `sf-role`, `sf-theme`). Clair et sombre suivent le système ; le bouton lune force l'un ou l'autre.

**Publication.** `.github/workflows/site.yml` assemble le site (`docs/site/` avec ses sous-dossiers, donc le manuel, le logo `docs/logo/` et la capture de la simulation) avec la version web de l'app (voir plus bas), et le publie sur GitHub Pages à chaque push sur `main` qui touche le site ou l'app (`docs/site/`, `src/`, `assets/`, `public/`, `modules/`, `app.json`, `package.json`, `package-lock.json`), ou à la main (« Run workflow »). Adresse : https://mloick.github.io/SIMUFLOW/. **À faire une fois** dans le dépôt : Settings > Pages > Build and deployment > Source : « GitHub Actions ». L'accueil a quatre boutons : « Ouvrir l'app web », « Installer sur le téléphone », « Manuel d'utilisation » et « Vos données ».

### Fichiers exclus du dépôt

Le `.gitignore` exclut, en plus des fichiers générés :

- les secrets : `.env` et ses variantes (sauf `.env.example`), clés et certificats (`*.key`, `*.p8`, `*.p12`, `*.pem`, `*.jks`, `*.keystore`, `*.mobileprovision`), `credentials.json`, `google-services.json`, `GoogleService-Info.plist` ;
- l'état local de Claude Code : le dossier `.claude/` et `CLAUDE.local.md`. `CLAUDE.md` et `AGENTS.md` restent versionnés, car ils portent les règles du projet.

## 10. Mise à jour de la documentation

Les fichiers `README.md`, `README.fr.md`, `docs/technique.md`, `docs/fonctionnalites.md` et le manuel `docs/site/manuel/index.html` sont tenus à jour de deux façons :

1. **Règle `CLAUDE.md`** : quand Claude modifie le code, il met ces documents à jour dans la même pull request.
2. **Robot GitHub** (`.github/workflows/documentation.yml`) : à chaque push qui touche le code, Claude relit les changements et met la documentation à jour sur la même branche. Il a besoin du secret `CLAUDE_CODE_OAUTH_TOKEN` dans les réglages du dépôt.
