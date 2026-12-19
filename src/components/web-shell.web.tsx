import { router, usePathname } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { CommandPalette } from '@/components/command-palette';
import { SymbolView } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';

import {
  RAIL_SECTIONS,
  RailBrand,
  RailIndicator,
  RailItem,
  RailNewButton,
  RailSearchButton,
  railIndexFor,
  railShownFor,
  RailSpacer,
  WIDE_SCREEN_MIN,
} from '@/components/web-rail';
import { Radius, Spacing } from '@/constants/theme';
import { assetFromFile, dropFiles, hasDropTarget } from '@/data/dropped-files';
import { useShareAlerts } from '@/data/share-alerts-store';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

/**
 * Cadre de la version web (refonte web, étape 3). Sur grand écran, le menu
 * latéral reste à gauche de tous les écrans de l'app, pas seulement des
 * onglets : en ouvrant un process, sa simulation ou un projet, on garde le
 * menu, et l'entrée d'où l'on vient reste allumée. Les pages ouvertes par
 * quelqu'un qui n'utilise pas l'app (liens de relecture et de consultation)
 * et l'entrée dans l'app (connexion, présentation) restent en plein écran.
 *
 * Étape 6 : Ctrl K (⌘ K sur Mac) ouvre la palette de commandes, un fichier
 * déposé sur la fenêtre s'ouvre dans l'import, et les alertes ont leur entrée
 * dans le menu, avec le nombre de non lues.
 */
export function WebShell({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const appScreen = railShownFor(pathname);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const dragging = useFileDrop(appScreen);

  useEffect(() => {
    if (!appScreen) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [appScreen]);

  const extras = (
    <>
      <CommandPalette visible={paletteOpen} onClose={() => setPaletteOpen(false)} />
      {dragging && <DropOverlay />}
    </>
  );
  if (width < WIDE_SCREEN_MIN || !appScreen) {
    return (
      <>
        {children}
        {appScreen && extras}
      </>
    );
  }
  return (
    <View style={styles.row}>
      <Rail pathname={pathname} onSearch={() => setPaletteOpen(true)} />
      <View style={styles.screen}>{children}</View>
      {extras}
    </View>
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
      if (!opened) router.push('/import');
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

function DropOverlay() {
  const theme = useTheme();
  const t = useT();
  return (
    <View pointerEvents="none" style={styles.dropVeil} accessibilityLiveRegion="polite">
      <View style={[styles.dropCard, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
        <SymbolView name={{ ios: 'arrow.down.doc', android: 'upload_file' }} size={40} tintColor={theme.link} />
        <ThemedText type="subtitle" style={styles.dropTitle}>
          {t.webDrop.title}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.dropHint}>
          {t.webDrop.hint}
        </ThemedText>
      </View>
    </View>
  );
}

const ICONS = ['account_tree', 'folder', 'document_scanner', 'tune', 'notifications'] as const;

function Rail({ pathname, onSearch }: { pathname: string; onSearch: () => void }) {
  const theme = useTheme();
  const t = useT();
  const { unread } = useShareAlerts();
  const [firstItemTop, setFirstItemTop] = useState(0);
  const active = railIndexFor(pathname);
  const labels = [t.tabs.process, t.tabs.projects, t.tabs.scanner, t.tabs.settings, t.webRail.alerts];
  return (
    <View
      role="navigation"
      aria-label={t.webRail.nav}
      style={[styles.rail, { backgroundColor: theme.surface, borderRightColor: theme.border }]}>
      <RailBrand label={t.webRail.home} onPress={() => router.navigate('/')} />
      <RailNewButton label={t.webRail.new} hint={t.webRail.newHint} onPress={() => router.push('/import')} />
      <RailSearchButton label={t.webRail.search} shortcut={t.webRail.shortcut} onPress={onSearch} />
      <View role="tablist">
        <RailIndicator index={active} top={firstItemTop} />
        {RAIL_SECTIONS.map((section, index) => (
          <RailItem
            key={section.href}
            icon={ICONS[index]}
            label={labels[index]}
            isFocused={index === active}
            badge={section.href === '/alertes' ? unread : undefined}
            onPress={() => router.navigate(section.href)}
            onLayout={index === 0 ? (event) => setFirstItemTop(event.nativeEvent.layout.y) : undefined}
          />
        ))}
      </View>
      <RailSpacer />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  screen: { flex: 1, minWidth: 0 },
  rail: {
    width: 248,
    paddingTop: Spacing.four - 4,
    paddingBottom: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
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
  dropTitle: { textAlign: 'center' },
  dropHint: { textAlign: 'center' },
});
