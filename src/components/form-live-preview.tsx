import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { FormField } from '@/components/form-field';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { visibleQuestions, type FormAnswer, type FormAnswers, type FormTemplate } from '@/import/tableau';

/**
 * Aperçu en direct d'un formulaire en cours de modification (refonte web,
 * étape 5) : le formulaire tel que le demandeur le verra, mis à jour à chaque
 * modification. On peut l'essayer : les réponses données affichent ou cachent
 * les questions conditionnelles, comme au remplissage. Rien n'est enregistré.
 * La question ouverte dans l'éditeur est entourée.
 */
export function FormLivePreview({
  form,
  currentN,
  bare = false,
}: {
  form: FormTemplate;
  currentN: number | undefined;
  /** Sans le titre ni l'aide : la version web Océan les affiche déjà autour. */
  bare?: boolean;
}) {
  const theme = useTheme();
  const t = useT();
  const w = t.webFormEditor;
  const [answers, setAnswers] = useState<FormAnswers>({});
  const shown = useMemo(() => visibleQuestions(form.questions, answers), [form.questions, answers]);
  const answer = (n: number, value: FormAnswer) => setAnswers((current) => ({ ...current, [n]: value }));
  const hasAnswers = Object.keys(answers).length > 0;
  // L'aperçu défile jusqu'à la question ouverte dans l'éditeur.
  const scroll = useRef<ScrollViewInstance>(null);
  const positions = useRef(new Map<number, number>());
  useEffect(() => {
    const y = currentN === undefined ? undefined : positions.current.get(currentN);
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - Spacing.four), animated: true });
  }, [currentN]);

  return (
    <View style={styles.screen} role="region" aria-label={w.preview}>
      {!bare && (
        <View style={styles.head}>
          <View style={styles.flex}>
            <ThemedText type="smallBold" accessibilityRole="header">
              {w.preview}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
              {w.shown(shown.length, form.questions.length)}
            </ThemedText>
          </View>
          {hasAnswers && (
            <Pressable onPress={() => setAnswers({})} accessibilityRole="button" hitSlop={8}>
              <ThemedText type="smallBold" style={{ color: theme.link }}>
                {w.reset}
              </ThemedText>
            </Pressable>
          )}
        </View>
      )}
      {!bare && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
          {w.hint}
        </ThemedText>
      )}
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <ThemedText type="smallBold" style={styles.name}>
            {form.name ?? t.form.unnamed}
          </ThemedText>
          {shown.map((question) => (
            <View
              key={question.n}
              onLayout={(event) => positions.current.set(question.n, event.nativeEvent.layout.y)}
              style={[
                styles.question,
                { borderColor: question.n === currentN ? theme.link : 'transparent' },
                question.n === currentN && { backgroundColor: theme.primaryBackground },
              ]}>
              <FormField
                question={question}
                questions={form.questions}
                value={answers[question.n]}
                onChange={(value) => answer(question.n, value)}
              />
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
  },
  hint: { paddingHorizontal: Spacing.three, paddingTop: Spacing.one, paddingBottom: Spacing.two },
  content: { padding: Spacing.three, paddingTop: Spacing.one },
  sheet: { borderRadius: Radius.large, padding: Spacing.two, gap: Spacing.one },
  name: { fontSize: 17, padding: Spacing.two },
  question: { borderWidth: 2, borderRadius: Radius.medium, padding: Spacing.two },
});
