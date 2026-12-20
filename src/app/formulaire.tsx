import { router, useFocusEffect } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnonymizeOption } from '@/components/anonymize-option';
import { Badge, type BadgeTone } from '@/components/badge';
import { FormField } from '@/components/form-field';
import { FormMoreSheet, MoreRow } from '@/components/form-more-sheet';
import { pickWorkflowFor } from '@/components/pick-workflow';
import { PrimaryButton } from '@/components/primary-button';
import { situationMeta } from '@/components/situation-list';
import { StateMessage } from '@/components/state-message';
import { PressableScale } from '@/components/pressable-scale';
import { SymbolView, type SymbolViewProps } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { keepFormWorkflow, processForForm, startFormTracking, syncShownWorkflowEdits } from '@/data/form-chain';
import {
  anonymizeShown,
  keepSentAnswers,
  markShownSaved,
  saveForm,
  setShownWorkflow,
  useShownForm,
  type LinkedWorkflow,
} from '@/data/form-store';
import { parseHiddenWords, type Process } from '@/domain';
import { useTheme } from '@/hooks/use-theme';
import { formToBuilderSheetHtml } from '@/export/catalog-builder-pdf';
import { builderSheetFileName, formToBuilderSheet } from '@/export/catalog-builder-sheet';
import { sharePdf, shareTextFile } from '@/utils/share-file';
import { useT } from '@/i18n';
import { ImportError } from '@/import';
import {
  answerSummary,
  checkAnswers,
  chosenPage,
  chosenSituation,
  findFormLink,
  pageLabel,
  situationName,
  visibleQuestions,
  type AnswerLine,
  type FormTemplate,
  type FormAnswer,
  type FormAnswers,
  type FormWarning,
} from '@/import/tableau';

const TONES: Record<FormWarning['level'], BadgeTone> = { rouge: 'danger', orange: 'warning', info: 'neutral' };

/**
 * « Formulaire » : le formulaire décrit par un template, tel que le
 * demandeur le verra sur le portail de demande, et qu'on peut remplir. Les
 * questions conditionnelles apparaissent selon les réponses ; « Envoyer la
 * demande » vérifie les réponses obligatoires et les formats, puis montre le
 * récapitulatif. Rien n'est envoyé : c'est une simulation.
 */
export default function FormScreen() {
  const theme = useTheme();
  const t = useT();
  const f = t.form;
  const { count } = t.format;
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const positions = useRef(new Map<number, number>());
  const cardTop = useRef(0);
  const shown = useShownForm();
  // Retour de la simulation : le workflow reprend les corrections faites dans l'éditeur.
  useFocusEffect(syncShownWorkflowEdits);
  const form = shown?.form ?? null;
  const workflow = shown?.workflow ?? null;
  const [savedId, setSavedId] = useState<string | null>(shown?.savedId ?? null);
  const [linkError, setLinkError] = useState<string | null>(null);
  /** « Modifier » du workflow lié : ouvre Changer de workflow / Délier. */
  const [workflowMenu, setWorkflowMenu] = useState(false);
  const [answers, setAnswers] = useState<FormAnswers>({});
  const [attempted, setAttempted] = useState(false);
  const [sent, setSent] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  /** La ligne dépliée dans la feuille « Plus » : points à vérifier ou suite de l'envoi. */
  const [unfolded, setUnfolded] = useState<'check' | 'after' | null>(null);
  const [builderError, setBuilderError] = useState<string | null>(null);
  const [hiddenWords, setHiddenWords] = useState(shown?.anonymous?.hidden.join(', ') ?? '');
  /** Le switch : le formulaire à remplir, ou son workflow seul, à simuler sans le formulaire. */
  const [view, setView] = useState<'form' | 'workflow'>(
    shown?.workflow && shown.form.questions.length === 0 ? 'workflow' : 'form',
  );

  // Formulaire modifié dans l'éditeur : les réponses repartent de zéro.
  const [formSeen, setFormSeen] = useState(form);
  if (form !== formSeen) {
    setFormSeen(form);
    setAnswers({});
    setAttempted(false);
    setSent(false);
  }

  const visible = useMemo(
    () => new Set(form ? visibleQuestions(form.questions, answers).map((q) => q.n) : []),
    [form, answers],
  );
  const problems = useMemo(
    () => (form && attempted ? checkAnswers(form.questions, answers, t) : new Map<number, string>()),
    [form, answers, attempted, t],
  );

  if (!form) {
    return (
      <View style={[styles.empty, { backgroundColor: theme.background }]}>
        <StateMessage
          icon={{ ios: 'doc.text', android: 'description' }}
          tone="primary"
          action={{ label: t.share.close, onPress: () => router.back() }}
          title={f.empty}
          message={f.emptyText}
        />
      </View>
    );
  }

  const hidden = form.questions.length - visible.size;

  /** Lier un workflow : un classeur SLA / OLA dont les situations sont des choix du formulaire, ou un process. */
  const pickWorkflow = async () => {
    try {
      const next = await pickWorkflowFor(form, f.noLink);
      if (!next) return;
      setShownWorkflow(next);
      setLinkError(null);
    } catch (cause) {
      setLinkError(cause instanceof ImportError ? cause.message : f.readError);
    }
  };
  const unlink = () => setShownWorkflow(null);

  /**
   * Ferme la feuille « Plus », puis lance l'action. Sur iOS, un sélecteur de
   * fichier ou un partage ouvert pendant que la feuille se ferme ne s'affiche
   * pas : on attend la fin de l'animation.
   */
  const afterSheet = (action: () => void) => {
    setMoreOpen(false);
    if (Platform.OS === 'ios') setTimeout(action, 400);
    else action();
  };

  /**
   * Fiche à suivre pour reconstruire le formulaire dans le Catalog Builder :
   * en PDF (valeurs à copier encadrées), ou en texte Markdown à retoucher.
   */
  const exportSheet = async (format: 'pdf' | 'md') => {
    setBuilderError(null);
    try {
      const fileName = builderSheetFileName(form, format);
      if (format === 'pdf') await sharePdf(fileName, formToBuilderSheetHtml(form), f.builderSheet);
      else await shareTextFile(fileName, formToBuilderSheet(form), 'text/markdown', f.builderSheet);
    } catch (cause) {
      setBuilderError(cause instanceof Error && cause.message ? cause.message : f.builderError);
    }
  };

  const openMore = (row: 'check' | 'after' | null = null) => {
    setUnfolded(row);
    setMoreOpen(true);
  };
  const unfold = (row: 'check' | 'after') => setUnfolded(unfolded === row ? null : row);
  const afterSend = [
    form.assignmentGroup ? f.ticketShort(form.assignmentGroup) : null,
    form.tasks.length > 0 ? count(form.tasks.length, f.taskWord) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const workflowChip =
    workflow?.kind === 'situations'
      ? f.workflowChip(count(workflow.situations.length, t.words.situation))
      : workflow?.pages
        ? f.workflowChip(count(workflow.pages.length, t.words.page))
        : workflow
          ? f.processChip
          : f.noWorkflowChip;
  const workflowDetail =
    workflow?.kind === 'situations'
      ? `${workflow.source || f.workflow} · ${count(workflow.situations.length, t.words.situation)}`
      : workflow?.pages
        ? `${workflow.source || f.workflow} · ${count(workflow.pages.length, t.words.page)}`
        : workflow
          ? workflow.process.name
          : f.moreNoWorkflowText;
  /** Anonymiser : les groupes deviennent Service A, B…, partout, workflow compris. */
  const toggleAnonymous = () => anonymizeShown(shown?.anonymous ? null : parseHiddenWords(hiddenWords));
  const changeHiddenWords = (value: string) => {
    setHiddenWords(value);
    if (shown?.anonymous) anonymizeShown(parseHiddenWords(value));
  };
  const keep = () => {
    const id = saveForm(form, shown?.source ?? '', workflow);
    if (shown && workflow) keepFormWorkflow({ ...shown, workflow });
    markShownSaved(id);
    setSavedId(id);
  };
  const workflowCard = (
    <WorkflowCard
      form={form}
      workflow={workflow}
      saved={savedId !== null}
      error={linkError}
      onPick={pickWorkflow}
      onUnlink={unlink}
      onKeep={keep}
    />
  );

  const answer = (n: number, value: FormAnswer) => setAnswers((current) => ({ ...current, [n]: value }));

  const send = () => {
    setAttempted(true);
    const found = checkAnswers(form.questions, answers);
    if (found.size > 0) {
      const first = Math.min(...found.keys());
      scroll.current?.scrollTo({
        y: Math.max(0, cardTop.current + (positions.current.get(first) ?? 0) - Spacing.three),
        animated: true,
      });
      return;
    }
    // Seules les réponses aux questions affichées partent avec la demande.
    keepSentAnswers(Object.fromEntries(Object.entries(answers).filter(([n]) => visible.has(Number(n)))));
    setSent(true);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const restart = () => {
    setAnswers({});
    setAttempted(false);
    setSent(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  if (sent) {
    const lines = answerSummary(form.questions, answers);
    return (
      <ScrollView
        ref={scroll}
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <View style={[styles.card, styles.padded, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.row}>
            <SymbolView
              name={{ ios: 'checkmark.circle.fill', android: 'check_circle' }}
              size={28}
              tintColor={theme.success}
            />
            <ThemedText type="subtitle" accessibilityRole="header" style={styles.flex}>
              {f.ready}
            </ThemedText>
          </View>
          <ThemedText themeColor="textSecondary">{f.filled(form.name ?? null)}</ThemedText>
        </View>

        <View style={styles.section}>
          <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
            {f.summary(count(lines.length, f.answer))}
          </ThemedText>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {lines.length === 0 && (
              <ThemedText type="small" themeColor="textSecondary" style={styles.line}>
                {f.noAnswer}
              </ThemedText>
            )}
            {lines.map((line, index) => (
              <View
                key={line.n}
                style={[
                  styles.line,
                  index > 0 && { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth },
                ]}>
                <ThemedText type="small" themeColor="textSecondary">
                  {line.label}
                </ThemedText>
                <ThemedText>{line.answer}</ThemedText>
              </View>
            ))}
          </View>
        </View>

        {shown && (
          <NextStep
            form={form}
            workflow={workflow}
            lines={lines}
            answers={answers}
            run={(index) => processForForm({ ...shown, workflow }, index)}
          />
        )}

        {workflowCard}

        <View style={styles.actions}>
          <PrimaryButton label={f.editAnswers} onPress={() => setSent(false)} />
          <Pressable onPress={restart} accessibilityRole="button" style={styles.secondary}>
            <ThemedText type="link" style={{ color: theme.link }}>
              {f.newRequest}
            </ThemedText>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      ref={scroll}
      style={{ backgroundColor: theme.background }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
      <View style={[styles.card, styles.padded, styles.top, { backgroundColor: theme.surface }]}>
        <ThemedText type="subtitle" accessibilityRole="header">
          {form.name ?? f.unnamed}
        </ThemedText>
        {form.description && <ThemedText themeColor="textSecondary">{form.description}</ThemedText>}
        <View style={styles.badges}>
          <Badge label={count(form.questions.length, t.words.question)} />
          {form.ticketType && <Badge label={form.ticketType} />}
          <Pressable
            onPress={() => openMore()}
            accessibilityRole="button"
            accessibilityHint={f.moreHint}
            style={[styles.chip, { backgroundColor: workflow ? theme.successBackground : theme.surfaceMuted }]}>
            <SymbolView
              name={{ ios: 'link', android: 'link' }}
              size={14}
              tintColor={workflow ? theme.success : theme.textSecondary}
            />
            <ThemedText type="smallBold" style={{ color: workflow ? theme.success : theme.textSecondary }}>
              {workflowChip}
            </ThemedText>
          </Pressable>
          {form.warnings.length > 0 && (
            <Pressable
              onPress={() => openMore('check')}
              accessibilityRole="button"
              accessibilityHint={f.checkHint}
              style={[styles.chip, { backgroundColor: theme.warningBackground }]}>
              <ThemedText type="smallBold" style={{ color: theme.warning }}>
                {f.checkChip(count(form.warnings.length, f.point))}
              </ThemedText>
            </Pressable>
          )}
          {shown?.anonymous && <Badge label={f.anonymousChip} tone="primary" />}
          <View accessible accessibilityLabel={f.simulationHint}>
            <Badge label={f.simulation} />
          </View>
        </View>
        <View style={styles.tools}>
          <ToolButton
            label={f.modify}
            hint={f.editHint}
            icon={{ ios: 'pencil', android: 'edit' }}
            onPress={() => router.push('/formulaire-modifier')}
          />
          <ToolButton
            label={f.share}
            hint={f.shareHint}
            icon={{ ios: 'square.and.arrow.up', android: 'ios_share' }}
            onPress={() => router.push({ pathname: '/partager-lien', params: { source: 'form' } })}
          />
          <ToolButton
            label={f.more}
            hint={f.moreHint}
            icon={{ ios: 'ellipsis', android: 'more_horiz' }}
            onPress={() => openMore()}
          />
        </View>
      </View>

      {workflow && (
        <View style={[styles.segmented, { backgroundColor: theme.field }]} accessibilityRole="tablist">
          {(['form', 'workflow'] as const).map((item) => {
            const active = (workflow ? view : 'form') === item;
            return (
              <Pressable
                key={item}
                onPress={() => setView(item)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.segment, active && { backgroundColor: theme.surface }]}>
                <ThemedText type="smallBold" style={{ color: active ? theme.text : theme.textSecondary }}>
                  {item === 'form' ? f.viewForm : f.viewWorkflow}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      )}

      {(linkError || builderError) && (
        <ThemedText type="small" style={{ color: theme.danger }} accessibilityRole="alert">
          {linkError ?? builderError}
        </ThemedText>
      )}

      {workflow && view === 'workflow' && shown && (
        <WorkflowParts workflow={workflow} run={(index) => processForForm({ ...shown, workflow }, index)} />
      )}

      {hidden > 0 && (!workflow || view === 'form') && (
        <View style={styles.hiddenLine}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
            {f.willAppear(hidden, count(hidden, t.words.question))}
          </ThemedText>
          <Pressable
            onPress={() => setShowHidden(!showHidden)}
            accessibilityRole="switch"
            accessibilityState={{ checked: showHidden }}
            accessibilityHint={f.hiddenHint}
            hitSlop={8}
            style={styles.linkButton}>
            <ThemedText type="smallBold" style={{ color: theme.link }}>
              {showHidden ? f.hideHidden : f.showHidden}
            </ThemedText>
          </Pressable>
        </View>
      )}

      <FormMoreSheet
        visible={moreOpen}
        onClose={() => setMoreOpen(false)}
        keepLabel={f.keep(Boolean(workflow))}
        kept={savedId !== null ? f.kept : null}
        onKeep={keep}>
        <MoreRow
          icon={{ ios: 'link', android: 'link' }}
          tone={workflow ? 'success' : 'neutral'}
          title={workflow ? f.moreWorkflow : f.moreNoWorkflow}
          detail={workflowDetail}
          right={
            <Pressable
              onPress={() => (workflow ? setWorkflowMenu(!workflowMenu) : afterSheet(pickWorkflow))}
              accessibilityRole="button"
              accessibilityLabel={workflow ? f.editWorkflow : f.linkWorkflow}
              accessibilityState={workflow ? { expanded: workflowMenu } : undefined}
              hitSlop={8}
              style={styles.linkButton}>
              <ThemedText type="smallBold" style={{ color: theme.link }}>
                {workflow ? f.moreEdit : f.moreLink}
              </ThemedText>
            </Pressable>
          }>
          {workflow && workflowMenu && (
            <WorkflowChoices
              onChange={() => {
                setWorkflowMenu(false);
                afterSheet(pickWorkflow);
              }}
              onUnlink={() => {
                setWorkflowMenu(false);
                unlink();
              }}
            />
          )}
        </MoreRow>
        {form.warnings.length > 0 && (
          <MoreRow
            icon={{ ios: 'exclamationmark.circle', android: 'error' }}
            tone="warning"
            title={f.toCheck}
            detail={count(form.warnings.length, f.point)}
            expanded={unfolded === 'check'}
            onPress={() => unfold('check')}>
            {unfolded === 'check' &&
              form.warnings.map((warning, index) => (
                <View
                  key={`${warning.cell}-${index}`}
                  style={[styles.warning, { backgroundColor: theme.surfaceMuted }]}>
                  <View style={styles.row}>
                    <Badge label={f.levels[warning.level]} tone={TONES[warning.level]} />
                    <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                      {warning.sheet}
                      {warning.cell ? ` · ${warning.cell}` : ''}
                    </ThemedText>
                  </View>
                  <ThemedText type="small">{warning.message}</ThemedText>
                  {warning.question && (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.italic}>
                      {f.question(warning.question)}
                    </ThemedText>
                  )}
                </View>
              ))}
          </MoreRow>
        )}
        {afterSend !== '' && (
          <MoreRow
            icon={{ ios: 'list.bullet', android: 'list' }}
            tone="primary"
            title={f.afterSend}
            detail={afterSend}
            expanded={unfolded === 'after'}
            onPress={() => unfold('after')}>
            {unfolded === 'after' && (
              <View style={[styles.warning, { backgroundColor: theme.surfaceMuted }]}>
                {form.assignmentGroup && <ThemedText type="small">{f.assignedTo(form.assignmentGroup)}</ThemedText>}
                {form.summary && (
                  <ThemedText type="small" themeColor="textSecondary">
                    {f.summaryLine(form.summary)}
                  </ThemedText>
                )}
                {form.tasks.map((task) => (
                  <ThemedText key={task.n} type="small">
                    {f.task(String(task.sequence ?? task.n), task.description ?? null)}
                    {task.group ? ` · ${task.group}` : ''}
                  </ThemedText>
                ))}
              </View>
            )}
          </MoreRow>
        )}
        <View style={[styles.sheetItem, { borderBottomColor: theme.border }]}>
          <AnonymizeOption
            checked={!!shown?.anonymous}
            onToggle={toggleAnonymous}
            hidden={hiddenWords}
            onChangeHidden={changeHiddenWords}
            label={f.anonymize}
            description={f.anonymizeHint}
            result={
              shown?.anonymous
                ? `${count(shown.anonymous.actorCount, f.renamedGroup)}${savedId ? f.savedFollows : ''}`
                : undefined
            }
          />
        </View>
        <MoreRow
          icon={{ ios: 'list.bullet.clipboard', android: 'checklist' }}
          tone="neutral"
          title={f.builderSheet}
          detail={f.builderExport}
          onPress={() => afterSheet(() => exportSheet('pdf'))}
          accessibilityHint={f.builderExportHint}
          last>
          <Pressable
            onPress={() => afterSheet(() => exportSheet('md'))}
            accessibilityRole="button"
            accessibilityHint={f.builderMarkdownHint}
            hitSlop={8}
            style={styles.sheetLink}>
            <ThemedText type="small" style={{ color: theme.link }}>
              {f.builderMarkdown}
            </ThemedText>
          </Pressable>
        </MoreRow>
      </FormMoreSheet>

      {(!workflow || view === 'form') && (
      <View
        onLayout={(event) => (cardTop.current = event.nativeEvent.layout.y)}
        style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.header}>
          <ThemedText type="small" themeColor="textSecondary">
            <ThemedText type="small" style={{ color: theme.danger }}>
              *
            </ThemedText>{' '}
            {f.required}
          </ThemedText>
        </View>

        {form.questions.map((question) => {
          const shown = visible.has(question.n);
          if (!shown && !showHidden) return null;
          return (
            <View
              key={question.n}
              onLayout={(event) => positions.current.set(question.n, event.nativeEvent.layout.y)}
              style={[
                styles.question,
                { borderTopColor: theme.border },
                // Un complément (description du fichier, précision…) fait corps avec sa question.
                question.partOf !== undefined && [styles.complement, { borderLeftColor: theme.primaryBackground }],
                !shown && styles.hidden,
              ]}
              accessibilityElementsHidden={!shown}
              importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
              pointerEvents={shown ? 'auto' : 'none'}>
              <FormField
                question={question}
                questions={form.questions}
                value={answers[question.n]}
                onChange={(value) => answer(question.n, value)}
                error={shown ? problems.get(question.n) : null}
              />
            </View>
          );
        })}

        {form.questions.length > 0 && (
          <View style={[styles.question, styles.submitArea, { borderTopColor: theme.border }]}>
            {problems.size > 0 && (
              <ThemedText
                type="smallBold"
                style={[styles.center, { color: theme.danger }]}
                accessibilityLiveRegion="polite">
                {f.toFix(count(problems.size, f.answer))}
              </ThemedText>
            )}
            <PrimaryButton label={f.send} onPress={send} />
          </View>
        )}
      </View>
      )}
    </ScrollView>
  );
}

/** Le workflow lié au formulaire : ce qui suit l'envoi. Lier, changer, retirer ; garder le formulaire. */
function WorkflowCard({
  form,
  workflow,
  saved,
  error,
  onPick,
  onUnlink,
  onKeep,
}: {
  form: FormTemplate;
  workflow: LinkedWorkflow | null;
  saved: boolean;
  error: string | null;
  onPick: () => void;
  onUnlink: () => void;
  onKeep: () => void;
}) {
  const theme = useTheme();
  const t = useT();
  const f = t.form;
  const { count } = t.format;
  const link = workflow?.kind === 'situations' ? findFormLink(form, workflow.situations) : null;
  const [menu, setMenu] = useState(false);
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
        {f.linked}
      </ThemedText>
      <View style={[styles.card, styles.padded, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.row}>
          <SymbolView
            name={workflow ? { ios: 'link', android: 'link' } : { ios: 'doc.text', android: 'description' }}
            size={20}
            tintColor={workflow ? theme.link : theme.textSecondary}
          />
          <ThemedText type="smallBold" style={styles.flex}>
            {workflow ? workflow.source || f.workflow : f.formOnly}
          </ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {workflow?.kind === 'situations'
            ? f.situationsLink(
                count(workflow.situations.length, t.words.situation),
                link?.question.label.split('\n')[0] ?? '?',
                count(link?.linked ?? 0, f.linkedChoice),
              )
            : workflow?.pages
              ? f.pagesLink(count(workflow.pages.length, t.words.page))
              : workflow
                ? f.processLink(workflow.process.name)
                : f.noWorkflow}
        </ThemedText>
        {error && (
          <ThemedText type="small" style={{ color: theme.danger }} accessibilityLiveRegion="polite">
            {error}
          </ThemedText>
        )}
        <View style={styles.links}>
          <Pressable
            onPress={() => (workflow ? setMenu(!menu) : onPick())}
            accessibilityRole="button"
            accessibilityLabel={workflow ? f.editWorkflow : undefined}
            accessibilityState={workflow ? { expanded: menu } : undefined}
            hitSlop={8}
            style={styles.linkButton}>
            <ThemedText type="link" style={{ color: theme.link }}>
              {workflow ? f.moreEdit : f.linkWorkflow}
            </ThemedText>
          </Pressable>
        </View>
        {workflow && menu && (
          <WorkflowChoices
            onChange={() => {
              setMenu(false);
              onPick();
            }}
            onUnlink={() => {
              setMenu(false);
              onUnlink();
            }}
          />
        )}
        <View style={[styles.keep, { borderTopColor: theme.border }]}>
          {saved ? (
            <ThemedText type="small" themeColor="textSecondary">
              {f.kept}
            </ThemedText>
          ) : (
            <Pressable onPress={onKeep} accessibilityRole="button" hitSlop={8} style={styles.linkButton}>
              <ThemedText type="link" style={{ color: theme.link }}>
                {f.keep(Boolean(workflow))}
              </ThemedText>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

/** Un des trois boutons sous le titre : icône au-dessus, libellé court en dessous. */
/** Les deux choix du bouton « Modifier » d'un workflow lié : en changer, ou le délier. */
function WorkflowChoices({ onChange, onUnlink }: { onChange: () => void; onUnlink: () => void }) {
  const theme = useTheme();
  const f = useT().form;
  return (
    <View style={styles.links}>
      <Pressable onPress={onChange} accessibilityRole="button" hitSlop={8} style={styles.linkButton}>
        <ThemedText type="link" style={{ color: theme.link }}>
          {f.changeWorkflow}
        </ThemedText>
      </Pressable>
      <Pressable onPress={onUnlink} accessibilityRole="button" hitSlop={8} style={styles.linkButton}>
        <ThemedText type="link" style={{ color: theme.danger }}>
          {f.unlink}
        </ThemedText>
      </Pressable>
    </View>
  );
}

function ToolButton({
  label,
  hint,
  icon,
  onPress,
}: {
  label: string;
  hint: string;
  icon: SymbolViewProps['name'];
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={[styles.tool, { backgroundColor: theme.primaryBackground }]}>
      <SymbolView name={icon} size={22} tintColor={theme.link} />
      <ThemedText type="smallBold" style={{ color: theme.link }}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

/**
 * Le workflow seul (switch « Workflow ») : chaque situation ou page se simule
 * tout de suite, sans remplir le formulaire.
 */
function WorkflowParts({ workflow, run }: { workflow: LinkedWorkflow; run: (index: number | null) => Process | null }) {
  const theme = useTheme();
  const t = useT();
  const f = t.form;
  const parts: { index: number | null; title: string; detail: string }[] =
    workflow.kind === 'situations'
      ? workflow.situations.map((situation, index) => ({
          index,
          title: situationName(situation),
          detail: situationMeta(situation, t),
        }))
      : (workflow.pages ?? [workflow.process]).map((page, index) => ({
          index: workflow.pages ? index : null,
          title: workflow.pages ? pageLabel(page.name) : page.name,
          detail: t.format.count(page.steps.filter((step) => step.kind === 'task').length, t.words.step),
        }));
  const simulate = (index: number | null) => {
    const process = run(index);
    if (process) router.push({ pathname: '/simulation/[id]', params: { id: process.id } });
  };
  return (
    <View style={styles.section}>
      <ThemedText type="small" themeColor="textSecondary">
        {f.workflowOnlyIntro}
      </ThemedText>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {parts.map((part, position) => (
          <Pressable
            key={`${part.index}-${part.title}`}
            onPress={() => simulate(part.index)}
            accessibilityRole="button"
            accessibilityLabel={f.simulatePart(part.title)}
            style={[
              styles.line,
              styles.partRow,
              position > 0 && { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth },
            ]}>
            <View style={styles.flex}>
              <ThemedText type="smallBold">{part.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {part.detail}
              </ThemedText>
            </View>
            <SymbolView
              name={{ ios: 'play.circle.fill', android: 'play_circle' }}
              size={28}
              tintColor={theme.primary}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Après « Demande prête » : la situation choisie et son process, à simuler ou à suivre en vrai. */
function NextStep({
  form,
  workflow,
  lines,
  answers,
  run,
}: {
  form: FormTemplate;
  workflow: LinkedWorkflow | null;
  lines: AnswerLine[];
  answers: FormAnswers;
  /** Crée (une fois) le process qui suit, pour la situation ou la page `index`, ou le process lié. */
  run: (index: number | null) => Process | null;
}) {
  const theme = useTheme();
  const t = useT();
  const f = t.form;
  if (!workflow) {
    return (
      <View style={[styles.notice, { backgroundColor: theme.primaryBackground }]}>
        <SymbolView name={{ ios: 'info.circle', android: 'info' }} size={20} tintColor={theme.link} />
        <ThemedText type="small" style={styles.flex}>
          {form.assignmentGroup ? f.ticketTo(form.assignmentGroup) : ''}
          {f.notLinked}
        </ThemedText>
      </View>
    );
  }

  const chosen = workflow.kind === 'situations' ? chosenSituation(form, workflow.situations, answers) : null;
  // Schéma de plusieurs pages : la réponse, ou le nom du formulaire, choisit la page.
  const page =
    workflow.kind === 'process' && workflow.pages
      ? chosenPage(
          form,
          workflow.pages.map((one) => pageLabel(one.name)),
          answers,
        )
      : null;
  const index = chosen?.kind === 'situation' ? chosen.index : (page?.index ?? null);
  const situation =
    chosen?.kind === 'situation' && workflow.kind === 'situations' ? workflow.situations[chosen.index] : null;
  const followed =
    workflow.kind === 'process'
      ? page
        ? page.index !== null
          ? workflow.pages?.[page.index]
          : null
        : workflow.process
      : null;
  const ready = situation !== null || (followed ?? null) !== null;

  const simulate = () => {
    const process = run(index);
    if (process) router.push({ pathname: '/simulation/[id]', params: { id: process.id } });
  };
  const track = () => {
    const process = run(index);
    if (!process) return;
    const id = startFormTracking(process, form.name ?? f.request, lines, workflow.kind === 'situations');
    if (id) router.push({ pathname: '/suivi/[id]', params: { id } });
  };

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
        {f.next}
      </ThemedText>
      <View
        style={[
          styles.card,
          styles.padded,
          { backgroundColor: theme.surface, borderColor: ready ? theme.primary : theme.border },
        ]}>
        {chosen?.kind === 'situation' && situation && (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {f.chosen(chosen.option)}
            </ThemedText>
            <ThemedText type="subtitle">{situationName(situation)}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {situationMeta(situation, t)} · {t.situations.variants[situation.variant]}
            </ThemedText>
          </>
        )}
        {chosen?.kind === 'unmatched' && (
          <ThemedText style={{ color: theme.warning }}>{f.unmatched(chosen.option)}</ThemedText>
        )}
        {chosen?.kind === 'unanswered' && <ThemedText style={{ color: theme.warning }}>{f.unanswered}</ThemedText>}
        {chosen?.kind === 'no-link' && <ThemedText style={{ color: theme.warning }}>{f.noMatch}</ThemedText>}
        {followed && (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {page?.by === 'answer' ? f.pageChosen(page.option) : page?.by === 'name' ? f.pageByName : f.linkedProcess}
            </ThemedText>
            <ThemedText type="subtitle">{followed.name}</ThemedText>
            {page?.by === 'first' && (
              <ThemedText type="small" style={{ color: theme.warning }}>
                {f.pageFirst}
              </ThemedText>
            )}
          </>
        )}
        {page?.by === 'unmatched' && (
          <ThemedText style={{ color: theme.warning }}>{f.pageUnmatched(page.option)}</ThemedText>
        )}
        {page?.by === 'unanswered' && <ThemedText style={{ color: theme.warning }}>{f.pageUnanswered}</ThemedText>}
        {ready && (
          <View style={styles.actions}>
            <PrimaryButton label={f.simulate} onPress={simulate} />
            <Pressable onPress={track} accessibilityRole="button" style={styles.secondary}>
              <ThemedText type="link" style={{ color: theme.link }}>
                {f.track}
              </ThemedText>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.four,
    padding: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  empty: { flex: 1, justifyContent: 'center', padding: Spacing.four },
  flex: { flex: 1 },
  notice: { flexDirection: 'row', gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.large },
  card: { borderRadius: Radius.large, overflow: 'hidden' },
  padded: { padding: Spacing.three, gap: Spacing.one },
  header: { gap: Spacing.two, padding: Spacing.three },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  question: { padding: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  complement: { borderTopWidth: 0, paddingTop: 0, marginLeft: Spacing.three, borderLeftWidth: 2 },
  submitArea: { gap: Spacing.two },
  center: { textAlign: 'center' },
  hidden: { opacity: 0.45 },
  top: { gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three - Spacing.one,
    paddingVertical: Spacing.one,
  },
  tools: { flexDirection: 'row', gap: Spacing.two, paddingTop: Spacing.one },
  tool: {
    flex: 1,
    minHeight: 68,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    padding: Spacing.two,
  },
  hiddenLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.one },
  sheetItem: { paddingVertical: Spacing.three - Spacing.one, borderBottomWidth: StyleSheet.hairlineWidth },
  sheetLink: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    marginLeft: 40 + Spacing.three - Spacing.one,
  },
  line: { gap: Spacing.half, padding: Spacing.three },
  actions: { gap: Spacing.two },
  secondary: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.four },
  linkButton: { minHeight: 44, justifyContent: 'center' },
  keep: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two },
  section: { gap: Spacing.two },
  warning: { gap: Spacing.one, padding: Spacing.three, borderRadius: Radius.medium },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  italic: { fontStyle: 'italic' },
  segmented: { flexDirection: 'row', borderRadius: Radius.medium, padding: Spacing.half },
  segment: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.small },
  partRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
