import { router, usePathname } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  RAIL_SECTIONS,
  RailBrand,
  RailIndicator,
  RailItem,
  RailNewButton,
  railIndexFor,
  railShownFor,
  RailSpacer,
  WIDE_SCREEN_MIN,
} from '@/components/web-rail';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

/**
 * Cadre de la version web (refonte web, étape 3). Sur grand écran, le menu
 * latéral reste à gauche de tous les écrans de l'app, pas seulement des
 * onglets : en ouvrant un process, sa simulation ou un projet, on garde le
 * menu, et l'entrée d'où l'on vient reste allumée. Les pages ouvertes par
 * quelqu'un qui n'utilise pas l'app (liens de relecture et de consultation)
 * et l'entrée dans l'app (connexion, présentation) restent en plein écran.
 */
export function WebShell({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  if (width < WIDE_SCREEN_MIN || !railShownFor(pathname)) return children;
  return (
    <View style={styles.row}>
      <Rail pathname={pathname} />
      <View style={styles.screen}>{children}</View>
    </View>
  );
}

const ICONS = ['account_tree', 'folder', 'document_scanner', 'tune'] as const;

function Rail({ pathname }: { pathname: string }) {
  const theme = useTheme();
  const t = useT();
  const [firstItemTop, setFirstItemTop] = useState(0);
  const active = railIndexFor(pathname);
  const labels = [t.tabs.process, t.tabs.projects, t.tabs.scanner, t.tabs.settings];
  return (
    <View
      role="navigation"
      aria-label={t.webRail.nav}
      style={[styles.rail, { backgroundColor: theme.surface, borderRightColor: theme.border }]}>
      <RailBrand label={t.webRail.home} onPress={() => router.navigate('/')} />
      <RailNewButton label={t.webRail.new} hint={t.webRail.newHint} onPress={() => router.push('/import')} />
      <View role="tablist">
        <RailIndicator index={active} top={firstItemTop} />
        {RAIL_SECTIONS.map((section, index) => (
          <RailItem
            key={section.href}
            icon={ICONS[index]}
            label={labels[index]}
            isFocused={index === active}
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
});
