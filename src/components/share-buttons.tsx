import { StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/pressable-scale';
import { SymbolView, type SymbolViewProps } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

/**
 * Les deux boutons de partage sous le titre : « Inviter » (plein) pour l'équipe
 * qui a un compte, « Lien » (contour) pour n'importe qui, sans compte. Une ligne
 * dit la différence. Sans `onInvite`, seul « Lien » s'affiche.
 */
export function ShareButtons({ onInvite, onLink }: { onInvite?: () => void; onLink: () => void }) {
  const t = useT();
  const s = t.shareButtons;

  return (
    <View style={styles.block}>
      <View style={styles.row}>
        {onInvite && (
          <Pill
            label={s.invite}
            hint={s.inviteHint}
            icon={{ ios: 'person.badge.plus', android: 'person_add' }}
            onPress={onInvite}
            filled
          />
        )}
        <Pill label={s.link} hint={s.linkHint} icon={{ ios: 'link', android: 'link' }} onPress={onLink} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {onInvite ? s.explain : s.explainLink}
      </ThemedText>
    </View>
  );
}

function Pill({
  label,
  hint,
  icon,
  onPress,
  filled = false,
}: {
  label: string;
  hint: string;
  icon: SymbolViewProps['name'];
  onPress: () => void;
  filled?: boolean;
}) {
  const theme = useTheme();
  const color = filled ? theme.onPrimary : theme.link;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={[
        styles.pill,
        filled
          ? { backgroundColor: theme.primary, borderColor: theme.primary }
          : { backgroundColor: theme.surface, borderColor: theme.primary },
      ]}>
      <SymbolView name={icon} size={20} tintColor={color} />
      <ThemedText type="link" style={[styles.label, { color }]}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.two },
  pill: {
    flex: 1,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    borderRadius: Radius.pill,
    borderWidth: 2,
    paddingHorizontal: Spacing.three,
  },
  label: { fontWeight: 800 },
});
