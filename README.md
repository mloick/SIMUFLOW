<p align="center"><img src="docs/logo/simuflow-logo.svg" width="320" alt="SimuFlow"></p>

<p align="center"><b>Test a business workflow before your users do.</b><br>Import a diagram or photograph a table, see what is broken, then walk through it step by step.</p>

<p align="center">
  <a href="https://github.com/mloick/SIMUFLOW/actions/workflows/verifications.yml"><img src="https://github.com/mloick/SIMUFLOW/actions/workflows/verifications.yml/badge.svg" alt="Checks"></a>
  <a href="https://mloick.github.io/SIMUFLOW/app/"><img src="https://img.shields.io/badge/try_it-in_the_browser-007ec5" alt="Try it in the browser"></a>
  <img src="https://img.shields.io/badge/Expo_SDK-58-000020" alt="Expo SDK 58">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6" alt="TypeScript strict">
  <img src="https://img.shields.io/badge/iOS_·_Android_·_Web-555" alt="iOS, Android, Web">
</p>

<p align="center"><a href="README.fr.md">Français</a> · English</p>

<p align="center"><img src="docs/captures/etape-6b-schema.png" width="840" alt="Step-by-step simulation: the diagram lights up and each decision asks which branch to follow, in light and dark mode"></p>

SimuFlow is a mobile app that turns a business workflow into an interactive, checked walkthrough. It runs on iPhone, Android and [in the browser](https://mloick.github.io/SIMUFLOW/app/). Version 1.0, a personal project by Loïck, designed and built solo. All examples in the app and the docs are fictional.

## In five lines

- **For whom**: any project manager and their team, in any field (IT, logistics, HR, purchasing, finance, customer service…), who model a process and need everyone involved to validate it. An IT support workflow is just one example among many.
- **Problem**: a static diagram is hard to validate. Dead ends, one-way decisions and inconsistent delays show up too late, once the workflow is live.
- **Promise**: SimuFlow makes them visible in under a minute, lets you replay the process branch by branch, and has each actor validate their part, across all the processes of a team project.
- **Three key screens**: Detail (diagnostic), Simulation (step by step), Scanner (from a photo to a process).
- **Three phone features**: the camera with on-device text recognition (a native module in Swift and Kotlin), local deadline reminders, and Siri shortcuts (App Intents in Swift).

## Features

- **Import** a draw.io, BPMN 2.0, Visio (`.vsdx`), JSON, Excel or CSV file, paste a process **written as text** (one line per step), or **photograph** a process table. In draw.io, small “SLA 6 BD” and “OLA 2: 3 BD” badges are read as the process SLA and as the time of the matching task. A draw.io with several pages linked to a form opens the page that matches the answer (or the form's name). A form template can be tested with or without its workflow: the “Form / Workflow” switch simulates the workflow alone, and “Import the workflow only” turns it into a process. “Import the form only” opens the form without its workflow, and a linked workflow is changed or unlinked from a single “Edit” button. Its “Fulfillment flow” sheet can give parallel tasks (sequences “3a” and “3b”), each task's OLA and the workflow's SLA (“OLA (jours)” and “SLA (jours)” rows); when each task starts with a form choice (“Case – action”), the cases become one workflow that starts with that choice, and every path of every case is shown. A workbook with situations makes one workflow per family (a rubric), with its situations as the first choice, and the form’s answer opens the right one. Several workflows from one file (pages, sheets, rubrics) are ticked one by one and can go straight into a new or existing project.
- **Diagnose**: dead ends, unreachable steps, paths that never finish, one-way decisions, unlabelled branches.
- **Correct** the process in a simple editor, as a timeline or on the diagram (including turning several exits into parallel branches, with the join added where they meet); the app learns reading rules from your corrections.
- **Simulate** step by step, or see every path at once with the critical path. **Parallel tasks** (BPMN parallel gateways): several teams move forward at the same time, in any order; the step that joins them waits for all branches, and the time counted is the longest branch's. The simple, complex and all-cases views, the path count and the PDF count every branch too. They are read from BPMN files, and from draw.io when a diamond is labelled “+” or “En parallèle”; nothing is guessed. During a simulation, the pencil opens the editor on the workflow (a form's workflow too): add a card or an arrow, change a group, a time or the SLA, then come back to the same step with the changes, for example while presenting to the teams concerned.
- **Export** as PDF (with a plain-language summary of each case), draw.io, BPMN 2.0 or JSON, anonymised if needed.
- **Build a form in a ticketing tool**: from a form, export a Catalog Builder sheet (PDF, each value to copy in its own box, or Markdown text) that follows the ServiceNow Catalog Builder screens in order, with their English labels: item, questions with their type and choices, UI policies from the display conditions, catalog and access, then the checks before submitting and the points still to check. The sheet itself is written in French.
- **Follow a real request** with deadlines in French working days and a reminder on the due date; with parallel tasks, each branch has its own card, deadline and timer.
- **Time limits mode (SLA / OLA)**: each step has its time for its team (OLA) and the process its time promised to the customer (SLA), read from the imported table or entered in the editor. While tracking, two timers go from green to orange then red, a notification warns before the SLA is breached, and a report says at the end whether the limits were met; the simulation compares the days used with the SLA.
- **Share** a process with its actors: invite colleagues by username or e-mail and link each one to a step owner of the diagram; they can read it, not change it, and each member reviews their part: every step is validated, or flagged with a comment; other actors' steps stay readable but cannot be reviewed, and the server enforces it. The owner follows who has finished, what needs fixing, and sees « fully validated » at the end. In-app alerts (and phone notifications) announce a new share, a step to fix, and a fully validated process. Actors without an account get a web link per actor, valid for 30 days and renewable by the owner: they confirm their name and review their part in the browser.
- **View links**: send a form, a workflow, or a form and the workflow that follows it to someone with no account and no training. They open the link in their browser, try the form (nothing is sent or saved) and follow the simulated workflow, with a short guide beside it and an optional note from the sender. The link keeps a copy, lasts 30 days, can be extended or removed, and needs no name check (nothing is left on the page).
- **Sync** across devices with an account, offline first; a process changed in two places is merged step by step (a step changed two different ways keeps both versions), a project field by field; everything is deleted with the account.
- **Your colors**: four palettes (Ocean, Aurora, Mint, Coral), each in light and dark, chosen in Settings; the app uses the Plus Jakarta Sans font. A small « ? » button next to each setting opens a short explanation.
- **Projects**: group several processes of the same initiative in a project (their own « Projects » tab, split into the projects I manage and those I collaborate on), managed by the person who creates it; the manager invites a team of collaborators, who see all the project's processes, and can hand the manager role to one of them; a **dashboard** shows the whole team how far the review of each process in the project has got, the steps flagged for fixing and who has not finished; add a process from its detail screen or from the project, rename or delete the project (its processes stay). Synced with the account.
- **Home screen**: search, filters (All, To fix, Shared, Examples) with their counts, a « Resume » card that takes you back to the request you are tracking, the alerts bell, a « New » button, and clear loading, empty, error and offline states.
- **Redesigned screens**: the process detail has key figures, a big « Start the simulation » button, four quick actions and folding sections; the simulation docks a step card under a live diagram with auto-follow, a minimap, full screen and a landscape layout; « New process » shows the eight sources as tiles; the scanner has an animated viewfinder; tracking, alerts, sharing, forms and export share the same style.
- **French or English**: every screen follows the phone's language, or the choice made in Settings. What you import stays as written, and so do the exported files and the four examples, in French.

The full tour is in the interactive [user manual](https://mloick.github.io/SIMUFLOW/en/manual/) (also [in French](https://mloick.github.io/SIMUFLOW/manuel/)): a path for each role, short step-by-step guides with the real screens, a playable demo, a glossary and FAQ. The [features list](docs/fonctionnalites.md) gives the status of each feature in one line. The screen mockups are in [`docs/maquette/`](docs/maquette/).

<p align="center"><img src="docs/captures/etape-10d-process.png" width="640" alt="Scanner: a photographed table becomes a process with its key figures and diagnostic"></p>

## Phone features

- **Camera with on-device text recognition.** A local Expo module written in Swift (Vision) and Kotlin (ML Kit) reads the photo on the phone; the rest of the scanner (rows, table, process) is TypeScript. On the web, the same screen uses Tesseract (WebAssembly). The photo never leaves the device.
- **Local notifications, no server.** For a request you follow for real, a reminder arrives the morning of each step's deadline, then again once it is missed; if the process has an SLA, a reminder also arrives at three quarters of the SLA, then when it is breached. Tapping it opens the request. The switch and a test notification are in the Settings tab.
- **Siri shortcuts (iOS 18+).** App Intents written in Swift let Siri, the Shortcuts app and Spotlight open SimuFlow on a tab ("Ouvrir Projets dans SimuFlow"). An Expo config plugin (`plugins/`) adds the Swift file to the iOS app target at prebuild; the intent simply opens a `simuflow://` link that Expo Router already handles.

## Getting started

Requirements: a Mac with Xcode, and Node.js 22.13 or later.

```bash
npm install
npm run ios:simulateur   # build and open in the iOS Simulator
npm run ios:iphone       # build and install on an iPhone plugged in over USB
```

SimuFlow is a development build, not Expo Go, because it includes a local native module. The `ios/` and `android/` folders are generated (Continuous Native Generation) and never committed. After changing `app.json` or adding a native module, run `npx expo prebuild --clean --platform ios` and build again. The app now turns to landscape (`orientation: default` in `app.json`), so an iPhone build made before that change must be rebuilt. Otherwise `npx expo start` is enough once the app is installed. `npm run nettoyer` deletes build files to free disk space.

| Target | Command |
| --- | --- |
| Android APK, no Mac needed | `npx eas-cli@latest build --platform android --profile preview` |
| Over-the-air update of installed builds | `npx eas-cli@latest update --channel preview --message "..."` |
| Web version, locally | `npm run web` |
| Web version, export | `npm run export:web` (published to GitHub Pages on every merge to `main`) |

Installing an EAS build on an iPhone requires a paid Apple Developer account; with a free account, use the Xcode build above. The web version can be added to a phone's home screen like an app; everything works there except reminders. On a large screen (900 px wide or more), the web version takes the Ocean style of its mockup: a moving blue and green background, a glass side menu (clickable logo, **New** button, seven sections including Dashboard and Forms, account card at the bottom) that stays on every screen, a top bar (Ctrl K search, reduced animations, sharing alerts bell, **Drop a file**), projects shown as cards in 3D layers with a validation bar, and inside a project three columns (To review, Correction, Validated), a process × actor matrix and the team, an Account page (profile, password, delete the account), a Settings page (Light / Dark / Same as the system, animations, language, help), an Import page (large drop area, source tiles), a Scanner page (photo and what was recognised), a Forms section (library of kept forms, header with Edit / Share / More, live preview and its workflow), a view-link page like the mockup (a “View without an account” banner, the form to try beside its workflow), an animated full journey of a request (you pick the case, for instance the rubric then the sub-rubric, and its journey is drawn as a line from left to right: each decision with its Yes on the line and its No below, routing, tasks marked as parallel, loops shown as “goes back to…”, short titles, a zoom; Play fills the line step by step, and the sample form answers like the chosen case; change a choice in that form and the journey switches to the case with the same name, or says the answer is not linked to the workflow), a form editor like the mockup (list of questions, tabs The question / When to show it / Workflow, and a live preview to see or try), a command palette (Ctrl K) to find an action, a process or a project, file drop onto the window to import, a sign-in page like the mockup (the logo's S path in light 3D drawing itself, with a moving token, and a glass card to sign in or create an account), a workspace per process (diagram in lanes, keyboard simulation, all cases in colours; a single simulation card, with auto follow, where clicking a step centres the diagram on it and opens a panel to fix it: name, who, time, next step, turn it into a Yes / No decision, add a step after it or delete it, with Undo; a process editor laid out like the form editor: list of steps, tabs The step / After / Times, live diagram and “Try the simulation”) and a Processes section in cards (filters To fix, Shared, Examples; select one or several processes and forms to delete them) and a dashboard (your part to validate, key figures, request to resume, a project in 3D layers, recent processes); on a narrow screen it keeps the tab bar at the bottom, like on the phone. The phone app is not changed by this.

**Checks**

```bash
npx tsc --noEmit   # types
npx expo lint      # lint
npm test           # unit and component tests (Jest)
npm run e2e        # end-to-end test (Maestro, iOS Simulator)
```

**Backend.** A Supabase project. Its address and publishable key are in `src/backend/config.ts` (public by design: access is decided by the server). The schema and its access rules are versioned in `supabase/migrations/`, with tests in `supabase/tests/`. They reach the database through the Supabase CLI, run from the Mac after a merge: `npm run db:etat` lists which scripts are already applied, `npm run db:envoyer` applies the new ones in order (the CLI runs through `npx`, version 3.2.0; one-time setup: `npx supabase@3.2.0 login`, then `link`).

## Architecture

```mermaid
flowchart TB
  UI["Screens · src/app (Expo Router)<br/>components · src/components"]
  Data["App state · src/data<br/>stores, sync, settings"]
  Core["Pure TypeScript, tested<br/>domain · simulation · import · export · scan · tracking"]
  Native["Native module · modules/text-recognition<br/>Swift + Vision · Kotlin + ML Kit"]
  Phone["On the phone<br/>files, SQLite, encrypted keychain, local notifications"]
  Backend["Supabase (Paris)<br/>Auth · PostgreSQL with Row Level Security"]
  UI --> Data
  UI --> Core
  UI --> Native
  Data --> Core
  Data --> Phone
  Data -- "HTTPS, signed-in user only" --> Backend
```

- **Screens** only display and react. Every rule (diagnostic, paths, simulation, file reading, deadlines) lives in **pure TypeScript** with no React or Expo import, so it is unit-tested in isolation.
- **App state** is local first: processes, settings and followed requests stay on the phone, then sync with Supabase when signed in and online.
- **Supabase** stores only what an account needs. Row Level Security lets each account see its own rows, plus what was shared with it (a process, a project), without being able to change other people's processes.
- The **native module** only reads text from a photo; everything after that is shared TypeScript.

File-by-file detail is in the [technical documentation](docs/technique.md) (French).

## Technical choices

| Choice | Why |
| --- | --- |
| Expo SDK 58 with development builds | One codebase for iOS and Android, native modules allowed, config in `app.json` instead of hand-edited native projects |
| Expo Router (typed routes) | File-based navigation, deep links (`simuflow://`) for free, a link to a missing screen is a type error |
| TypeScript strict, pure core | The simulator logic is the product: keeping it free of UI makes it testable and reusable (scanner, import and editor share it) |
| Supabase (EU, Paris) | Real PostgreSQL with access rules enforced by the server (RLS), hosted auth, free plan; no custom server to secure |
| Local-first storage | The app works without an account and offline; sync is an addition, not a requirement |
| On-device text recognition (Vision, ML Kit) | Photos never leave the phone, works offline, no API key or cost |
| Local notifications | Deadlines are known on the phone, so no push server, token or personal data to send |
| `expo-secure-store` for the session | The sign-in token stays in the iOS Keychain or Android Keystore, never in a backup |
| EAS Build and EAS Update | Installable Android build without Android Studio; fixes shipped over the air |
| Jest, React Native Testing Library, Maestro, GitHub Actions | Unit tests for the core, component tests that read the screen like a user, one end-to-end flow, all checks on every pull request |

## Documentation

All in French.

- [User manual](https://mloick.github.io/SIMUFLOW/en/manual/) ([source](docs/site/en/manual/index.html); French version [/manuel/](https://mloick.github.io/SIMUFLOW/manuel/), [source](docs/site/manuel/index.html)): how to use the app, in plain words, guide by guide, with the real screens.
- [Features list](docs/fonctionnalites.md): each feature and its status, one line each.
- [Technical documentation](docs/technique.md): structure, commands, architecture, file by file.
- [Security](docs/securite.md): the filled-in security checklist (OWASP MASVS), keys, access rules, data on the phone.
- [Working with AI](docs/ia.md): what guides the AI (AGENTS.md, CLAUDE.md, skills, MCP) and how we work with it.
- [BPMN 2.0 in brief](docs/bpmn.md): the standard, what SimuFlow reads and writes, and the Visio import.
- [Logo](docs/logo/): an S-shaped path, a process walked step by step; also the app icon and splash screen.
- [Website](https://mloick.github.io/SIMUFLOW/) (English version: [/en/](https://mloick.github.io/SIMUFLOW/en/)) and [privacy policy](https://mloick.github.io/SIMUFLOW/en/privacy.html), built from `docs/site/`.

## Tech stack

Expo SDK 58, React Native 0.88, React 19.3, Expo Router, TypeScript 6 (strict), Supabase (`@supabase/supabase-js` 2), Reanimated 4, react-native-svg, Plus Jakarta Sans (`@expo-google-fonts`), expo-camera, expo-notifications, expo-secure-store, expo-sqlite. Tests: Jest 30 with `jest-expo`, React Native Testing Library, Maestro. CI: GitHub Actions.

## License

All rights reserved. The code is public so that it can be read, but it may not be copied, modified, redistributed or used commercially without the author's written permission. See [LICENSE](LICENSE).

Versions published before this change were under the MIT License and remain so.
