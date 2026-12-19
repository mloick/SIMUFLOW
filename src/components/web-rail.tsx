import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withSpring } from 'react-native-reanimated';

import { SimuflowLogo } from '@/components/simuflow-logo';
import { SymbolView, type SymbolViewProps } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Pièces du menu latéral de la version web sur grand écran (voir
 * `src/app/(tabs)/_layout.web.tsx`). Ce fichier n'est importé que par la
 * version web : l'app sur téléphone ne le charge pas.
 */

/** Largeur d'écran (points) à partir de laquelle le web affiche le menu latéral au lieu de la barre du bas. */
export const WIDE_SCREEN_MIN = 900;

/** Les entrées du menu, dans l'ordre : chacune avec les débuts de chemin qui l'allument. */
export const RAIL_SECTIONS = [
  {
    href: '/',
    prefixes: [
      '/process',
      '/simulation',
      '/suivi',
      '/export',
      '/partage',
      '/validation',
      '/ma-partie',
      '/import',
      '/formulaire',
      '/partager-lien',
    ],
  },
  { href: '/projets', prefixes: ['/projet'] },
  { href: '/scanner', prefixes: [] },
  { href: '/reglages', prefixes: ['/profil', '/mon-profil'] },
  { href: '/alertes', prefixes: [] },
] as const;

/**
 * L'entrée du menu à allumer pour un chemin : l'onglet lui-même, ou l'écran
 * ouvert depuis lui (un process ouvre « Process », un projet « Projets »…).
 * -1 quand aucune ne correspond.
 */
export function railIndexFor(pathname: string): number {
  return RAIL_SECTIONS.findIndex(
    (section) =>
      pathname === section.href ||
      section.prefixes.some(
        (prefix) => pathname === prefix || pathname.startsWith(prefix + '/') || pathname.startsWith(prefix + '-'),
      ),
  );
}

/** Chemins sans menu : les pages ouvertes par quelqu'un qui n'utilise pas l'app, et l'entrée dans l'app. */
const NO_RAIL_PREFIXES = ['/lien', '/voir', '/connexion', '/bienvenue', '/nouveau-mot-de-passe'];

/** Faut-il afficher le menu latéral sur ce chemin ? */
export function railShownFor(pathname: string): boolean {
  return !NO_RAIL_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));
}

/** Hauteur d'une entrée du menu : l'indicateur glisse de cette hauteur par entrée. */
export const RAIL_ITEM_HEIGHT = 48;

type MaterialIcon = NonNullable<Extract<SymbolViewProps['name'], object>['android']>;

/** État d'un `Pressable` dans le navigateur : react-native-web ajoute `hovered`. */
type WebPressState = { pressed: boolean; hovered?: boolean };

/** Le logo et le nom SimuFlow, cliquables : ramènent à la liste des process. */
export function RailBrand({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={(state) => [
        styles.brand,
        (state as WebPressState).hovered && { backgroundColor: theme.surfaceMuted },
        state.pressed && styles.pressed,
      ]}>
      <View style={[styles.logoTile, { shadowColor: theme.text }]}>
        <SimuflowLogo size={36} />
      </View>
      <ThemedText style={styles.brandName}>SimuFlow</ThemedText>
    </Pressable>
  );
}

/** Le gros bouton « Nouveau » en haut du menu. */
export function RailNewButton({ label, hint, onPress }: { label: string; hint: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={(state) => [
        styles.newButton,
        { backgroundColor: theme.primary, shadowColor: theme.primary },
        (state as WebPressState).hovered && styles.lift,
        state.pressed && styles.pressed,
      ]}>
      <SymbolView name={{ ios: 'plus', android: 'add' }} size={20} tintColor={theme.onPrimary} />
      <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

type RailItemProps = Omit<PressableProps, 'children' | 'style' | 'ref'> & {
  icon: MaterialIcon;
  label: string;
  /** Donné par `TabTrigger` d'Expo Router : l'onglet ouvert. */
  isFocused?: boolean;
  /** Pastille avec un nombre (les alertes non lues), cachée à 0. */
  badge?: number;
};

/** Une entrée du menu : icône et libellé. L'onglet ouvert est en couleur, sur l'indicateur. */
export function RailItem({ icon, label, isFocused, badge, ...props }: RailItemProps) {
  const theme = useTheme();
  const color = isFocused ? theme.link : theme.textSecondary;
  return (
    <Pressable
      accessibilityLabel={badge ? `${label}, ${badge}` : undefined}
      {...props}
      accessibilityRole="tab"
      accessibilityState={{ selected: !!isFocused }}
      style={(state) => [
        styles.item,
        !isFocused && (state as WebPressState).hovered && { backgroundColor: theme.surfaceMuted },
        state.pressed && styles.pressed,
      ]}>
      <SymbolView name={{ ios: 'circle', android: icon }} size={22} tintColor={color} />
      <ThemedText type="smallBold" style={{ color: isFocused ? theme.text : theme.textSecondary }}>
        {label}
      </ThemedText>
      {!!badge && (
        <View style={[styles.badge, { backgroundColor: theme.danger }]}>
          <ThemedText type="smallBold" style={[styles.badgeText, { color: theme.background }]}>
            {badge > 99 ? '99+' : badge}
          </ThemedText>
        </View>
      )}
    </Pressable>
  );
}

/** « Rechercher », avec le raccourci clavier : ouvre la palette de commandes. */
export function RailSearchButton({
  label,
  shortcut,
  onPress,
}: {
  label: string;
  shortcut: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={shortcut}
      style={(state) => [
        styles.search,
        { backgroundColor: theme.background, borderColor: theme.border },
        (state as WebPressState).hovered && { borderColor: theme.fieldBorder },
        state.pressed && styles.pressed,
      ]}>
      <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} size={18} tintColor={theme.textSecondary} />
      <ThemedText type="small" themeColor="textSecondary" style={styles.searchLabel}>
        {label}
      </ThemedText>
      <View style={[styles.kbd, { borderColor: theme.border, backgroundColor: theme.surface }]}>
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.kbdText}>
          {shortcut}
        </ThemedText>
      </View>
    </Pressable>
  );
}

/**
 * Le fond blanc de l'onglet ouvert, qui glisse d'une entrée à l'autre (ressort
 * léger). Avec « Réduire les animations », il saute directement à sa place.
 * `index` vaut -1 quand aucun onglet du menu n'est ouvert : il disparaît.
 */
export function RailIndicator({ index, top }: { index: number; top: number }) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const y = top + Math.max(index, 0) * RAIL_ITEM_HEIGHT;
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: reduceMotion ? y : withSpring(y, { damping: 18, stiffness: 220, mass: 0.8 }) }],
    opacity: index < 0 ? 0 : 1,
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.indicator,
        { backgroundColor: theme.surface, borderColor: theme.border, shadowColor: theme.text },
        animated,
      ]}>
      <View style={[styles.indicatorBar, { backgroundColor: theme.primary }]} />
    </Animated.View>
  );
}

/** Espace libre qui pousse la suite du menu vers le bas. */
export function RailSpacer({ children }: { children?: ReactNode }) {
  return <View style={styles.spacer}>{children}</View>;
}

const styles = StyleSheet.create({
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    padding: Spacing.one + 2,
    borderRadius: 14,
    marginBottom: Spacing.three,
  },
  logoTile: {
    borderRadius: 12,
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  brandName: { fontSize: 19, lineHeight: 24, fontWeight: 800, letterSpacing: -0.3 },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    minHeight: 46,
    borderRadius: 14,
    marginBottom: Spacing.three,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    height: RAIL_ITEM_HEIGHT,
    paddingHorizontal: Spacing.three - 2,
    borderRadius: 14,
    zIndex: 1,
  },
  badge: {
    marginLeft: 'auto',
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    justifyContent: 'center',
  },
  badgeText: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    height: 40,
    paddingLeft: Spacing.three - 2,
    paddingRight: Spacing.one + 2,
    marginBottom: Spacing.three,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchLabel: { flex: 1 },
  kbd: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  kbdText: { fontSize: 11, lineHeight: 16 },
  indicator: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: RAIL_ITEM_HEIGHT,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    overflow: 'hidden',
  },
  indicatorBar: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 4, borderRadius: 2 },
  lift: { transform: [{ translateY: -1 }] },
  pressed: { opacity: 0.85 },
  spacer: { flex: 1 },
});
