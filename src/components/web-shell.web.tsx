import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { CommandPalette, paletteResults, usePaletteEntries, type PaletteEntry } from '@/components/command-palette';
import { SymbolView } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { OceanIcon, OceanLogoTile, type OceanIconName } from '@/components/web/ocean-icons';
import { RAIL_SECTIONS, RAIL_STEP, railIndexFor, railShownFor, WIDE_SCREEN_MIN } from '@/components/web-rail';
import { useSession } from '@/backend/auth';
import { Radius, Spacing } from '@/constants/theme';
import { setCalmMode, useCalmMode } from '@/data/calm-setting';
import { assetFromFile, dropFiles, hasDropTarget } from '@/data/dropped-files';
import { useMyProfile } from '@/data/profile-store';
import { markShareAlertsSeen, useShareAlerts } from '@/data/share-alerts-store';
import { displayName } from '@/domain';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { formatMoment } from '@/tracking/format';
import { initials } from '@/utils/initials';

import './web/ocean.css';

/**
 * Cadre de la version web, repris à l'identique de la maquette « SimuFlow
 * web, Océan » : fond Océan (dégradés, bulles floues, grain), menu en verre à
 * gauche (logo, « Nouveau », 7 rubriques, carte du compte) et barre du haut
 * (recherche Ctrl K, « Animations réduites », cloche des alertes, « Déposer
 * un fichier »). Les écrans de l'app s'affichent dans la zone de droite.
 *
 * Sur petit écran (navigateur d'un téléphone) et sur les pages ouvertes par
 * quelqu'un qui n'utilise pas l'app (liens, connexion), pas de cadre.
 * L'app sur téléphone utilise `web-shell.tsx`, qui rend l'écran tel quel.
 */
export function WebShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const appScreen = railShownFor(pathname);
  const wide = useOceanFrame();
  const [overlay, setOverlay] = useState<'palette' | 'alerts' | 'new' | null>(null);
  const dragging = useFileDrop(appScreen);

  useEffect(() => {
    if (!appScreen) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOverlay((open) => (open === 'palette' ? null : 'palette'));
      } else if (event.key === 'Escape') {
        setOverlay(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [appScreen]);

  if (!wide) {
    return (
      <>
        {children}
        {appScreen && (
          <>
            <CommandPalette visible={overlay === 'palette'} onClose={() => setOverlay(null)} />
            {dragging && <NarrowDropOverlay />}
          </>
        )}
      </>
    );
  }
  return (
    <OceanFrame pathname={pathname} overlay={overlay} setOverlay={setOverlay} dragging={dragging}>
      {children}
    </OceanFrame>
  );
}

/** Le cadre Océan est-il affiché ? Grand écran, et écran de l'app (pas un lien ni la connexion). */
export function useOceanFrame(): boolean {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  return width >= WIDE_SCREEN_MIN && railShownFor(pathname);
}

/** Dans le cadre Océan, les écrans de la pile sont transparents : le fond Océan se voit derrière. */
export function useScreenBackground(color: string): string {
  return useOceanFrame() ? 'transparent' : color;
}

type Overlay = 'palette' | 'alerts' | 'new' | null;

function OceanFrame({
  pathname,
  overlay,
  setOverlay,
  dragging,
  children,
}: {
  pathname: string;
  overlay: Overlay;
  setOverlay: (next: Overlay) => void;
  dragging: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const dark = useColorScheme() === 'dark';
  const calm = useCalmMode();
  const { unread } = useShareAlerts();
  const fileInput = useRef<HTMLInputElement>(null);
  const close = () => setOverlay(null);
  const go = (href: Href) => {
    close();
    router.navigate(href);
  };

  const pickFiles = (files: FileList | null) => {
    const list = Array.from(files ?? []).slice(0, 2);
    if (fileInput.current) fileInput.current.value = '';
    if (list.length === 0) return;
    const opened = hasDropTarget();
    dropFiles(list.map(assetFromFile));
    // `source` : la page d'accueil de l'import (cadre Océan) laisse la place à l'écran qui lit le fichier.
    if (!opened) router.navigate({ pathname: '/import', params: { source: 'fichier' } });
  };

  return (
    <div className={`sfw${dark ? ' dark' : ''}${calm ? ' calme' : ''}`}>
      <div className="sea" />
      <div className="blob b1" />
      <div className="blob b2" />
      <div className="blob b3" />
      <div className="grain" />

      <OceanRail pathname={pathname} onNew={() => setOverlay(overlay === 'new' ? null : 'new')} go={go} />

      <div className="main">
        <header className="top">
          <button type="button" className="cmd" onClick={() => setOverlay('palette')} aria-keyshortcuts="Control+K">
            <OceanIcon name="search" size={18} />
            <span className="ellipsis" style={{ flex: 1, textAlign: 'left' }}>
              {t.webRail.search}
            </span>
            <kbd>{t.webRail.shortcut}</kbd>
          </button>
          <div style={{ flex: 1 }} />
          <button
            type="button"
            className="ib"
            aria-label={t.webRail.calm}
            title={t.webRail.calm}
            aria-pressed={calm}
            onClick={() => setCalmMode(!calm)}>
            <OceanIcon name="pulse" />
          </button>
          <button
            type="button"
            className="ib"
            aria-label={unread ? t.webRail.alertsUnread(unread) : t.webRail.alerts}
            title={t.webRail.alerts}
            onClick={() => setOverlay('alerts')}>
            <OceanIcon name="bell" />
            {unread > 0 && <span className="dot" />}
          </button>
          <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
            <OceanIcon name="import" size={18} stroke={2.4} />
            {t.webRail.drop}
          </button>
          <input
            ref={fileInput}
            className="hidden-input"
            type="file"
            multiple
            aria-hidden="true"
            tabIndex={-1}
            onChange={(event) => pickFiles(event.currentTarget.files)}
          />
        </header>
        <div className="slot">{children}</div>
      </div>

      {overlay === 'new' && (
        <>
          <div className="scrim" style={{ background: 'transparent', backdropFilter: 'none' }} onClick={close} />
          <div className="glass menu-new" role="menu" aria-label={t.webRail.newMenu}>
            <button type="button" role="menuitem" className="cr" onClick={() => go('/import')}>
              {t.webRail.importFile}
            </button>
            <button type="button" role="menuitem" className="cr" onClick={() => go('/scanner')}>
              {t.webRail.scanPhoto}
            </button>
            <button
              type="button"
              role="menuitem"
              className="cr"
              onClick={() => go({ pathname: '/import', params: { source: 'texte' } })}>
              {t.webRail.fromScratch}
            </button>
            <button type="button" role="menuitem" className="cr" onClick={() => go('/projet/nouveau')}>
              {t.webRail.newProject}
            </button>
          </div>
        </>
      )}

      {overlay === 'palette' && (
        <>
          <div className="scrim" onClick={close} />
          <OceanPalette onOpen={go} />
        </>
      )}

      {overlay === 'alerts' && (
        <>
          <div className="scrim" onClick={close} />
          <AlertsDrawer onClose={close} go={go} />
        </>
      )}

      {dragging && (
        <div className="drop" aria-live="polite">
          <div className="file3d">.drawio</div>
          <span className="h1">{t.webDrop.title}</span>
          <span className="p" style={{ fontSize: 16, maxWidth: 560, textAlign: 'center' }}>
            {t.webDrop.hint}
          </span>
        </div>
      )}
    </div>
  );
}

const SECTION_ICONS: Record<(typeof RAIL_SECTIONS)[number]['id'], OceanIconName> = {
  dashboard: 'dashboard',
  process: 'process',
  projects: 'projects',
  forms: 'forms',
  import: 'import',
  scanner: 'scanner',
  settings: 'settings',
};

/** Le menu en verre : logo, « Nouveau », les 7 rubriques avec l'indicateur qui glisse, et la carte du compte. */
function OceanRail({ pathname, onNew, go }: { pathname: string; onNew: () => void; go: (href: Href) => void }) {
  const t = useT();
  const active = railIndexFor(pathname);
  return (
    <aside className="rail glass refl">
      <button
        type="button"
        className="brand"
        onClick={() => go('/')}
        aria-label={t.webRail.home}
        title={t.webRail.home}>
        <OceanLogoTile />
        <span style={{ font: '400 19px PlusJakartaSans_800ExtraBold, system-ui', letterSpacing: '-.02em' }}>
          SimuFlow
        </span>
      </button>
      <button type="button" className="btn" style={{ width: '100%' }} onClick={onNew} aria-haspopup="menu">
        <OceanIcon name="plus" size={18} stroke={2.5} />
        {t.webRail.new}
      </button>
      <nav className="navg" aria-label={t.webRail.nav}>
        <div
          className="ind"
          style={{ transform: `translateY(${Math.max(active, 0) * RAIL_STEP}px)`, opacity: active < 0 ? 0 : 1 }}
        />
        {RAIL_SECTIONS.map((section, index) => (
          <button
            key={section.id}
            type="button"
            className={index === active ? 'nv on' : 'nv'}
            aria-current={index === active ? 'page' : undefined}
            onClick={() => go(section.href)}>
            <OceanIcon name={SECTION_ICONS[section.id]} />
            <span>{t.webRail.sections[section.id]}</span>
          </button>
        ))}
      </nav>
      <div style={{ flex: 1 }} />
      <AccountCard go={go} />
    </aside>
  );
}

/** En bas du menu : la personne connectée (ouvre son profil), ou l'invitation à activer un compte. */
function AccountCard({ go }: { go: (href: Href) => void }) {
  const t = useT();
  const session = useSession();
  const profile = useMyProfile();
  if (session === undefined) return null;
  if (session === null) {
    return (
      <div className="card glass" style={{ padding: 14, gap: 8 }}>
        <p className="h3" style={{ fontSize: 14 }}>
          {t.webRail.guest}
        </p>
        <p className="p" style={{ fontSize: 12.5 }}>
          {t.webRail.guestText}
        </p>
        <button type="button" className="btn sm" onClick={() => go('/connexion')}>
          {t.webRail.activate}
        </button>
      </div>
    );
  }
  const email = session.user.email ?? '';
  const named = profile.status === 'ready' && profile.profile ? displayName(profile.profile) : '';
  const name = named || email;
  return (
    <button
      type="button"
      className="card glass tilt acct"
      onClick={() => go('/profil')}
      aria-label={`${t.webRail.account} : ${name}`}>
      <span className="avatar">{initials(name)}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="h3 ellipsis" style={{ display: 'block', fontSize: 14 }}>
          {name}
        </span>
        <span className="p" style={{ fontSize: 12.5 }}>
          {t.webRail.signedIn}
        </span>
      </span>
    </button>
  );
}

/** Ctrl K : chercher un process, un projet ou une action. Flèches pour choisir, Entrée pour ouvrir. */
function OceanPalette({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useT();
  const p = t.webPalette;
  const entries = usePaletteEntries();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const results = useMemo(() => paletteResults(query, entries), [query, entries]);
  const current = Math.min(selected, Math.max(results.length - 1, 0));
  const open = (entry: PaletteEntry | undefined) => entry && onOpen(entry.href);

  return (
    <div className="pal glass" role="dialog" aria-modal="true" aria-label={p.title}>
      <div className="fld">
        <label htmlFor="sfw-palq" style={{ padding: '4px 6px' }}>
          {p.title}
        </label>
        <input
          id="sfw-palq"
          autoFocus
          value={query}
          placeholder={p.example}
          style={{ fontSize: 17, minHeight: 54 }}
          role="combobox"
          aria-expanded
          aria-controls="sfw-palres"
          aria-activedescendant={results[current] ? `sfw-pal-${results[current].key}` : undefined}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            setSelected(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setSelected(Math.min(current + 1, results.length - 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setSelected(Math.max(current - 1, 0));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              open(results[current]);
            }
          }}
        />
      </div>
      <div
        id="sfw-palres"
        role="listbox"
        aria-label={p.title}
        style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {results.map((entry, index) => (
          <button
            key={entry.key}
            id={`sfw-pal-${entry.key}`}
            type="button"
            role="option"
            aria-selected={index === current}
            className="cr"
            onMouseEnter={() => setSelected(index)}
            onClick={() => open(entry)}>
            <span className="chip n" style={{ minWidth: 74, justifyContent: 'center' }}>
              {p.kinds[entry.group]}
            </span>
            <span className="ellipsis" style={{ flex: 1 }}>
              {entry.label}
              {entry.detail ? <span className="p"> · {entry.detail}</span> : null}
            </span>
            {index === current && <kbd>↵</kbd>}
          </button>
        ))}
      </div>
      {results.length === 0 && (
        <p className="p" style={{ padding: 14 }}>
          {p.noMatch}
        </p>
      )}
      <p className="p pal-hint" style={{ fontSize: 12.5 }}>
        {p.hint}
      </p>
    </div>
  );
}

/** La cloche : le tiroir « Alertes du partage », avec les vraies alertes. L'ouvrir les marque comme vues. */
function AlertsDrawer({ onClose, go }: { onClose: () => void; go: (href: Href) => void }) {
  const t = useT();
  const { alerts } = useShareAlerts();
  useEffect(() => {
    markShareAlertsSeen();
  }, [alerts]);
  return (
    <aside className="drawer glass" role="dialog" aria-modal="true" aria-label={t.webRail.alerts}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 className="h2">{t.webRail.alerts}</h2>
        <button type="button" className="btn gh sm" onClick={onClose}>
          {t.webRail.close}
        </button>
      </div>
      {alerts.length === 0 && <p className="p">{t.webRail.alertsEmpty}</p>}
      {alerts.map((alert) => (
        <div key={alert.id} className={`card ${alert.kind === 'a_revoir' ? 'warm' : 'soft'}`}>
          <p className="k">{formatMoment(alert.at, t)}</p>
          <p className="h3">{alert.title}</p>
          <p className="p">{alert.body}</p>
          <button
            type="button"
            className="btn sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => go({ pathname: alert.target.pathname, params: { id: alert.target.id } })}>
            {t.webRail.alertOpen}
          </button>
        </div>
      ))}
      {alerts.length > 0 && (
        <button type="button" className="btn gh sm" style={{ alignSelf: 'flex-start' }} onClick={() => go('/alertes')}>
          {t.webRail.alertsAll}
        </button>
      )}
    </aside>
  );
}

/**
 * Glisser un fichier sur la fenêtre : un voile annonce le dépôt, puis le
 * fichier est remis à l'écran d'import (ouvert s'il ne l'est pas déjà).
 * Rien sur les pages hors de l'app (liens de consultation, connexion).
 */
function useFileDrop(enabled: boolean): boolean {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let depth = 0;
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const onEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      setDragging(true);
    };
    const onOver = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const onLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);
      const files = Array.from(event.dataTransfer?.files ?? []).slice(0, 2);
      if (files.length === 0) return;
      const opened = hasDropTarget();
      dropFiles(files.map(assetFromFile));
      if (!opened) router.push({ pathname: '/import', params: { source: 'fichier' } });
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [enabled]);
  return dragging;
}

/** Petit écran : le voile de dépôt de l'app, sans le cadre Océan. */
function NarrowDropOverlay() {
  const theme = useTheme();
  const t = useT();
  return (
    <View pointerEvents="none" style={styles.dropVeil} accessibilityLiveRegion="polite">
      <View style={[styles.dropCard, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
        <SymbolView name={{ ios: 'arrow.down.doc', android: 'upload_file' }} size={40} tintColor={theme.link} />
        <ThemedText type="subtitle" style={styles.center}>
          {t.webDrop.title}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.center}>
          {t.webDrop.hint}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dropVeil: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    backgroundColor: 'rgba(0, 95, 150, 0.18)',
  },
  dropCard: {
    alignItems: 'center',
    gap: Spacing.two,
    maxWidth: 480,
    paddingVertical: Spacing.five,
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.large,
    borderWidth: 2,
    borderStyle: 'dashed',
  },
  center: { textAlign: 'center' },
});
