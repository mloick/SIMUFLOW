import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { FormLivePreview } from '@/components/form-live-preview';
import { editShownForm, type LinkedWorkflow, type ShownForm } from '@/data/form-store';
import { useT } from '@/i18n';
import {
  addCondition,
  addQuestion,
  answersOf,
  changeType,
  cleanForm,
  conditionSources,
  dependants,
  EDITABLE_TYPES,
  findLabelLink,
  listKind,
  pageLabel,
  moveBlock,
  removeCondition,
  removeQuestion,
  updateQuestion,
  type FormQuestion,
  type FormTemplate,
  type QuestionType,
} from '@/import/tableau';
import { confirmAction } from '@/utils/confirm';

/**
 * L'éditeur de formulaire, version web dans le cadre Océan (vue « formedit »
 * de la maquette) : à gauche toutes les questions ; au milieu la question
 * ouverte, en trois onglets (La question, Quand l'afficher, Workflow) ; à
 * droite l'aperçu en direct, à regarder ou à essayer. Les modifications
 * passent par les mêmes fonctions que l'écran du téléphone ; « Toutes les
 * options » ouvre cet écran (`?tous=1`) pour les compléments et le reste.
 * Importé seulement par `src/app/formulaire-modifier.web.tsx`.
 */

/** Les six genres de réponse en tuiles, comme dans la maquette ; les autres sont en pastilles dessous. */
export const MAIN_KINDS: QuestionType[] = ['text', 'multiline', 'select', 'checkbox', 'date', 'info'];
const TAB_WIDTH = 132;
const PREVIEW_TAB_WIDTH = 160;
type EditorTab = 'question' | 'condition' | 'workflow';
const TABS: EditorTab[] = ['question', 'condition', 'workflow'];

/** Première ligne d'un intitulé. */
const firstLine = (label: string) => label.split('\n')[0] ?? '';

/**
 * Le lien entre le formulaire et son workflow : la question dont les choix
 * désignent les chemins (situations, ou pages d'un schéma), et pour chacun de
 * ses choix le chemin qu'il prend. `null` sans workflow ou sans telle question.
 */
export function workflowChooser(
  form: FormTemplate,
  workflow: LinkedWorkflow | null,
): { n: number; rows: { option: string; path: string | null; owner: string | null }[] } | null {
  if (!workflow) return null;
  // Comme au remplissage : les situations, ou les pages d'un schéma qui en a plusieurs.
  const labels =
    workflow.kind === 'situations'
      ? workflow.situations.map((situation) => situation.label)
      : (workflow.pages ?? []).map((page) => pageLabel(page.name));
  if (labels.length < 2 && workflow.kind === 'process') return null;
  const link = findLabelLink(form, labels);
  if (!link) return null;
  return {
    n: link.question.n,
    rows: link.question.options.map((option, index) => ({
      option,
      path: link.matches[index] >= 0 ? (labels[link.matches[index]] ?? null) : null,
      owner:
        workflow.kind === 'situations' && link.matches[index] >= 0
          ? (workflow.situations[link.matches[index]]?.owner ?? null)
          : null,
    })),
  };
}

/** Le nom du workflow lié : le process suivi, sinon le fichier d'où il vient. */
function workflowName(workflow: LinkedWorkflow): string {
  return workflow.kind === 'process' ? workflow.process.name : workflow.source.replace(/\.[a-z0-9]+$/i, '');
}

export function OceanFormEditor({ shown }: { shown: ShownForm }) {
  const t = useT();
  const w = t.webFormTabs;
  const fe = t.formEditor;
  const original = shown.form;
  const [draft, setDraft] = useState(original);
  const [currentN, setCurrentN] = useState<number | undefined>(original.questions[0]?.n);
  const [tab, setTab] = useState<EditorTab>('question');
  const [preview, setPreview] = useState<'see' | 'try'>('see');
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);

  const found = draft.questions.findIndex((item) => item.n === currentN);
  const index = found >= 0 ? found : 0;
  const question = draft.questions[index];
  const total = draft.questions.length;
  const chooser = workflowChooser(draft, shown.workflow);

  const save = () => {
    if (latest.current !== original) editShownForm(cleanForm(latest.current));
    router.back();
  };
  const cancel = () => {
    if (latest.current === original) return router.back();
    confirmAction(fe.discardTitle, fe.discardText, fe.discard, () => router.back(), fe.keepEditing);
  };
  const allOptions = () => {
    if (latest.current !== original) editShownForm(cleanForm(latest.current));
    router.replace({ pathname: '/formulaire-modifier', params: { tous: '1' } });
  };
  const fullPath = () => {
    if (latest.current !== original) editShownForm(cleanForm(latest.current));
    router.push('/parcours');
  };
  const add = (after: number) => {
    const next = addQuestion(draft, after);
    setDraft(next.form);
    setCurrentN(next.n);
    setTab('question');
  };
  const goTo = (position: number) => setCurrentN(draft.questions[position]?.n);
  const labelOf = (n: number) => firstLine(draft.questions.find((item) => item.n === n)?.label ?? '') || fe.untitled;

  return (
    <div className="view form-edit-grid">
      <div className="card glass" style={{ gap: 4, maxHeight: 'calc(100vh - 150px)', overflowY: 'auto' }}>
        <p className="k" style={{ padding: '4px 8px 8px' }}>
          {w.all(total)}
        </p>
        {draft.questions.map((item, position) => (
          <button
            key={item.n}
            type="button"
            className={item.n === question?.n ? 'qi on' : 'qi'}
            aria-current={item.n === question?.n}
            style={item.partOf !== undefined ? { marginLeft: 14 } : undefined}
            onClick={() => setCurrentN(item.n)}>
            <span style={{ font: '800 12px var(--f)', color: 'var(--link)', width: 22, flex: 'none' }}>
              {position + 1}
            </span>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {firstLine(item.label) || fe.untitled}
            </span>
            {item.conditions.length > 0 && <span className="qtag si">{w.si}</span>}
            {chooser?.n === item.n && <span className="qtag wf">{w.workflow}</span>}
          </button>
        ))}
        <button
          type="button"
          className="btn gh sm"
          style={{ marginTop: 8 }}
          onClick={() => add(draft.questions.at(-1)?.n ?? 0)}>
          {w.add}
        </button>
      </div>

      <div className="card glass refl" style={{ padding: 24, gap: 16 }}>
        <div className="row-between">
          <button type="button" className="btn gh sm" onClick={cancel}>
            {t.common.cancel}
          </button>
          <span className="k" aria-live="polite">
            {question ? w.stepOf(index + 1, total) : (draft.name ?? t.form.unnamed)}
          </span>
          <button type="button" className="btn sm" onClick={save}>
            {fe.save}
          </button>
        </div>
        <div style={{ height: 6, borderRadius: 3, background: 'rgba(0,119,187,.12)', overflow: 'hidden' }}>
          <div
            style={{
              width: `${total ? ((index + 1) / total) * 100 : 0}%`,
              height: '100%',
              background: 'linear-gradient(90deg,#14a88c,#0077bb)',
              transition: 'width .5s cubic-bezier(.2,.8,.2,1)',
            }}
          />
        </div>
        {question ? (
          <>
            <div className="tabs" role="tablist">
              <div className="tind" style={{ transform: `translateX(${TABS.indexOf(tab) * TAB_WIDTH}px)` }} />
              {TABS.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  className={tab === id ? 'tb on' : 'tb'}
                  onClick={() => setTab(id)}>
                  {id === 'question' ? w.tabQuestion : id === 'condition' ? w.tabCondition : w.tabWorkflow}
                </button>
              ))}
            </div>
            {tab === 'question' && (
              <QuestionTab
                key={question.n}
                question={question}
                form={draft}
                onChange={setDraft}
                onMove={(delta) => {
                  const moved = moveBlock(draft, question.n, delta);
                  setDraft(moved.form);
                  setCurrentN(moved.n);
                }}
                onRemove={() => {
                  const next = removeQuestion(draft, question.n);
                  setDraft(next);
                  setCurrentN(next.questions[Math.min(index, next.questions.length - 1)]?.n);
                }}
                onAllOptions={allOptions}
              />
            )}
            {tab === 'condition' && (
              <ConditionTab key={question.n} question={question} form={draft} onChange={setDraft} labelOf={labelOf} />
            )}
            {tab === 'workflow' && (
              <WorkflowTab
                question={question}
                workflow={shown.workflow}
                chooser={chooser}
                labelOf={labelOf}
                onOpen={(n) => setCurrentN(n)}
                onFullPath={fullPath}
              />
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="btn gh"
                style={{ flex: 1 }}
                disabled={index === 0}
                onClick={() => goTo(index - 1)}>
                {fe.previous}
              </button>
              {index < total - 1 ? (
                <button type="button" className="btn" style={{ flex: 2 }} onClick={() => goTo(index + 1)}>
                  {fe.next}
                </button>
              ) : (
                <button type="button" className="btn" style={{ flex: 2 }} onClick={() => add(question.n)}>
                  {w.add}
                </button>
              )}
            </div>
          </>
        ) : (
          <button type="button" className="btn" onClick={() => add(0)}>
            {w.add}
          </button>
        )}
      </div>

      <div className="card glass" style={{ gap: 12, position: 'sticky', top: 0 }}>
        <div className="row-between">
          <p className="k">{t.webFormEditor.preview}</p>
          <span className="live">
            <i />
            {w.live}
          </span>
        </div>
        <div className="tabs" role="tablist" style={{ alignSelf: 'stretch', width: 'auto' }}>
          <div
            className="tind"
            style={{
              width: PREVIEW_TAB_WIDTH,
              transform: `translateX(${preview === 'see' ? 0 : PREVIEW_TAB_WIDTH}px)`,
            }}
          />
          {(['see', 'try'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={preview === id}
              className={preview === id ? 'tb on' : 'tb'}
              style={{ width: PREVIEW_TAB_WIDTH }}
              onClick={() => setPreview(id)}>
              {id === 'see' ? w.seeQuestion : w.tryIt}
            </button>
          ))}
        </div>
        {preview === 'see' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="pvq">
              <span className="p" style={{ fontSize: 13 }}>
                {index > 0 ? `${index}. ${labelOf(draft.questions[index - 1].n)}` : w.start}
              </span>
            </div>
            {question && <PreviewCard question={question} labelOf={labelOf} />}
            <div className="pvq">
              <span className="p" style={{ fontSize: 13 }}>
                {index < total - 1 ? `${index + 2}. ${labelOf(draft.questions[index + 1].n)}` : w.end}
              </span>
            </div>
            <p className="p" style={{ fontSize: 13 }}>
              {w.liveHint}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p className="p" style={{ fontSize: 13 }}>
              {w.tryHint}
            </p>
            <div className="white-card" style={{ height: 'calc(100vh - 330px)', minHeight: 360, display: 'flex' }}>
              <FormLivePreview form={draft} currentN={question?.n} bare />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Onglet « La question » : le texte, le genre de réponse, les choix, obligatoire ou non, l'aide, l'ordre. */
function QuestionTab({
  question,
  form,
  onChange,
  onMove,
  onRemove,
  onAllOptions,
}: {
  question: FormQuestion;
  form: FormTemplate;
  onChange: (next: FormTemplate) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  onAllOptions: () => void;
}) {
  const t = useT();
  const w = t.webFormTabs;
  const fe = t.formEditor;
  const update = (patch: Partial<Omit<FormQuestion, 'n'>>) => onChange(updateQuestion(form, question.n, patch));
  const kind = listKind(question.type);
  const others = EDITABLE_TYPES.filter((item) => !MAIN_KINDS.includes(item.type));
  const blockEnd =
    form.questions.filter((item) => item.n === question.n || item.partOf === question.n).at(-1)?.n ?? question.n;
  const title = firstLine(question.label) || fe.untitled;
  const remove = () => {
    const linked = dependants(form, question.n).filter((item) => item.partOf !== question.n).length;
    confirmAction(
      fe.deleteTitle(title),
      linked > 0 ? fe.dependants(linked, t.format.count(linked, t.words.question)) : fe.removed,
      fe.delete,
      onRemove,
      fe.keep,
    );
  };

  return (
    <div className="stag" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="fld">
        <label htmlFor="qlab">{w.labelHint}</label>
        <input
          id="qlab"
          value={question.label}
          onChange={(event) => update({ label: event.target.value })}
          style={{ minHeight: 56, fontSize: 18, fontWeight: 700 }}
        />
      </div>
      <p className="k">{w.kind}</p>
      <div role="radiogroup" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
        {MAIN_KINDS.map((type) => (
          <button
            key={type}
            type="button"
            role="radio"
            aria-checked={question.type === type}
            className={question.type === type ? 'tile on' : 'tile'}
            style={{ minHeight: 60 }}
            onClick={() => onChange(changeType(form, question.n, type))}>
            {type === 'select' ? w.singleChoice : (fe.types[type] ?? type)}
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label={w.otherKinds} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {others.map((item) => (
          <button
            key={item.type}
            type="button"
            role="radio"
            aria-checked={question.type === item.type}
            className={question.type === item.type ? 'chip-btn on' : 'chip-btn'}
            onClick={() => onChange(changeType(form, question.n, item.type))}>
            {fe.types[item.type] ?? item.label}
          </button>
        ))}
      </div>

      {kind === 'options' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p className="k">{w.choices}</p>
          {question.options.map((option, position) => (
            <div className="opt" key={position}>
              <span className={question.type === 'checkbox' && !question.single ? 'mk sq' : 'mk'} />
              <input
                value={option}
                aria-label={`${w.choices} ${position + 1}`}
                onChange={(event) =>
                  update({ options: question.options.map((item, i) => (i === position ? event.target.value : item)) })
                }
                style={{ flex: 1, border: 0, background: 'none', font: 'inherit', color: 'inherit', outline: 'none' }}
              />
              <button
                type="button"
                className="x"
                aria-label={w.removeChoice(option)}
                onClick={() => update({ options: question.options.filter((_, i) => i !== position) })}>
                {t.common.remove}
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn gh sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => update({ options: [...question.options, w.newChoice(question.options.length + 1)] })}>
            {w.addChoice}
          </button>
        </div>
      )}
      {kind && kind !== 'options' && (
        <div className="fld">
          <label htmlFor="qlist">{fe.lists[kind].title}</label>
          <textarea
            id="qlist"
            value={question[kind].join('\n')}
            onChange={(event) => update({ [kind]: event.target.value.split('\n') })}
            rows={4}
          />
        </div>
      )}

      {question.type !== 'info' && (
        <div className="row-between">
          <div>
            <p className="h3">{w.required}</p>
            <p className="p" style={{ fontSize: 13 }}>
              {w.requiredHint}
            </p>
          </div>
          <button
            type="button"
            className={question.mandatory ? 'sw on' : 'sw'}
            role="switch"
            aria-checked={question.mandatory}
            aria-label={w.required}
            onClick={() => update({ mandatory: !question.mandatory })}
          />
        </div>
      )}
      <div className="fld">
        <label htmlFor="qhelp">{w.help}</label>
        <input
          id="qhelp"
          value={question.help ?? ''}
          placeholder={fe.none}
          onChange={(event) => update({ help: event.target.value })}
        />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {question.partOf === undefined && (
          <>
            <button type="button" className="btn gh sm" disabled={question.n === 1} onClick={() => onMove(-1)}>
              {w.up}
            </button>
            <button
              type="button"
              className="btn gh sm"
              disabled={blockEnd === form.questions.length}
              onClick={() => onMove(1)}>
              {w.down}
            </button>
          </>
        )}
        <button type="button" className="btn gh sm" onClick={onAllOptions}>
          {w.allOptions}
        </button>
        <button type="button" className="btn gh sm danger-text" style={{ marginLeft: 'auto' }} onClick={remove}>
          {w.remove}
        </button>
      </div>
    </div>
  );
}

/** Onglet « Quand l'afficher » : toujours, ou seulement si la réponse à une question précédente vaut un choix. */
function ConditionTab({
  question,
  form,
  onChange,
  labelOf,
}: {
  question: FormQuestion;
  form: FormTemplate;
  onChange: (next: FormTemplate) => void;
  labelOf: (n: number) => string;
}) {
  const t = useT();
  const w = t.webFormTabs;
  const sources = conditionSources(form, question.n);
  const [only, setOnly] = useState(question.conditions.length > 0);
  const [source, setSource] = useState<number | null>(question.conditions[0]?.question ?? sources[0]?.n ?? null);
  const chosen = sources.find((item) => item.n === source);
  const rule = question.conditions[0];
  const label = firstLine(question.label);

  const always = () => {
    let next = form;
    for (let i = question.conditions.length - 1; i >= 0; i--) next = removeCondition(next, question.n, i);
    onChange(next);
    setOnly(false);
  };
  const pick = (equals: string) => {
    if (!chosen) return;
    let next = form;
    for (let i = question.conditions.length - 1; i >= 0; i--) next = removeCondition(next, question.n, i);
    onChange(addCondition(next, question.n, { question: chosen.n, equals }));
  };

  return (
    <div className="stag" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p className="h3">{w.whenTitle}</p>
      <div role="radiogroup" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        <button type="button" role="radio" aria-checked={!only} className={only ? 'tile' : 'tile on'} onClick={always}>
          {w.always}
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={only}
          className={only ? 'tile on' : 'tile'}
          onClick={() => setOnly(true)}>
          {w.onlyIf}
        </button>
      </div>
      {only && sources.length === 0 && <p className="p">{w.noSource}</p>}
      {only && sources.length > 0 && (
        <>
          <div className="card" style={{ background: 'rgba(255,255,255,.85)', gap: 12 }}>
            <div className="sent">
              <span>{w.show}</span>
              <b>« {label} »</b>
              <span>{w.onlyIfAnswer}</span>
              <select
                className="pick"
                aria-label={w.pickSource}
                value={source ?? ''}
                onChange={(event) => setSource(Number(event.target.value))}>
                {sources.map((item) => (
                  <option key={item.n} value={item.n}>
                    {firstLine(item.label)}
                  </option>
                ))}
              </select>
              <span>{w.is}</span>
            </div>
            {chosen && (
              <div role="radiogroup" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {answersOf(chosen).map((value) => {
                  const on = rule?.question === chosen.n && rule.equals === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className={on ? 'chip-btn on' : 'chip-btn'}
                      onClick={() => pick(value)}>
                      {value}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          {rule && (
            <div
              className="card"
              style={{
                background: 'linear-gradient(135deg,rgba(20,168,140,.12),rgba(0,119,187,.08))',
                border: '1px solid rgba(20,168,140,.3)',
                gap: 10,
              }}>
              <p className="k">{w.plain}</p>
              <p className="p" style={{ color: 'var(--ink)' }}>
                {w.plainText(rule.equals, labelOf(rule.question), label)}
              </p>
              <div className="mini">
                <span className="mq">{labelOf(rule.question)}</span>
                <FlowArrow width={120} />
                <span className="chip o">{rule.equals}</span>
                <FlowArrow width={40} />
                <span className="mq on">{label}</span>
              </div>
            </div>
          )}
          <p className="p" style={{ fontSize: 13 }}>
            {w.oneRule}
          </p>
        </>
      )}
    </div>
  );
}

function FlowArrow({ width }: { width: number }) {
  return (
    <svg width={width} height={20} viewBox={`0 0 ${width} 20`} aria-hidden="true">
      <path
        d={`M2 10H${width - 10}`}
        stroke="#14a88c"
        strokeWidth={2.5}
        strokeDasharray="6 6"
        style={{ animation: 'flowd 1s linear infinite' }}
      />
      <path d={`M${width - 12} 4l8 6-8 6`} fill="none" stroke="#14a88c" strokeWidth={2.5} strokeLinecap="round" />
    </svg>
  );
}

/** Onglet « Workflow » : ce que la réponse change dans le workflow lié. */
function WorkflowTab({
  question,
  workflow,
  chooser,
  labelOf,
  onOpen,
  onFullPath,
}: {
  question: FormQuestion;
  workflow: LinkedWorkflow | null;
  chooser: ReturnType<typeof workflowChooser>;
  labelOf: (n: number) => string;
  onOpen: (n: number) => void;
  onFullPath: () => void;
}) {
  const t = useT();
  const w = t.webFormTabs;
  if (!workflow) {
    return (
      <div className="stag" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="p">{w.workflowNone}</p>
      </div>
    );
  }
  return (
    <div className="stag" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p className="h3">{w.workflowTitle(workflowName(workflow))}</p>
      {chooser?.n === question.n ? (
        <div className="card" style={{ background: 'rgba(255,255,255,.85)', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="chip o">{w.linked}</span>
            <span className="h3">{w.chooses}</span>
          </div>
          {chooser.rows.map((row) => (
            <div className="wfr" key={row.option}>
              <span className="chip n">{row.option}</span>
              <svg width="34" height="14" viewBox="0 0 34 14" aria-hidden="true">
                <path d="M2 7H28M24 2l6 5-6 5" fill="none" stroke="#0077bb" strokeWidth={2.2} strokeLinecap="round" />
              </svg>
              <span className="p" style={{ color: 'var(--ink)' }}>
                {row.path ?? w.noMatch}
              </span>
              {row.owner && <span className="chip n">{row.owner}</span>}
            </div>
          ))}
        </div>
      ) : (
        <>
          <p className="p">{w.attached}</p>
          {chooser && (
            <div className="row-between card" style={{ background: 'rgba(255,255,255,.85)' }}>
              <span className="p" style={{ color: 'var(--ink)' }}>
                {w.chooser(labelOf(chooser.n))}
              </span>
              <button type="button" className="btn gh sm" onClick={() => onOpen(chooser.n)}>
                {w.openChooser}
              </button>
            </div>
          )}
        </>
      )}
      <button
        type="button"
        className="card glass tilt"
        onClick={onFullPath}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          cursor: 'pointer',
          fontFamily: 'var(--f)',
          color: 'var(--ink)',
        }}>
        <span className="playb" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24">
            <path d="M7 4l13 8-13 8z" fill="#fff" />
          </svg>
        </span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left' }}>
          <span className="h3">{t.webParcours.see}</span>
          <span className="p" style={{ fontSize: 13 }}>
            {t.webParcours.seeHint}
          </span>
        </span>
      </button>
    </div>
  );
}

/** La question ouverte, comme le demandeur la verra (onglet « Voir la question » de l'aperçu). */
function PreviewCard({ question, labelOf }: { question: FormQuestion; labelOf: (n: number) => string }) {
  const t = useT();
  const w = t.webFormTabs;
  const rule = question.conditions[0];
  const choices = answersOf(question);
  return (
    <div className="pvq cur">
      <p className="h3">
        {firstLine(question.label) || t.formEditor.untitled}
        {question.mandatory && ' *'}
      </p>
      {rule && (
        <span className="chip w" style={{ alignSelf: 'flex-start', whiteSpace: 'normal', maxWidth: '100%' }}>
          {w.visibleIf(labelOf(rule.question), rule.equals)}
        </span>
      )}
      {question.help && (
        <p className="p" style={{ fontSize: 13 }}>
          {question.help}
        </p>
      )}
      {question.type === 'info' ? (
        <div className="card" style={{ background: '#e2f0fa', padding: 12 }}>
          <p className="p" style={{ color: 'var(--ink)' }}>
            {w.infoText}
          </p>
        </div>
      ) : choices.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {choices.map((choice) => (
            <span key={choice} className="ans" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className={question.type === 'checkbox' && !question.single ? 'mk sq' : 'mk'} />
              {choice}
            </span>
          ))}
        </div>
      ) : question.type === 'date' ? (
        <div
          className="inp"
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '0 12px',
            color: 'var(--ink2)',
            font: '600 14px var(--f)',
          }}>
          {w.dateMask}
        </div>
      ) : (
        <div className="inp" style={question.type === 'multiline' ? { height: 96 } : undefined} />
      )}
    </div>
  );
}
