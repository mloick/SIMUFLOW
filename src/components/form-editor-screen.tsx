import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormEditorLayout } from '@/components/form-editor-layout';
import { Dropdown } from '@/components/form-field';
import { PrimaryButton } from '@/components/primary-button';
import { SymbolView, type SymbolViewProps } from '@/components/symbol';
import { StateMessage } from '@/components/state-message';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { editShownForm, getShownForm } from '@/data/form-store';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import {
  addComplement,
  addCondition,
  addQuestion,
  answersOf,
  changeType,
  cleanForm,
  complementTypes,
  conditionSources,
  dependants,
  EDITABLE_TYPES,
  listKind,
  moveBlock,
  removeCondition,
  removeQuestion,
  splitDocuments,
  toggleAtLeastOne,
  typeLabel,
  updateQuestion,
  type FormQuestion,
  type FormTemplate,
  type QuestionType,
} from '@/import/tableau';
import { confirmAction } from '@/utils/confirm';

/**
 * « Modifier le formulaire » : corriger à la main ce que la lecture du
 * template n'a pas pu deviner, une question à la fois (maquette A). En haut,
 * « Question 3 sur 12 » et « Toutes les questions » pour aller directement à
 * l'une d'elles. Pour chaque question : ce qu'on demande, comment on répond
 * (quatre grandes tuiles, puis « Autres façons »), obligatoire ou non, la liste
 * des choix ; sous « Plus d'options » : aide, conditions d'affichage,
 * compléments, ordre, ajout et suppression. En bas, « Précédente » et
 * « Question suivante ». Les modifications passent par les mêmes fonctions
 * qu'avant. « Enregistrer » remplace le formulaire affiché (et le formulaire gardé).
 */
export default function FormEditorScreen() {
  const theme = useTheme();
  const t = useT();
  const [shown] = useState(getShownForm);
  if (!shown) {
    return (
      <View style={[styles.screen, styles.empty, { backgroundColor: theme.background }]}>
        <StateMessage
          icon={{ ios: 'doc.text', android: 'description' }}
          tone="primary"
          action={{ label: 'Fermer', onPress: () => router.back() }}
          title={t.formEditor.empty}
          message={t.form.emptyText}
        />
      </View>
    );
  }
  return <Editor original={shown.form} />;
}

/** Les quatre façons de répondre proposées en grandes tuiles ; les autres types sont sous « Autres façons ». */
const MAIN_TYPES: { type: QuestionType; icon: SymbolViewProps['name'] }[] = [
  { type: 'text', icon: { ios: 'pencil.line', android: 'edit' } },
  { type: 'select', icon: { ios: 'list.bullet', android: 'list' } },
  { type: 'yesno', icon: { ios: 'checkmark.circle', android: 'check_circle' } },
  { type: 'attachment', icon: { ios: 'paperclip', android: 'attach_file' } },
];

function Editor({ original }: { original: FormTemplate }) {
  const theme = useTheme();
  const t = useT();
  const fe = t.formEditor;
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(original);
  // La question affichée (par son numéro), et la liste de toutes les questions pour y aller directement.
  const [currentN, setCurrentN] = useState<number | undefined>(original.questions[0]?.n);
  const [listOpen, setListOpen] = useState(false);
  // Les boutons de l'en-tête peuvent garder une ancienne version de la fonction : ils lisent le brouillon ici.
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);

  const found = draft.questions.findIndex((question) => question.n === currentN);
  const index = found >= 0 ? found : 0;
  const question = draft.questions[index];
  const total = draft.questions.length;

  const save = () => {
    if (latest.current !== original) editShownForm(cleanForm(latest.current));
    router.back();
  };
  const cancel = () => {
    if (latest.current === original) return router.back();
    confirmAction(fe.discardTitle, fe.discardText, fe.discard, () => router.back(), fe.keepEditing);
  };
  const add = (after: number, type?: QuestionType) => {
    const { form, n } = addQuestion(draft, after, type);
    setDraft(type === 'attachment' ? updateQuestion(form, n, { label: fe.attachment }) : form);
    setCurrentN(n);
  };
  const goTo = (position: number) => setCurrentN(draft.questions[position]?.n);

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: t.titles.editForm,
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
                {fe.save}
              </ThemedText>
            </Pressable>
          ),
        }}
      />
      <FormEditorLayout form={draft} currentN={question?.n} onSelect={setCurrentN}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.content, { paddingBottom: Spacing.four }]}>
          <ThemedText type="subtitle" accessibilityRole="header">
            {draft.name ?? t.form.unnamed}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {fe.intro(t.format.count(total, t.words.question))}
          </ThemedText>

          {question ? (
            <>
              <View style={styles.stepHead}>
                <ThemedText type="smallBold" themeColor="textSecondary" accessibilityLiveRegion="polite">
                  {fe.stepOf(index + 1, total)}
                </ThemedText>
                <Pressable onPress={() => setListOpen(true)} accessibilityRole="button" hitSlop={8}>
                  <ThemedText type="smallBold" style={{ color: theme.link }}>
                    {fe.allQuestions}
                  </ThemedText>
                </Pressable>
              </View>
              <View style={[styles.progress, { backgroundColor: theme.border }]}>
                <View
                  style={[
                    styles.progressFill,
                    { backgroundColor: theme.primary, width: `${((index + 1) / total) * 100}%` },
                  ]}
                />
              </View>
              <QuestionStep
                key={question.n}
                question={question}
                form={draft}
                onChange={setDraft}
                onMove={(delta) => {
                  const moved = moveBlock(draft, question.n, delta);
                  setDraft(moved.form);
                  setCurrentN(moved.n);
                }}
                onAddComplement={(type, option) => {
                  const added = addComplement(draft, question.n, type, option);
                  setDraft(added.form);
                  setCurrentN(added.n);
                }}
                onAddAfter={(type) => add(question.n, type)}
                onRemove={() => {
                  const next = removeQuestion(draft, question.n);
                  setDraft(next);
                  setCurrentN(next.questions[Math.min(index, next.questions.length - 1)]?.n);
                }}
              />
            </>
          ) : (
            <Action label={fe.addQuestion} onPress={() => add(0)} />
          )}
        </ScrollView>

        {question && (
          <View
            style={[
              styles.navBar,
              {
                backgroundColor: theme.background,
                borderTopColor: theme.border,
                paddingBottom: insets.bottom + Spacing.three,
              },
            ]}>
            <Pressable
              onPress={() => goTo(index - 1)}
              disabled={index === 0}
              accessibilityRole="button"
              accessibilityState={{ disabled: index === 0 }}
              style={[styles.navPrevious, { borderColor: theme.fieldBorder, opacity: index === 0 ? 0.4 : 1 }]}>
              <ThemedText type="smallBold">{fe.previous}</ThemedText>
            </Pressable>
            <View style={styles.flex}>
              {index < total - 1 ? (
                <PrimaryButton label={fe.next} onPress={() => goTo(index + 1)} />
              ) : (
                <PrimaryButton label={fe.addQuestion} onPress={() => add(draft.questions.at(-1)?.n ?? 0)} />
              )}
            </View>
          </View>
        )}
      </FormEditorLayout>

      <Modal
        visible={listOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setListOpen(false)}
        statusBarTranslucent>
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setListOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={fe.close}
          />
          <View
            accessibilityViewIsModal
            style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: Spacing.four + insets.bottom }]}>
            <View style={[styles.grabber, { backgroundColor: theme.border }]} />
            <ThemedText style={styles.sheetTitle} accessibilityRole="header">
              {fe.allQuestions}
            </ThemedText>
            <ScrollView>
              {draft.questions.map((item, position) => (
                <Pressable
                  key={item.n}
                  onPress={() => {
                    setCurrentN(item.n);
                    setListOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: item.n === question?.n }}
                  style={[
                    styles.row,
                    item.partOf !== undefined && styles.complement,
                    item.n === question?.n && { backgroundColor: theme.primaryBackground },
                  ]}>
                  <ThemedText type="smallBold" themeColor="textSecondary" style={styles.number}>
                    {position + 1}
                  </ThemedText>
                  <View style={styles.flex}>
                    <ThemedText numberOfLines={2}>
                      {item.label.split('\n')[0] || fe.untitled}
                      {item.mandatory && <ThemedText style={{ color: theme.danger }}> *</ThemedText>}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                      {[
                        item.partOf !== undefined ? fe.complementOf(item.partOf) : null,
                        fe.types[item.type] ?? typeLabel(item.type),
                        item.conditions.length > 0 ? fe.conditional : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </ThemedText>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
            <Action
              label={fe.addAtEnd}
              onPress={() => {
                setListOpen(false);
                add(draft.questions.at(-1)?.n ?? 0);
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

/**
 * Une question, en grand : ce qu'on demande, comment on répond (quatre tuiles, puis les autres façons),
 * obligatoire ou non, la liste des choix. Le reste (aide, conditions, compléments, ordre, suppression)
 * est replié sous « Plus d'options ».
 */
function QuestionStep({
  question,
  form,
  onChange,
  onMove,
  onAddAfter,
  onAddComplement,
  onRemove,
}: {
  question: FormQuestion;
  form: FormTemplate;
  onChange: (next: FormTemplate) => void;
  onMove: (delta: -1 | 1) => void;
  onAddAfter: (type?: QuestionType) => void;
  onAddComplement: (type: 'text' | 'attachment', option?: string) => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const t = useT();
  const fe = t.formEditor;
  const ALWAYS = fe.alwaysWith;
  const [source, setSource] = useState<number | null>(null);
  const [forOption, setForOption] = useState(ALWAYS);
  const isMain = MAIN_TYPES.some((item) => item.type === question.type);
  const [otherWays, setOtherWays] = useState(!isMain);
  const [more, setMore] = useState(false);
  const complements = complementTypes(question);
  const choices = answersOf(question);
  const blockEnd =
    form.questions.filter((item) => item.n === question.n || item.partOf === question.n).at(-1)?.n ?? question.n;
  const title = question.label.split('\n')[0] || fe.untitled;
  const kind = listKind(question.type);
  const sources = conditionSources(form, question.n);
  const chosenSource = sources.find((item) => item.n === source);
  const labelOf = (n: number) =>
    form.questions.find((item) => item.n === n)?.label.split('\n')[0] ?? t.field.question(n);
  const update = (patch: Partial<Omit<FormQuestion, 'n'>>) => onChange(updateQuestion(form, question.n, patch));
  const others = EDITABLE_TYPES.filter((item) => !MAIN_TYPES.some((main) => main.type === item.type));

  const remove = () => {
    const linked = dependants(form, question.n).filter((item) => item.partOf !== question.n).length;
    const own = form.questions.filter((item) => item.partOf === question.n).length;
    const parts = [
      linked > 0 ? fe.dependants(linked, t.format.count(linked, t.words.question)) : fe.removed,
      own > 0 ? fe.complementsRemoved(own) : null,
    ];
    confirmAction(fe.deleteTitle(title), parts.filter(Boolean).join(' '), fe.delete, onRemove, fe.keep);
  };

  return (
    <View style={styles.step}>
      {question.partOf !== undefined && (
        <ThemedText type="small" themeColor="textSecondary">
          {fe.complementOf(question.partOf)}
        </ThemedText>
      )}
      {question.conditions.length > 0 && (
        <View style={[styles.chip, { backgroundColor: theme.primaryBackground }]}>
          <ThemedText type="small" style={[styles.flex, { color: theme.link }]}>
            {question.conditions
              .map((condition) => fe.condition(labelOf(condition.question), condition.equals))
              .join(' · ')}
          </ThemedText>
        </View>
      )}

      <Label text={fe.askLabel} />
      <Field
        value={question.label}
        onCommit={(label) => update({ label })}
        accessibilityLabel={fe.labelA11y}
        multiline
        large
      />

      <ThemedText style={styles.howTitle} accessibilityRole="header">
        {fe.howTitle}
      </ThemedText>
      <View style={styles.tiles} accessibilityRole="radiogroup">
        {MAIN_TYPES.map((item) => {
          const selected = question.type === item.type;
          return (
            <Pressable
              key={item.type}
              onPress={() => onChange(changeType(form, question.n, item.type))}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={fe.ways[item.type]}
              style={[
                styles.tile,
                {
                  backgroundColor: selected ? theme.primaryBackground : theme.surface,
                  borderColor: selected ? theme.primary : theme.border,
                  borderWidth: selected ? 2.5 : 1.5,
                },
              ]}>
              <SymbolView name={item.icon} size={26} tintColor={theme.primary} />
              <ThemedText style={styles.tileLabel}>{fe.ways[item.type]}</ThemedText>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        onPress={() => setOtherWays(!otherWays)}
        accessibilityRole="button"
        accessibilityState={{ expanded: otherWays }}
        hitSlop={6}>
        <ThemedText type="smallBold" style={{ color: theme.link }}>
          {fe.otherWays}
        </ThemedText>
      </Pressable>
      {otherWays && (
        <View style={styles.options} accessibilityRole="radiogroup">
          {others.map((item) => {
            const selected = question.type === item.type;
            return (
              <Pressable
                key={item.type}
                onPress={() => onChange(changeType(form, question.n, item.type))}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={[
                  styles.option,
                  {
                    backgroundColor: selected ? theme.primary : theme.surface,
                    borderColor: selected ? theme.primary : theme.border,
                  },
                ]}>
                <ThemedText type="small" style={{ color: selected ? theme.onPrimary : theme.text }}>
                  {fe.types[item.type] ?? item.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      )}

      {question.type === 'info' ? (
        <ThemedText type="small" themeColor="textSecondary">
          {fe.infoHint}
        </ThemedText>
      ) : (
        <View style={[styles.box, { backgroundColor: theme.surface }]}>
          <ThemedText type="smallBold">{fe.requiredQuestion}</ThemedText>
          <View style={styles.yesNo} accessibilityRole="radiogroup" accessibilityLabel={fe.required}>
            {[true, false].map((value) => {
              const selected = question.mandatory === value;
              return (
                <Pressable
                  key={String(value)}
                  onPress={() => update({ mandatory: value })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={value ? fe.requiredYes : fe.requiredNo}
                  style={[
                    styles.yesNoButton,
                    selected
                      ? { backgroundColor: theme.primary, borderColor: theme.primary }
                      : { backgroundColor: theme.surface, borderColor: theme.fieldBorder },
                  ]}>
                  <ThemedText type="smallBold" style={{ color: selected ? theme.onPrimary : theme.text }}>
                    {value ? fe.yes : fe.no}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {question.type === 'checkbox' && (
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <ThemedText>{fe.multiple}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {question.single ? fe.oneBox : fe.manyBoxes}
            </ThemedText>
          </View>
          <Switch
            value={!question.single}
            onValueChange={(many) => update({ single: many ? undefined : true })}
            accessibilityLabel={fe.multiple}
            trackColor={{ true: theme.primary }}
          />
        </View>
      )}

      {kind && (
        <>
          <Label text={fe.lists[kind].title} />
          {kind === 'documents' && question.documents.filter((document) => document.trim()).length > 1 && (
            <Action label={fe.split} onPress={() => onChange(splitDocuments(form, question.n))} />
          )}
          <ThemedText type="small" themeColor="textSecondary">
            {fe.lists[kind].hint}
          </ThemedText>
          <Field
            value={question[kind].join('\n')}
            onCommit={(text) => update({ [kind]: text.split('\n') })}
            accessibilityLabel={fe.lists[kind].title}
            multiline
          />
        </>
      )}

      <Pressable
        onPress={() => setMore(!more)}
        accessibilityRole="button"
        accessibilityState={{ expanded: more }}
        style={[styles.moreRow, { borderTopColor: theme.border }]}>
        <View style={styles.flex}>
          <ThemedText type="smallBold">{fe.moreOptions}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {fe.moreHint}
          </ThemedText>
        </View>
        <SymbolView
          name={more ? { ios: 'chevron.up', android: 'expand_less' } : { ios: 'chevron.down', android: 'expand_more' }}
          size={18}
          tintColor={theme.textSecondary}
        />
      </Pressable>

      {more && (
        <View style={styles.form}>
          {kind === 'fields' && question.fields.filter((field) => field.trim()).length > 1 && (
            <>
              <Label text={fe.atLeastOne} />
              <ThemedText type="small" themeColor="textSecondary">
                {fe.atLeastOneHint}
              </ThemedText>
              {question.fields
                .filter((field) => field.trim())
                .map((field) => {
                  const checked = question.atLeastOne?.[0]?.includes(field) ?? false;
                  return (
                    <Pressable
                      key={field}
                      onPress={() => onChange(toggleAtLeastOne(form, question.n, field))}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                      accessibilityLabel={fe.atLeastOneLabel(field)}
                      style={styles.switchRow}>
                      <SymbolView
                        name={
                          checked
                            ? { ios: 'checkmark.square.fill', android: 'check_box' }
                            : { ios: 'square', android: 'check_box_outline_blank' }
                        }
                        size={22}
                        tintColor={checked ? theme.primary : theme.textSecondary}
                      />
                      <ThemedText style={styles.flex}>{field}</ThemedText>
                    </Pressable>
                  );
                })}
            </>
          )}

          <Label text={fe.help} />
          <Field
            value={question.help ?? ''}
            placeholder={fe.none}
            onCommit={(help) => update({ help })}
            accessibilityLabel={fe.help}
          />

          <Label text={fe.shows} />
          {question.conditions.length === 0 && (
            <ThemedText type="small" themeColor="textSecondary">
              {fe.always}
            </ThemedText>
          )}
          {question.conditions.map((condition, position) => (
            <View
              key={`${condition.question}-${condition.equals}`}
              style={[styles.chip, { backgroundColor: theme.primaryBackground }]}>
              <ThemedText type="small" style={[styles.flex, { color: theme.link }]}>
                {fe.condition(labelOf(condition.question), condition.equals)}
              </ThemedText>
              <Pressable
                onPress={() => onChange(removeCondition(form, question.n, position))}
                accessibilityRole="button"
                accessibilityLabel={fe.removeCondition(labelOf(condition.question), condition.equals)}
                hitSlop={8}>
                <ThemedText type="smallBold" style={{ color: theme.danger }}>
                  {t.common.remove}
                </ThemedText>
              </Pressable>
            </View>
          ))}
          {sources.length > 0 && (
            <View style={[styles.newCondition, { borderColor: theme.border }]}>
              <ThemedText type="small" themeColor="textSecondary">
                {fe.addCondition}
              </ThemedText>
              <Dropdown
                options={sources.map((item) => `${item.n}. ${item.label.split('\n')[0]}`)}
                value={chosenSource ? `${chosenSource.n}. ${chosenSource.label.split('\n')[0]}` : ''}
                onChange={(value) => setSource(Number(value.split('.')[0]))}
                label={fe.sourceLabel}
                borderColor={theme.fieldBorder}
              />
              {chosenSource && (
                <Dropdown
                  options={answersOf(chosenSource)}
                  value=""
                  onChange={(equals) => {
                    onChange(addCondition(form, question.n, { question: chosenSource.n, equals }));
                    setSource(null);
                  }}
                  label={fe.answerLabel}
                  borderColor={theme.fieldBorder}
                />
              )}
            </View>
          )}

          {complements.length > 0 && (
            <View style={[styles.newCondition, { borderColor: theme.border }]}>
              <Label text={fe.complete} />
              <ThemedText type="small" themeColor="textSecondary">
                {fe.completeHint}
              </ThemedText>
              {choices.length > 0 && (
                <Dropdown
                  options={[ALWAYS, ...choices.map((choice) => fe.ifChosen(choice))]}
                  value={forOption}
                  onChange={setForOption}
                  label={fe.whenLabel}
                  borderColor={theme.fieldBorder}
                />
              )}
              <View style={styles.footer}>
                {complements.map((item) => (
                  <Action
                    key={item.type}
                    label={
                      item.type === 'attachment'
                        ? fe.addAttachment
                        : question.type === 'attachment'
                          ? fe.addDescription
                          : fe.addPrecision
                    }
                    onPress={() => {
                      const option = choices.find((choice) => forOption === fe.ifChosen(choice));
                      onAddComplement(item.type, option);
                    }}
                  />
                ))}
              </View>
            </View>
          )}

          <View style={styles.footer}>
            {question.partOf === undefined && (
              <>
                <Action label={fe.up} onPress={() => onMove(-1)} disabled={question.n === 1} />
                <Action label={fe.down} onPress={() => onMove(1)} disabled={blockEnd === form.questions.length} />
                <Action label={fe.addAfter} onPress={() => onAddAfter()} />
                <Action label={fe.addAttachmentAfter} onPress={() => onAddAfter('attachment')} />
              </>
            )}
            <Action label={fe.deleteQuestion} onPress={remove} danger />
          </View>
        </View>
      )}
    </View>
  );
}

function Action({
  label,
  onPress,
  disabled,
  danger,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  const theme = useTheme();
  const color = danger ? theme.danger : theme.link;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.action, { borderColor: color, opacity: disabled ? 0.4 : 1 }]}>
      <ThemedText type="smallBold" style={{ color }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** Champ de saisie : chaque frappe met le brouillon à jour ; le texte tapé est gardé tel quel. */
function Field({
  value,
  onCommit,
  placeholder,
  accessibilityLabel,
  multiline,
  large,
}: {
  value: string;
  onCommit: (text: string) => void;
  placeholder?: string;
  accessibilityLabel: string;
  multiline?: boolean;
  /** La question elle-même : en plus gros. */
  large?: boolean;
}) {
  const theme = useTheme();
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    setSynced(value);
    setText(value);
  }
  return (
    <TextInput
      value={text}
      onChangeText={(next) => {
        setText(next);
        setSynced(next);
        onCommit(next);
      }}
      placeholder={placeholder}
      placeholderTextColor={theme.textSecondary}
      multiline={multiline}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.input,
        multiline && styles.multiline,
        large && styles.large,
        { color: theme.text, backgroundColor: theme.background, borderColor: theme.fieldBorder },
      ]}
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
  empty: { justifyContent: 'center', padding: Spacing.four },
  content: { gap: Spacing.two, padding: Spacing.four, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  card: { marginTop: Spacing.two, borderRadius: Radius.large, overflow: 'hidden' },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  number: { width: 24, textAlign: 'center' },
  complement: { paddingLeft: Spacing.four },
  flex: { flex: 1 },
  form: { gap: Spacing.two, padding: Spacing.three, paddingTop: Spacing.one },
  input: { minHeight: 50, borderRadius: Radius.medium, borderWidth: 1, paddingHorizontal: Spacing.three, fontSize: 16 },
  multiline: { minHeight: 88, paddingVertical: Spacing.two, textAlignVertical: 'top' },
  large: { fontSize: 19, fontWeight: 600, backgroundColor: 'transparent' },
  stepHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.two },
  progress: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4 },
  step: { gap: Spacing.two + Spacing.half, marginTop: Spacing.two },
  howTitle: { fontSize: 22, lineHeight: 28, fontWeight: 800, marginTop: Spacing.two },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 100,
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.large,
  },
  tileLabel: { fontSize: 16, lineHeight: 21, fontWeight: 700 },
  box: { gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.large },
  yesNo: { flexDirection: 'row', gap: Spacing.two },
  yesNoButton: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.medium,
    borderWidth: 1.5,
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 56,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: Spacing.two,
  },
  navBar: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  navPrevious: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: 1.5,
  },
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(5, 10, 18, 0.45)' },
  sheet: {
    width: '100%',
    maxWidth: MaxContentWidth,
    maxHeight: '85%',
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three - Spacing.half,
    gap: Spacing.two,
  },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center' },
  sheetTitle: { fontSize: 21, lineHeight: 28, fontWeight: 800 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  option: {
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  newCondition: { gap: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two },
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
