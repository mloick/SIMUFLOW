import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { ProcessDiagram } from '@/components/process-diagram';
import { StateMessage } from '@/components/state-message';
import { SymbolView, type SymbolViewProps } from '@/components/symbol';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { getProcess, isImported, updateImportedProcess } from '@/data/process-store';
import { learnFromCorrection } from '@/data/rules-store';
import {
  actorsOf,
  addBranch,
  addParallelBranch,
  addStepAfter,
  makeDecision,
  makeParallel,
  removeLink,
  removeStep,
  renameLink,
  setSla,
  summarize,
  updateStep,
  type Process,
  type Step,
  type StepKind,
} from '@/domain';
import { useTheme } from '@/hooks/use-theme';
import { layoutProcess } from '@/simulation/layout';
import { confirmAction } from '@/utils/confirm';
import { useT } from '@/i18n';

const KINDS: StepKind[] = ['start', 'task', 'decision', 'parallel', 'end'];
/** Place laissée sous la frise quand la barre d'actions est affichée. */
const BAR_SPACE = 150;
/** Fond des boutons de la barre d'actions (lisible sur la barre en mode clair comme en mode sombre). */
const BAR_BUTTON = 'rgba(127, 127, 127, 0.25)';

/**
 * Éditeur d'un process importé, en frise (maquette B + C) : les étapes de haut en bas, une barre
 * d'actions en bas pour l'étape touchée (Renommer, Qui ?, Après, Plus d'infos), et un panneau avec
 * tous ses réglages : titre, genre d'étape, acteur, délai (OLA), suites, cas ajoutés ou retirés.
 * SLA du process en bas. Les changements restent un brouillon jusqu'à « Enregistrer » ; le diagnostic
 * suit en direct. Les modifications passent par les mêmes fonctions du domaine qu'avant.
 */
export default function EditProcessScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const process = getProcess(id);
  const theme = useTheme();
  const t = useT();

  if (!process || !isImported(id)) {
    return (
      <View style={[styles.screen, { backgroundColor: theme.background }]}>
        <StateMessage
          icon={{ ios: 'exclamationmark.circle', android: 'error' }}
          tone="danger"
          title={t.detail.notFound}
          message={t.editor.notFoundText}
          action={{ label: t.tracking.back, onPress: () => router.back() }}
        />
      </View>
    );
  }
  return <Editor original={process} />;
}

function Editor({ original }: { original: Process }) {
  const theme = useTheme();
  const t = useT();
  const e = t.editor;
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(original);
  // L'étape choisie dans la frise (barre d'actions en bas), et le panneau « Plus d'infos » ouvert ou non.
  const [selected, setSelected] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // « Frise » (la liste de haut en bas) ou « Schéma » (le dessin du process, où l'on touche une étape).
  const [view, setView] = useState<'frise' | 'schema'>('frise');
  // Les boutons de l'en-tête peuvent garder une ancienne version de la fonction :
  // ils lisent le brouillon ici.
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);

  const summary = useMemo(() => summarize(draft), [draft]);
  const actors = useMemo(() => actorsOf(draft), [draft]);
  const toFix = summary.errorCount + summary.warningCount;
  const selectedIndex = draft.steps.findIndex((step) => step.id === selected);
  const selectedStep = selectedIndex >= 0 ? draft.steps[selectedIndex] : undefined;
  const layout = useMemo(() => layoutProcess(draft), [draft]);
  // Schéma de l'éditeur : toutes les flèches en trait plein neutre, sans couleurs de familles.
  const neutral = useMemo(
    () => ({ strokes: new Map(layout.edges.map((edge) => [edge.id, [{ color: theme.textSecondary, bold: false }]])) }),
    [layout, theme.textSecondary],
  );

  const save = () => {
    if (latest.current !== original) {
      updateImportedProcess(latest.current);
      // Ce qui vaut pour tout le schéma (un acteur renommé partout, une forme = un rôle) sert aux imports suivants.
      learnFromCorrection(original, latest.current);
    }
    router.back();
  };
  const cancel = () => {
    if (latest.current === original) return router.back();
    confirmAction(
      t.editor.discardTitle,
      t.editor.discardText,
      t.editor.discard,
      () => router.back(),
      t.editor.keepEditing,
    );
  };

  // « Après » : une étape juste après (une branche de plus après « En parallèle »). Après une décision,
  // on ajoute un cas nommé : le panneau s'ouvre sur ses réglages.
  const addAfter = (step: Step) => {
    if (step.kind === 'decision') return setSheetOpen(true);
    const { process: next, stepId } =
      step.kind === 'parallel' ? addParallelBranch(draft, step.id) : addStepAfter(draft, step.id, '');
    setDraft(next);
    setSelected(stepId);
    setSheetOpen(true);
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: t.titles.edit,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.background },
          headerLeft: () => (
            <Pressable onPress={cancel} accessibilityRole="button" hitSlop={12}>
              <ThemedText style={{ color: theme.link }}>{t.common.cancel}</ThemedText>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable onPress={save} accessibilityRole="button" hitSlop={12}>
              <ThemedText type="link" style={{ color: theme.link }}>
                {t.common.save}
              </ThemedText>
            </Pressable>
          ),
        }}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + (selectedStep ? BAR_SPACE : Spacing.five) },
        ]}>
        <ThemedText type="subtitle" accessibilityRole="header">
          {draft.name}
        </ThemedText>
        <ThemedText
          accessibilityLiveRegion="polite"
          style={{ color: toFix > 0 ? (summary.errorCount > 0 ? theme.danger : theme.warning) : theme.success }}>
          {t.format.count(summary.stepCount, t.words.step)} · {t.format.count(summary.decisionCount, t.words.decision)}{' '}
          · {toFix > 0 ? t.editor.toFix(t.format.count(toFix, t.editor.point)) : t.editor.noIssue}
        </ThemedText>

        <View style={[styles.segmented, { backgroundColor: theme.field }]} accessibilityRole="tablist">
          {(['frise', 'schema'] as const).map((item) => {
            const active = view === item;
            return (
              <Pressable
                key={item}
                onPress={() => setView(item)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.segment, active && { backgroundColor: theme.surface }]}>
                <ThemedText type="smallBold" style={{ color: active ? theme.text : theme.textSecondary }}>
                  {item === 'frise' ? e.viewTimeline : e.viewDiagram}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        <ThemedText type="small" themeColor="textSecondary">
          {view === 'frise' ? e.tapStep : e.tapDiagram}
        </ThemedText>

        {view === 'schema' && (
          <ProcessDiagram
            layout={layout}
            overview={neutral}
            height={460}
            onPressStep={(stepId) => setSelected((current) => (current === stepId ? null : stepId))}
            selectedId={selected ?? undefined}
            accessibilityLabel={e.diagramLabel(draft.name)}
          />
        )}

        <View style={[styles.timeline, view === 'schema' && styles.hidden]}>
          {draft.steps.map((step, index) => (
            <TimelineStep
              key={step.id}
              step={step}
              index={index}
              last={index === draft.steps.length - 1}
              process={draft}
              selected={selected === step.id}
              onPress={() => setSelected((current) => (current === step.id ? null : step.id))}
            />
          ))}
        </View>

        <View
          style={[
            styles.card,
            styles.form,
            styles.delays,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <Label text={t.delays.slaField} />
          <Field
            value={draft.sla !== undefined ? t.format.num(draft.sla) : ''}
            placeholder={t.delays.slaPlaceholder}
            keyboardType="decimal-pad"
            onCommit={(text) => {
              const value = text.trim().replace(',', '.');
              setDraft((current) => setSla(current, value ? Number(value) : null));
            }}
            accessibilityLabel={t.delays.slaFieldLabel}
          />
          <ThemedText type="small" themeColor="textSecondary">
            {t.delays.slaHint}
          </ThemedText>
        </View>
      </ScrollView>

      {selectedStep && (
        <View
          accessibilityLabel={e.selected}
          style={[styles.bar, { backgroundColor: theme.text, bottom: insets.bottom + Spacing.three }]}>
          <ThemedText type="smallBold" numberOfLines={1} style={{ color: theme.background }}>
            {selectedStep.title || t.untitled}
          </ThemedText>
          <View style={styles.barRow}>
            <BarButton label={e.rename} icon={{ ios: 'pencil', android: 'edit' }} onPress={() => setSheetOpen(true)} />
            <BarButton label={e.who} icon={{ ios: 'person', android: 'person' }} onPress={() => setSheetOpen(true)} />
            {selectedStep.kind !== 'end' && (
              <BarButton
                label={e.after}
                hint={e.afterHint}
                icon={{ ios: 'plus', android: 'add' }}
                onPress={() => addAfter(selectedStep)}
              />
            )}
            <BarButton
              label={e.more}
              hint={e.moreHint}
              icon={{ ios: 'ellipsis', android: 'more_horiz' }}
              onPress={() => setSheetOpen(true)}
            />
          </View>
        </View>
      )}

      <Modal
        visible={sheetOpen && !!selectedStep}
        transparent
        animationType="slide"
        onRequestClose={() => setSheetOpen(false)}
        statusBarTranslucent>
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSheetOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={e.close}
          />
          {selectedStep && (
            <View
              accessibilityViewIsModal
              style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: Spacing.four + insets.bottom }]}>
              <View style={[styles.grabber, { backgroundColor: theme.border }]} />
              <ThemedText style={styles.sheetTitle} accessibilityRole="header">
                {e.stepNumber(selectedIndex + 1)}
              </ThemedText>
              <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
                <StepForm
                  key={selectedStep.id}
                  step={selectedStep}
                  process={draft}
                  actors={actors}
                  onOpen={setSelected}
                  onChange={setDraft}
                  onRemoved={() => {
                    setSheetOpen(false);
                    setSelected(null);
                  }}
                />
              </ScrollView>
              <PrimaryButton label={e.done} onPress={() => setSheetOpen(false)} />
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

/** Une étape de la frise : sa pastille (rond numéroté, losange pour une décision), sa carte, et la ligne vers la suivante. */
function TimelineStep({
  step,
  index,
  last,
  process,
  selected,
  onPress,
}: {
  step: Step;
  index: number;
  last: boolean;
  process: Process;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const t = useT();
  const e = t.editor;
  const exits = process.links.filter((link) => link.from === step.id);
  const titleOf = (id: string) => process.steps.find((other) => other.id === id)?.title || t.untitled;
  const note = step.kind === 'start' ? e.startNote : step.kind === 'end' ? e.endNote : null;
  const details = [step.actor, step.duration ? t.format.count(step.duration, t.words.workingDay) : null, note]
    .filter(Boolean)
    .join(' · ');
  const showExits = step.kind === 'decision' || step.kind === 'parallel' || exits.length > 1;

  return (
    <View style={styles.timelineRow}>
      <View style={styles.rail}>
        {step.kind === 'decision' ? (
          <View style={[styles.diamond, { backgroundColor: theme.warning }]} />
        ) : (
          <View style={[styles.dot, { backgroundColor: step.kind === 'parallel' ? theme.success : theme.primary }]}>
            <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
              {index + 1}
            </ThemedText>
          </View>
        )}
        {!last && <View style={[styles.line, { backgroundColor: theme.fieldBorder }]} />}
      </View>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`${index + 1}. ${step.title || t.untitled}`}
        accessibilityHint={e.expand}
        style={[
          styles.stepCard,
          { backgroundColor: theme.surface, borderColor: selected ? theme.primary : theme.border },
          selected && styles.stepCardSelected,
        ]}>
        <ThemedText style={styles.stepTitle}>{step.title || t.untitled}</ThemedText>
        {details !== '' && (
          <ThemedText type="small" themeColor="textSecondary">
            {details}
          </ThemedText>
        )}
        {showExits &&
          exits.map((link, position) => {
            const tone =
              step.kind === 'parallel'
                ? { bg: theme.successBackground, fg: theme.success }
                : position === 0
                  ? { bg: theme.successBackground, fg: theme.success }
                  : { bg: theme.warningBackground, fg: theme.warning };
            const label = step.kind === 'parallel' ? e.sameTime : link.label?.trim() || '…';
            return (
              <View key={link.id} style={[styles.exit, { backgroundColor: tone.bg }]}>
                <ThemedText type="small" style={{ color: tone.fg }}>
                  <ThemedText type="smallBold" style={{ color: tone.fg }}>
                    {label}
                  </ThemedText>
                  {` → ${titleOf(link.to)}`}
                </ThemedText>
              </View>
            );
          })}
      </Pressable>
    </View>
  );
}

/** Bouton de la barre d'actions en bas : une icône et un mot. */
function BarButton({
  label,
  hint,
  icon,
  onPress,
}: {
  label: string;
  hint?: string;
  icon: SymbolViewProps['name'];
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={({ pressed }) => [styles.barButton, { backgroundColor: pressed ? theme.textSecondary : BAR_BUTTON }]}>
      <SymbolView name={icon} size={20} tintColor={theme.background} />
      <ThemedText type="smallBold" numberOfLines={1} style={[styles.barLabel, { color: theme.background }]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** Tous les réglages d'une étape, dans le panneau « Plus d'infos ». Mêmes fonctions du domaine qu'avant. */
function StepForm({
  step,
  process,
  actors,
  onOpen,
  onChange,
  onRemoved,
}: {
  step: Step;
  process: Process;
  actors: string[];
  onOpen: (stepId: string) => void;
  onChange: (next: Process) => void;
  onRemoved: () => void;
}) {
  const theme = useTheme();
  const t = useT();
  const e = t.editor;
  const [caseName, setCaseName] = useState('');
  // Cible du nouveau cas : une étape existante, ou une nouvelle étape (undefined).
  const [caseTarget, setCaseTarget] = useState<string | undefined>();
  const exits = process.links.filter((link) => link.from === step.id);
  const titleOf = (id: string) => process.steps.find((other) => other.id === id)?.title || t.untitled;
  const unnamed = exits.filter((link) => !link.label?.trim()).length;
  const others = process.steps.filter((other) => other.id !== step.id);
  const isDecision = step.kind === 'decision';
  const isParallel = step.kind === 'parallel';
  const targets: { id: string | undefined; title: string }[] = isDecision
    ? [{ id: undefined, title: e.newStep }, ...others]
    : others.filter((other) => !exits.some((link) => link.to === other.id));
  const canAdd = isDecision ? caseName.trim() !== '' : caseTarget !== undefined;

  const addAfter = () => {
    // Après une étape « En parallèle », on ajoute une branche de plus plutôt qu'une étape entre deux.
    const { process: next, stepId } = isParallel
      ? addParallelBranch(process, step.id)
      : addStepAfter(process, step.id, '');
    onChange(next);
    onOpen(stepId);
  };
  const addCase = () => {
    onChange(addBranch(process, step.id, caseName, caseTarget));
    setCaseName('');
    setCaseTarget(undefined);
  };
  const remove = () => {
    const links = process.links.filter((link) => link.from === step.id || link.to === step.id).length;
    confirmAction(
      e.deleteTitle(step.title || t.untitled),
      links > 0 ? e.deleteLinks(t.format.count(links, t.words.link)) : e.noLinks,
      e.delete,
      () => {
        onChange(removeStep(process, step.id));
        onRemoved();
      },
      e.keep,
    );
  };

  return (
    <View style={styles.form}>
      <Label text={e.title} />
      <Field
        value={step.title}
        onCommit={(title) => onChange(updateStep(process, step.id, { title }))}
        accessibilityLabel={e.titleLabel}
      />

      <Label text={e.role} />
      <View style={styles.options} accessibilityRole="radiogroup">
        {KINDS.map((kind) => {
          const selected = step.kind === kind;
          return (
            <Pressable
              key={kind}
              onPress={() => onChange(updateStep(process, step.id, { kind }))}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={[
                styles.option,
                {
                  backgroundColor: selected ? theme.primary : theme.background,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}>
              <ThemedText type="smallBold" style={{ color: selected ? theme.onPrimary : theme.text }}>
                {t.kinds[kind]}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      <Label text={e.actor} />
      <Field
        value={step.actor ?? ''}
        placeholder={e.actorPlaceholder}
        onCommit={(actor) => onChange(updateStep(process, step.id, { actor }))}
        accessibilityLabel={e.actorLabel}
      />
      {actors.filter((actor) => actor !== step.actor).length > 0 && (
        <View style={styles.options}>
          {actors
            .filter((actor) => actor !== step.actor)
            .map((actor) => (
              <Pressable
                key={actor}
                onPress={() => onChange(updateStep(process, step.id, { actor }))}
                accessibilityRole="button"
                accessibilityLabel={e.chooseActor(actor)}
                style={[styles.option, { backgroundColor: theme.primaryBackground, borderColor: 'transparent' }]}>
                <ThemedText type="small">{actor}</ThemedText>
              </Pressable>
            ))}
        </View>
      )}

      <Label text={e.delay} />
      <Field
        value={step.duration !== undefined ? t.format.num(step.duration) : ''}
        placeholder={e.delayPlaceholder}
        keyboardType="decimal-pad"
        onCommit={(text) => {
          const value = text.trim().replace(',', '.');
          onChange(updateStep(process, step.id, { duration: value ? Number(value) : null }));
        }}
        accessibilityLabel={e.delayLabel}
      />

      {exits.length > 0 && <Label text={exits.length > 1 ? e.branches : e.nextStep} />}
      {exits.map((link) => (
        <View key={link.id} style={styles.branch}>
          <View style={styles.branchHead}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
              {e.to(titleOf(link.to))}
            </ThemedText>
            <Pressable
              onPress={() => onChange(removeLink(process, link.id))}
              accessibilityRole="button"
              accessibilityLabel={e.removeBranch(titleOf(link.to))}
              hitSlop={8}>
              <ThemedText type="small" style={{ color: theme.danger }}>
                {e.remove}
              </ThemedText>
            </Pressable>
          </View>
          {exits.length > 1 && !isParallel && (
            <Field
              value={link.label ?? ''}
              placeholder={e.branchPlaceholder}
              onCommit={(label) => onChange(renameLink(process, link.id, label))}
              accessibilityLabel={e.branchLabel(titleOf(link.to))}
            />
          )}
        </View>
      ))}
      {isParallel && exits.length > 1 && (
        <ThemedText type="small" themeColor="textSecondary">
          {e.parallelNote}
        </ThemedText>
      )}
      {/* Plusieurs sorties : soit c'est un choix (une décision), soit tout se fait en même temps. */}
      {exits.length > 1 && step.kind !== 'decision' && !isParallel && (
        <>
          <Pressable
            onPress={() => onChange(makeDecision(process, step.id))}
            accessibilityRole="button"
            style={[styles.action, { borderColor: theme.link }]}>
            <ThemedText type="smallBold" style={{ color: theme.link }}>
              {e.makeDecision(unnamed > 0 ? t.format.count(unnamed, e.branch) : null)}
            </ThemedText>
          </Pressable>
          <Pressable
            onPress={() => onChange(makeParallel(process, step.id))}
            accessibilityRole="button"
            accessibilityHint={e.makeParallelHint}
            style={[styles.action, { borderColor: theme.success }]}>
            <ThemedText type="smallBold" style={{ color: theme.success }}>
              {e.makeParallel}
            </ThemedText>
          </Pressable>
        </>
      )}

      {/* Une décision gagne un cas nommé ; une tâche se relie à une étape existante (un retour, par exemple). */}
      {step.kind !== 'end' && (
        <View style={[styles.newCase, { borderColor: theme.border }]}>
          <Label text={isDecision ? e.addCase : e.linkTo} />
          {isDecision && (
            <Field
              value={caseName}
              placeholder={e.casePlaceholder}
              onCommit={setCaseName}
              accessibilityLabel={e.caseLabel}
            />
          )}
          <ThemedText type="small" themeColor="textSecondary">
            {e.leadsTo}
          </ThemedText>
          <View style={styles.options} accessibilityRole="radiogroup">
            {targets.map((target) => {
              const selected = caseTarget === target.id;
              return (
                <Pressable
                  key={target.id ?? 'nouvelle'}
                  onPress={() => setCaseTarget(target.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={[
                    styles.option,
                    {
                      backgroundColor: selected ? theme.primary : theme.background,
                      borderColor: selected ? theme.primary : theme.border,
                    },
                  ]}>
                  <ThemedText type="small" style={{ color: selected ? theme.onPrimary : theme.text }}>
                    {target.title || t.untitled}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            onPress={addCase}
            disabled={!canAdd}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canAdd }}
            style={[styles.action, { borderColor: theme.link, opacity: canAdd ? 1 : 0.5 }]}>
            <ThemedText type="smallBold" style={{ color: theme.link }}>
              {isDecision ? e.addThisCase : e.link}
            </ThemedText>
          </Pressable>
        </View>
      )}

      <View style={styles.footer}>
        {/* Après une décision, on ajoute un cas (nommé) plutôt qu'une suite anonyme. */}
        {step.kind !== 'decision' && (
          <Pressable
            onPress={addAfter}
            accessibilityRole="button"
            accessibilityHint={e.addAfterHint}
            style={[styles.action, styles.flex, { borderColor: theme.link }]}>
            <ThemedText type="smallBold" style={{ color: theme.link }}>
              {isParallel ? e.addParallelBranch : e.addAfter}
            </ThemedText>
          </Pressable>
        )}
        <Pressable onPress={remove} accessibilityRole="button" style={[styles.action, { borderColor: theme.danger }]}>
          <ThemedText type="smallBold" style={{ color: theme.danger }}>
            {e.deleteStep}
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Champ de saisie : chaque frappe met le brouillon à jour. Le texte tapé est
 * gardé tel quel (une espace en fin de mot n'est pas effacée pendant la frappe).
 */
function Field({
  value,
  onCommit,
  placeholder,
  accessibilityLabel,
  keyboardType,
}: {
  value: string;
  onCommit: (text: string) => void;
  placeholder?: string;
  accessibilityLabel: string;
  keyboardType?: 'decimal-pad';
}) {
  const theme = useTheme();
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  // Valeur changée ailleurs (un acteur choisi dans la liste, une décision) : on la reprend.
  if (value !== synced) {
    setSynced(value);
    setText(value);
  }
  return (
    <TextInput
      value={text}
      onChangeText={(next) => {
        setText(next);
        onCommit(next);
      }}
      placeholder={placeholder}
      placeholderTextColor={theme.textSecondary}
      keyboardType={keyboardType}
      returnKeyType="done"
      accessibilityLabel={accessibilityLabel}
      style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.fieldBorder }]}
    />
  );
}

function Label({ text }: { text: string }) {
  return (
    <ThemedText type="smallBold" themeColor="textSecondary">
      {text}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    gap: Spacing.two,
    padding: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  card: {
    marginTop: Spacing.two,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  timeline: { marginTop: Spacing.two },
  hidden: { display: 'none' },
  segmented: { flexDirection: 'row', borderRadius: Radius.medium, padding: Spacing.half, marginTop: Spacing.two },
  segment: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.medium - 2 },
  timelineRow: { flexDirection: 'row', gap: Spacing.three },
  rail: { width: 34, alignItems: 'center' },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  diamond: { width: 26, height: 26, borderRadius: 6, marginVertical: 4, transform: [{ rotate: '45deg' }] },
  line: { flex: 1, width: 3, borderRadius: 2, marginVertical: 2 },
  stepCard: {
    flex: 1,
    gap: Spacing.one,
    marginBottom: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stepCardSelected: { borderWidth: 2.5 },
  stepTitle: { fontWeight: 700 },
  exit: {
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two + Spacing.half,
    paddingVertical: Spacing.one + Spacing.half,
  },
  bar: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.two + Spacing.half,
    padding: Spacing.three,
    borderRadius: Radius.sheet - Spacing.one,
  },
  barRow: { flexDirection: 'row', gap: Spacing.two },
  barButton: {
    flex: 1,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.half,
  },
  barLabel: { fontSize: 12, lineHeight: 16 },
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(5, 10, 18, 0.45)' },
  sheet: {
    width: '100%',
    maxWidth: MaxContentWidth,
    maxHeight: '88%',
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three - Spacing.half,
    gap: Spacing.two,
  },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center' },
  sheetTitle: { fontSize: 21, lineHeight: 28, fontWeight: 800 },
  flex: { flex: 1 },
  form: { gap: Spacing.two, padding: Spacing.three, paddingTop: Spacing.one },
  delays: { paddingTop: Spacing.three },
  input: {
    minHeight: 44,
    borderRadius: Radius.small,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  option: {
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
  },
  branch: { gap: Spacing.one },
  branchHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  newCase: {
    gap: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
    marginTop: Spacing.one,
  },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  action: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: Radius.small,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    marginTop: Spacing.one,
  },
});
