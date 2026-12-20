import { router } from 'expo-router';
import { useState } from 'react';

import { pickWorkflowFor } from '@/components/pick-workflow';
import {
  linkWorkflow,
  removeSavedForm,
  showSavedForm,
  useSavedForms,
  type LinkedWorkflow,
  type SavedForm,
} from '@/data/form-store';
import { getLocale, useT } from '@/i18n';
import { ImportError } from '@/import';
import { visibleQuestions, type FormQuestion } from '@/import/tableau';

import { confirmAction } from '@/utils/confirm';
/**
 * Rubrique « Formulaires » de la version web (refonte web, étape 5), reprise
 * de la maquette : la bibliothèque des formulaires gardés à gauche, le
 * formulaire choisi à droite (en-tête Modifier / Partager / Plus, aperçu
 * comme le demandeur le voit, son workflow). Importé seulement par
 * `src/app/formulaires.web.tsx`.
 */

/** Questions montrées dans l'aperçu ; le reste est compté. */
const PREVIEW_QUESTIONS = 4;
/** Étapes du workflow montrées dans la frise. */
const WORKFLOW_ROWS = 4;
/** Ce qui ne se remplit pas : titres, séparateurs, textes à lire. */
const NOT_FIELDS = new Set<FormQuestion['type']>(['label', 'richlabel', 'container', 'break', 'info']);

/** « Excel » pour un .xlsx, « CSV » pour un .csv ; sinon le nom du fichier. */
export function sourceLabel(source: string): string {
  const extension = source.split('.').pop()?.toLowerCase();
  if (extension === 'xlsx' || extension === 'xls') return 'Excel';
  if (extension === 'csv') return 'CSV';
  return source;
}

/** « 15/12 » en français, « 12/15 » en anglais. */
function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(getLocale(), { day: 'numeric', month: 'numeric' });
}

/** Les lignes de la frise du workflow : un titre et un détail (acteur, délai). */
export function workflowRows(
  workflow: LinkedWorkflow,
  days: (n: number) => string,
): { title: string; detail: string }[] {
  if (workflow.kind === 'situations') {
    return workflow.situations.map((situation) => ({
      title: situation.label,
      detail: [situation.owner, situation.slaDays ? days(situation.slaDays) : null].filter(Boolean).join(' · '),
    }));
  }
  return workflow.process.steps
    .filter((step) => step.kind !== 'start' && step.kind !== 'end')
    .map((step) => ({ title: step.title, detail: step.actor ?? '' }));
}

/** Nombre d'éléments du workflow : situations, ou étapes du process. */
function workflowSize(workflow: LinkedWorkflow): number {
  return workflow.kind === 'situations'
    ? workflow.situations.length
    : workflow.process.steps.filter((step) => step.kind !== 'start' && step.kind !== 'end').length;
}

export function OceanForms() {
  const t = useT();
  const w = t.webForms;
  const forms = useSavedForms();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = forms.find((saved) => saved.id === selectedId) ?? forms[0];
  const [selecting, setSelecting] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const picked = chosen.filter((id) => forms.some((saved) => saved.id === id));
  const toggle = (id: string) =>
    setChosen(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]);
  const stopSelecting = () => {
    setSelecting(false);
    setChosen([]);
  };
  const deletePicked = () =>
    confirmAction(
      w.deleteManyTitle(picked.length),
      w.deleteText,
      w.deleteSelected,
      () => {
        for (const id of picked) removeSavedForm(id);
        stopSelecting();
      },
      w.cancel,
    );

  return (
    <div className="view forms-grid">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <p className="k">{w.kicker}</p>
            <h1 className="h1" style={{ marginTop: 6 }}>
              {w.title}
            </h1>
          </div>
          {forms.length > 0 && (
            <button
              type="button"
              className="btn gh sm"
              aria-pressed={selecting}
              onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
              {selecting ? w.cancel : w.select}
            </button>
          )}
        </div>
        {forms.length === 0 && <p className="p">{w.empty}</p>}
        {forms.map((saved) => (
          <div key={saved.id} style={{ position: 'relative' }}>
            {selecting && (
              <button
                type="button"
                role="checkbox"
                aria-checked={picked.includes(saved.id)}
                aria-label={w.selectOne(saved.form.name ?? saved.source, picked.includes(saved.id))}
                className={picked.includes(saved.id) ? 'pick on' : 'pick'}
                onClick={() => toggle(saved.id)}
              />
            )}
            <button
              type="button"
              aria-pressed={saved === selected}
              className={saved === selected ? 'card tilt fsel' : 'card glass tilt'}
              style={{ border: '1px solid rgba(255,255,255,.8)', textAlign: 'left', width: '100%' }}
              onClick={() => (selecting ? toggle(saved.id) : setSelectedId(saved.id))}>
              <span className="h3">{saved.form.name ?? saved.source}</span>
              <span className="p" style={{ fontSize: 13 }}>
                {w.saved(sourceLabel(saved.source), shortDate(saved.savedAt))}
              </span>
              <span className={saved.workflow ? 'chip o' : 'chip n'} style={{ alignSelf: 'flex-start' }}>
                {saved.workflow ? w.linked : w.noWorkflow}
              </span>
            </button>
          </div>
        ))}
        {selecting && (
          <div className="sel-bar" role="toolbar" aria-label={w.selected(picked.length)}>
            <span>{w.selected(picked.length)}</span>
            <button
              type="button"
              className="btn gh sm"
              disabled={picked.length === forms.length}
              onClick={() => setChosen(forms.map((saved) => saved.id))}>
              {w.selectAll}
            </button>
            <button type="button" className="btn sm danger" disabled={picked.length === 0} onClick={deletePicked}>
              {w.deleteSelected}
            </button>
          </div>
        )}
        <button type="button" className="btn gh" onClick={() => router.push('/import')}>
          {w.import}
        </button>
      </div>
      {selected && <FormDetail key={selected.id} saved={selected} />}
    </div>
  );
}

function FormDetail({ saved }: { saved: SavedForm }) {
  const t = useT();
  const w = t.webForms;
  const [plus, setPlus] = useState(false);
  const [workflowMenu, setWorkflowMenu] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const { form, workflow } = saved;
  const fields = visibleQuestions(form.questions, {}).filter((question) => !NOT_FIELDS.has(question.type));
  const rows = workflow ? workflowRows(workflow, w.days) : [];
  const size = workflow ? workflowSize(workflow) : 0;
  const workflowChip = workflow
    ? workflow.kind === 'situations'
      ? w.workflowSituations(size)
      : w.workflowSteps(size)
    : w.noWorkflow;

  /** Ouvre un écran de l'app sur ce formulaire (il devient le formulaire affiché). */
  const go = (pathname: '/formulaire' | '/formulaire-modifier') => {
    showSavedForm(saved);
    router.push(pathname);
  };
  const share = () => {
    showSavedForm(saved);
    router.push({ pathname: '/partager-lien', params: { source: 'form' } });
  };
  /** Lier ou changer le workflow : le fichier choisi devient le workflow lié de ce formulaire gardé. */
  const changeWorkflow = async () => {
    setWorkflowMenu(false);
    try {
      const next = await pickWorkflowFor(form, t.form.noLink);
      if (!next) return;
      linkWorkflow(saved.id, next);
      setLinkError(null);
    } catch (cause) {
      setLinkError(cause instanceof ImportError ? cause.message : t.form.readError);
    }
  };
  const unlink = () => {
    setWorkflowMenu(false);
    linkWorkflow(saved.id, null);
  };
  const fullPath = () => {
    showSavedForm(saved);
    router.push('/parcours');
  };

  return (
    <div className="view" style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
      <div className="card glass refl" style={{ padding: 24, gap: 12, overflow: 'visible', zIndex: 2 }}>
        <h2 className="h1" style={{ fontSize: 32 }}>
          {form.name ?? w.untitled}
        </h2>
        {form.description && <p className="p">{form.description}</p>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="chip n">{w.questions(fields.length)}</span>
          <span className={workflow ? 'chip o' : 'chip n'}>{workflowChip}</span>
          {form.warnings.length > 0 && <span className="chip w">{w.toCheck(form.warnings.length)}</span>}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', position: 'relative' }}>
          <button type="button" className="btn" onClick={() => go('/formulaire-modifier')}>
            {w.edit}
          </button>
          <button type="button" className="btn gh" onClick={share}>
            {w.share}
          </button>
          <button type="button" className="btn gh" aria-expanded={plus} onClick={() => setPlus(!plus)}>
            {w.more}
          </button>
          {plus && (
            <div
              className="glass menu-solid"
              style={{
                position: 'absolute',
                left: 0,
                top: 56,
                width: 380,
                borderRadius: 20,
                padding: 10,
                zIndex: 5,
                animation: 'enter .4s cubic-bezier(.2,.8,.2,1)',
              }}>
              <button
                type="button"
                className="cr"
                style={{ width: '100%' }}
                aria-expanded={workflow ? workflowMenu : undefined}
                onClick={() => (workflow ? setWorkflowMenu(!workflowMenu) : changeWorkflow())}>
                {workflow ? w.moreLinked(workflowChip.replace(/^Workflow · /, '')) : w.noWorkflow}
                <span style={{ marginLeft: 'auto', color: 'var(--link)' }}>{workflow ? w.change : w.link}</span>
              </button>
              {workflow && workflowMenu && (
                <div style={{ display: 'flex', gap: 8, padding: '0 12px 8px', flexWrap: 'wrap' }}>
                  <button type="button" className="chip-btn" onClick={changeWorkflow}>
                    {w.changeWorkflow}
                  </button>
                  <button type="button" className="chip-btn danger-text" onClick={unlink}>
                    {w.unlink}
                  </button>
                </div>
              )}
              {linkError && (
                <p className="p" role="alert" style={{ padding: '0 12px 8px', color: 'var(--warn)' }}>
                  {linkError}
                </p>
              )}
              <button type="button" className="cr" style={{ width: '100%' }} onClick={() => go('/formulaire')}>
                {w.moreChecks}
                {form.warnings.length > 0 && (
                  <span className="chip w" style={{ marginLeft: 'auto' }}>
                    {form.warnings.length}
                  </span>
                )}
              </button>
              <button type="button" className="cr" style={{ width: '100%' }} onClick={() => go('/formulaire')}>
                {w.moreAfter}
              </button>
              <button type="button" className="cr" style={{ width: '100%' }} onClick={() => go('/formulaire')}>
                {w.moreAnonymize}
              </button>
              <button type="button" className="cr" style={{ width: '100%' }} onClick={() => go('/formulaire')}>
                {w.moreBuilder}
              </button>
              <button type="button" className="cr" style={{ width: '100%' }} onClick={() => go('/formulaire')}>
                {w.moreOpen}
              </button>
              <button
                type="button"
                className="cr danger-text"
                style={{ width: '100%' }}
                onClick={() =>
                  confirmAction(
                    w.deleteTitle(form.name ?? saved.source),
                    w.deleteText,
                    w.deleteSelected,
                    () => removeSavedForm(saved.id),
                    w.cancel,
                  )
                }>
                {w.moreDelete}
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="forms-two">
        <div className="card glass" style={{ gap: 12 }}>
          <p className="k">{w.preview}</p>
          {fields.slice(0, PREVIEW_QUESTIONS).map((question) => (
            <PreviewField key={question.n} question={question} choose={w.choose} />
          ))}
          {fields.length > PREVIEW_QUESTIONS && (
            <button
              type="button"
              className="btn gh sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => go('/formulaire')}>
              {w.previewMore(fields.length - PREVIEW_QUESTIONS)}
            </button>
          )}
        </div>
        <div className="card glass" style={{ gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <p className="k">{w.workflow}</p>
            {workflow && (
              <button type="button" className="btn sm" onClick={fullPath}>
                {w.fullPath}
              </button>
            )}
          </div>
          {workflow ? (
            <div style={{ position: 'relative', paddingLeft: 30, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                style={{
                  position: 'absolute',
                  left: 11,
                  top: 8,
                  bottom: 8,
                  width: 2,
                  background: 'rgba(0,119,187,.25)',
                }}
              />
              <div
                className="scan-dot"
                style={{
                  position: 'absolute',
                  left: 7,
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: '#14a88c',
                  boxShadow: '0 0 12px #14a88c',
                  animation: 'scan 3s ease-in-out infinite alternate',
                }}
              />
              {rows.slice(0, WORKFLOW_ROWS).map((row, index) => (
                <div key={index} className="card white-card" style={{ padding: 12 }}>
                  <p className="h3">{row.title}</p>
                  {row.detail ? (
                    <p className="p" style={{ fontSize: 13 }}>
                      {row.detail}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="p" style={{ fontSize: 13 }}>
              {w.noLinked}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Une question de l'aperçu : un champ, ou une liste pour une question à choix. */
function PreviewField({ question, choose }: { question: FormQuestion; choose: string }) {
  const id = `q-${question.n}`;
  const label = `${question.label}${question.mandatory ? ' *' : ''}`;
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      {question.options.length > 0 ? (
        <select id={id} defaultValue="">
          <option value="" disabled>
            {choose}
          </option>
          {question.options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : question.type === 'multiline' ? (
        <textarea id={id} rows={3} style={{ padding: 12 }} />
      ) : (
        <input id={id} type={question.type === 'date' ? 'date' : question.type === 'email' ? 'email' : 'text'} />
      )}
    </div>
  );
}
