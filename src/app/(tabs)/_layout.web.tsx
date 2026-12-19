import { router, usePathname } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { SymbolView, type SymbolViewProps } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { RailBrand, RailIndicator, RailItem, RailNewButton, RailSpacer, WIDE_SCREEN_MIN } from '@/components/web-rail';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

/**
 * Onglets de la version web (ce fichier ne sert que dans le navigateur : l'app
 * sur téléphone garde `_layout.tsx` et ses onglets natifs).
 *
 * - Grand écran (au moins `WIDE_SCREEN_MIN` points de large) : un menu latéral,
 *   avec le logo cliquable, le bouton « Nouveau » et les onglets.
 * - Petit écran (navigateur d'un téléphone) : la barre en bas, comme sur le
 *   téléphone, avec les mêmes icônes (Material Symbols) et les mêmes couleurs.
 */
export default function TabsLayout() {
  const { width } = useWindowDimensions();
  return width >= WIDE_SCREEN_MIN ? <RailTabs /> : <BottomTabs />;
}

/** L'ordre des onglets dans le menu latéral, pour placer l'indicateur. */
const RAIL_ROUTES = ['/', '/projets', '/scanner', '/reglages'];

/** Grand écran : le menu latéral à gauche, l'écran ouvert à droite. */
function RailTabs() {
  const theme = useTheme();
  const t = useT();
  const pathname = usePathname();
  const [firstItemTop, setFirstItemTop] = useState(0);
  return (
    <Tabs style={styles.row}>
      <TabList
        accessibilityLabel={t.webRail.nav}
        style={[styles.rail, { backgroundColor: theme.surface, borderRightColor: theme.border }]}>
        <RailBrand label={t.webRail.home} onPress={() => router.navigate('/')} />
        <RailNewButton label={t.webRail.new} hint={t.webRail.newHint} onPress={() => router.push('/import')} />
        <RailIndicator index={RAIL_ROUTES.indexOf(pathname)} top={firstItemTop} />
        <TabTrigger name="index" href="/" asChild>
          <RailItem
            icon="account_tree"
            label={t.tabs.process}
            onLayout={(event) => setFirstItemTop(event.nativeEvent.layout.y)}
          />
        </TabTrigger>
        <TabTrigger name="projets" href="/projets" asChild>
          <RailItem icon="folder" label={t.tabs.projects} />
        </TabTrigger>
        <TabTrigger name="scanner" href="/scanner" asChild>
          <RailItem icon="document_scanner" label={t.tabs.scanner} />
        </TabTrigger>
        <TabTrigger name="reglages" href="/reglages" asChild>
          <RailItem icon="tune" label={t.tabs.settings} />
        </TabTrigger>
        <RailSpacer />
      </TabList>
      <TabSlot style={styles.slot} />
    </Tabs>
  );
}

/** Petit écran : la barre d'onglets en bas. */
function BottomTabs() {
  const theme = useTheme();
  const t = useT();
  return (
    <Tabs style={styles.root}>
      <TabSlot style={styles.slot} />
      <TabList style={[styles.bar, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
        <TabTrigger name="index" href="/" asChild>
          <TabButton icon="account_tree" label={t.tabs.process} />
        </TabTrigger>
        <TabTrigger name="scanner" href="/scanner" asChild>
          <TabButton icon="document_scanner" label={t.tabs.scanner} />
        </TabTrigger>
        <TabTrigger name="projets" href="/projets" asChild>
          <TabButton icon="folder" label={t.tabs.projects} />
        </TabTrigger>
        <TabTrigger name="reglages" href="/reglages" asChild>
          <TabButton icon="tune" label={t.tabs.settings} />
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> & {
  icon: NonNullable<Extract<SymbolViewProps['name'], object>['android']>;
  label: string;
};

/** Un onglet : icône et libellé, en bleu quand il est ouvert. */
function TabButton({ icon, label, isFocused, ...props }: TabButtonProps) {
  const theme = useTheme();
  const color = isFocused ? theme.link : theme.textSecondary;
  return (
    <Pressable {...props} accessibilityRole="tab" accessibilityState={{ selected: isFocused }} style={styles.tab}>
      <View style={[styles.pill, isFocused && { backgroundColor: theme.surfaceMuted }]}>
        <SymbolView name={{ ios: 'circle', android: icon }} size={24} tintColor={color} />
      </View>
      <ThemedText type="small" style={{ color }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flex: 1, flexDirection: 'row' },
  rail: {
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'flex-start',
    width: 248,
    paddingTop: Spacing.four - 4,
    paddingBottom: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRightWidth: StyleSheet.hairlineWidth,
    gap: 0,
  },
  slot: { flex: 1, minHeight: 0 },
  bar: {
    flexDirection: 'row',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.two,
  },
  tab: { flex: 1, maxWidth: 160, alignItems: 'center', gap: 2, paddingVertical: Spacing.one },
  pill: { paddingHorizontal: Spacing.three, paddingVertical: 2, borderRadius: 999 },
});
