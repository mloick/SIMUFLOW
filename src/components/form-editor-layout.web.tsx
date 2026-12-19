import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { FormEditorLayoutProps } from '@/components/form-editor-layout';
import { FormLivePreview } from '@/components/form-live-preview';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { typeLabel } from '@/import/tableau';

/**
 * Éditeur de formulaire, version web (refonte web, étape 5). À partir de
 * `THREE_PANES_MIN`, trois colonnes : la liste des questions (toujours
 * visible, une ligne par question), l'éditeur au milieu, et l'aperçu en
 * direct à droite, qu'on peut essayer. En dessous, l'éditeur seul, comme sur
 * le téléphone.
 */

/** Largeur de la fenêtre (points) à partir de laquelle les trois colonnes tiennent. */
export const THREE_PANES_MIN = 1180;
const LIST_WIDTH = 260;
const PREVIEW_WIDTH = 400;

type WebPressState = { pressed: boolean; hovered?: boolean };

export function FormEditorLayout({ form, currentN, onSelect, children }: FormEditorLayoutProps) {
  const { width } = useWindowDimensions();
  const theme = useTheme();
  const t = useT();
  const fe = t.formEditor;
  if (width < THREE_PANES_MIN) return <>{children}</>;

  return (
    <View style={styles.row}>
      <View
        role="navigation"
        aria-label={t.webFormEditor.questions}
        style={[styles.list, { borderRightColor: theme.border }]}>
        <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header" style={styles.listTitle}>
          {t.webFormEditor.questions}
        </ThemedText>
        <ScrollView contentContainerStyle={styles.listContent}>
          {form.questions.map((item, position) => {
            const selected = item.n === currentN;
            return (
              <Pressable
                key={item.n}
                onPress={() => onSelect(item.n)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={(state) => [
                  styles.item,
                  item.partOf !== undefined && styles.complement,
                  (state as WebPressState).hovered && { backgroundColor: theme.surfaceMuted },
                  selected && { backgroundColor: theme.primaryBackground },
                ]}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.number}>
                  {position + 1}
                </ThemedText>
                <View style={styles.flex}>
                  <ThemedText type="small" numberOfLines={2} style={selected && { color: theme.link }}>
                    {item.label.split('\n')[0] || fe.untitled}
                    {item.mandatory && <ThemedText style={{ color: theme.danger }}> *</ThemedText>}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.meta}>
                    {[fe.types[item.type] ?? typeLabel(item.type), item.conditions.length > 0 ? fe.conditional : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </ThemedText>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <View style={styles.editor}>{children}</View>
      <View style={[styles.preview, { borderLeftColor: theme.border, backgroundColor: theme.surfaceMuted }]}>
        <FormLivePreview form={form} currentN={currentN} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  flex: { flex: 1, minWidth: 0 },
  list: { width: LIST_WIDTH, borderRightWidth: 1 },
  listTitle: { paddingHorizontal: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.two },
  listContent: { paddingHorizontal: Spacing.two, paddingBottom: Spacing.four, gap: 2 },
  item: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderRadius: Radius.medium,
  },
  complement: { marginLeft: Spacing.three },
  number: { width: 22, textAlign: 'right' },
  meta: { fontSize: 12 },
  editor: { flex: 1, minWidth: 0 },
  preview: { width: PREVIEW_WIDTH, borderLeftWidth: 1 },
});
