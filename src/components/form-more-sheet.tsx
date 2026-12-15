import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { SymbolView, type SymbolViewProps } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

/**
 * Feuille « Plus » de l'écran d'un formulaire : ce qui sert au chef de projet
 * mais pas au demandeur (workflow lié, anonymisation, fiche Catalog Builder,
 * garder le formulaire), rangé sous le formulaire au lieu d'être écrit
 * au-dessus. Une ligne par sujet ; le détail reste dans la ligne.
 */
export function FormMoreSheet({
  visible,
  onClose,
  children,
  keepLabel,
  kept,
  onKeep,
}: {
  visible: boolean;
  onClose: () => void;
  /** Les lignes de la feuille, des `MoreRow` le plus souvent. */
  children: ReactNode;
  keepLabel: string;
  /** Texte affiché à la place du bouton une fois le formulaire gardé. */
  kept: string | null;
  onKeep: () => void;
}) {
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'fade' : 'slide'}
      onRequestClose={onClose}
      statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t.help.close}
        />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.content, { paddingBottom: Spacing.four + insets.bottom }]}>
            <ThemedText style={styles.title} accessibilityRole="header">
              {t.form.more}
            </ThemedText>
            <View>{children}</View>
            {kept ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.kept}>
                {kept}
              </ThemedText>
            ) : (
              <PrimaryButton label={keepLabel} onPress={onKeep} />
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** Une ligne de la feuille : pastille d'icône, titre, une ligne de détail, et une action à droite. */
export function MoreRow({
  icon,
  tone,
  title,
  detail,
  right,
  onPress,
  expanded,
  accessibilityHint,
  children,
  last = false,
}: {
  icon: SymbolViewProps['name'];
  tone: 'primary' | 'success' | 'warning' | 'neutral';
  title: string;
  detail?: string | null;
  right?: ReactNode;
  /** Toute la ligne se touche (une flèche s'affiche) ; sinon l'action est dans `right`. */
  onPress?: () => void;
  /** Ligne qui se déplie : sa flèche pointe vers le bas, ou vers le haut une fois dépliée. */
  expanded?: boolean;
  accessibilityHint?: string;
  /** Ce qui s'affiche sous la ligne (liens, réglages). */
  children?: ReactNode;
  last?: boolean;
}) {
  const theme = useTheme();
  const colors = {
    primary: { tint: theme.link, background: theme.primaryBackground },
    success: { tint: theme.success, background: theme.successBackground },
    warning: { tint: theme.warning, background: theme.warningBackground },
    neutral: { tint: theme.textSecondary, background: theme.surfaceMuted },
  }[tone];
  const body = (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: colors.background }]}>
        <SymbolView name={icon} size={20} tintColor={colors.tint} />
      </View>
      <View style={styles.text}>
        <ThemedText type="smallBold" style={styles.rowTitle}>
          {title}
        </ThemedText>
        {detail ? (
          <ThemedText type="small" themeColor="textSecondary">
            {detail}
          </ThemedText>
        ) : null}
      </View>
      {right}
      {onPress && (
        <SymbolView
          name={
            expanded === undefined
              ? { ios: 'chevron.right', android: 'chevron_right' }
              : expanded
                ? { ios: 'chevron.up', android: 'expand_less' }
                : { ios: 'chevron.down', android: 'expand_more' }
          }
          size={16}
          tintColor={theme.textSecondary}
        />
      )}
    </View>
  );
  return (
    <View
      style={[styles.item, !last && { borderBottomColor: theme.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityHint={accessibilityHint}
          accessibilityState={expanded === undefined ? undefined : { expanded }}>
          {body}
        </Pressable>
      ) : (
        body
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(5, 10, 18, 0.45)',
  },
  sheet: {
    width: '100%',
    maxWidth: MaxContentWidth,
    maxHeight: '88%',
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    paddingTop: Spacing.three - Spacing.half,
  },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center' },
  content: { paddingHorizontal: Spacing.four - Spacing.half, paddingTop: Spacing.two, gap: Spacing.three },
  title: { fontSize: 21, lineHeight: 28, fontWeight: 800 },
  item: { paddingVertical: Spacing.three - Spacing.one, gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - Spacing.one, minHeight: 44 },
  icon: { width: 40, height: 40, borderRadius: Radius.small, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: Spacing.half },
  rowTitle: { fontSize: 16 },
  kept: { textAlign: 'center' },
});
