import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';

import { OceanDiagram } from '@/components/web/ocean-diagram';
import { StepActions, StepAfter, StepFields, StepKindChoice, type StepApply } from '@/components/web/ocean-step-edit';
import { updateImportedProcess } from '@/data/process-store';
import { learnFromCorrection } from '@/data/rules-store';
import {
  addStepAfter,
  diagnose,
  makeSimpleStep,
  makeYesNo,
  setSla,
  updateStep,
  type Process,
  type Step,
} from '@/domain';
import { useT } from '@/i18n';
import { AIRY_SPACING, layoutProcess } from '@/simulation/layout';
import { confirmAction } from '@/utils/confirm';

/**
 * L'éditeur d'un process, version web, organisé comme l'éditeur de formulaire
 * de la maquette : la liste des étapes à gauche, l'étape ouverte au milieu
 * (onglets L'étape / Après / Délais), le schéma en direct à droite avec
 * « Essayer la simulation ». Les changements restent un brouillon jusqu'à
 * « Enregistrer » et passent par les mêmes fonctions du domaine que l'éditeur
 * du téléphone et la carte « Étape choisie » de la simulation.
 */

type Tab = 'step' | 'after' | 'delays';
const TABS: Tab[] = ['step', 'after', 'delays'];
const TAB_WIDTH = 132;
/** Échelle du schéma de l'aperçu : lisible dans la colonne étroite, il défile en largeur jusqu'à l'étape ouverte. */
const PREVIEW_SCALE = 0.62;

/** La phrase « En clair » de l'onglet Après : ce qui vient après l'étape, en une phrase. */
export function afterSentence(process: Process, step: Step, w: ReturnType<typeof useT>['webProcessEditor']): string {
  const titles = new Map(process.steps.map((item) => [item.id, item.title]));
  const exits = process.links.filter((link) => link.from === step.id);
  if (exits.length === 0) return w.sentenceNone(step.title);
  if (exits.length === 1 && step.kind !== 'decision') return w.sentenceOne(step.title, titles.get(exits[0].to) ?? '?');
  const cases = exits.map((link) => w.sentenceCase(link.label ?? '…', titles.get(link.to) ?? '?')).join(', ');
  return w.sentenceCases(step.title, cases);
}

export function OceanProcessEditor({ process: original }: { process: Process }) {
  const t = useT();
  const w = t.webProcessEditor;
  const [draft, setDraft] = useState(original);
  const [currentId, setCurrentId] = useState<string | undefined>(original.steps[0]?.id);
  const [tab, setTab] = useState<Tab>('step');
  // Le brouillon le plus récent, lu par Enregistrer même si un champ vient d'être validé en sortant.
  const latest = useRef(draft);

  const found = draft.steps.findIndex((item) => item.id === currentId);
  const index = found >= 0 ? found : 0;
  const step = draft.steps[index];
  const total = draft.steps.length;
  const layout = useMemo(() => layoutProcess(draft, AIRY_SPACING), [draft]);
  const issues = useMemo(() => diagnose(draft).filter((issue) => issue.severity !== 'info').length, [draft]);

  const apply: StepApply = (next, select) => {
    latest.current = next;
    setDraft(next);
    if (select !== undefined && select !== null) setCurrentId(select);
    else if (select === null) setCurrentId(next.steps[Math.min(index, next.steps.length - 1)]?.id);
  };
  const keep = () => {
    if (latest.current === original) return;
    updateImportedProcess(latest.current);
    // Ce qui vaut pour tout le schéma (un acteur renommé partout…) sert aux imports suivants.
    learnFromCorrection(original, latest.current);
  };
  const save = () => {
    keep();
    router.back();
  };
  const cancel = () => {
    if (latest.current === original) return router.back();
    const e = t.editor;
    confirmAction(e.discardTitle, e.discardText, e.discard, () => router.back(), e.keepEditing);
  };
  const tryIt = () => {
    keep();
    router.replace({ pathname: '/process/[id]', params: { id: original.id, tab: 'simuler' } });
  };
  const add = () => {
    const after = step?.id ?? draft.steps.at(-1)?.id;
    if (!after) return;
    const added = addStepAfter(draft, after, t.editor.newStepTitle);
    apply(added.process, added.stepId);
    setTab('step');
  };
  const tagOf = (item: Step) =>
    item.kind === 'decision'
      ? w.tagDecision
      : item.kind === 'start'
        ? w.tagStart
        : item.kind === 'end'
          ? w.tagEnd
          : item.kind === 'parallel'
            ? w.tagParallel
            : null;

  return (
    <div className="view form-edit-grid">
      <div className="card glass" style={{ gap: 4, maxHeight: 'calc(100vh - 150px)', overflowY: 'auto' }}>
        <p className="k" style={{ padding: '4px 8px 8px' }}>
          {w.all(total)}
        </p>
        {draft.steps.map((item, position) => {
          const tag = tagOf(item);
          return (
            <button
              key={item.id}
              type="button"
              className={item.id === step?.id ? 'qi on' : 'qi'}
              aria-current={item.id === step?.id}
              onClick={() => setCurrentId(item.id)}>
              <span style={{ font: '800 12px var(--f)', color: 'var(--link)', width: 22, flex: 'none' }}>
                {position + 1}
              </span>
              <span
                style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {item.title || t.untitled}
              </span>
              {tag && <span className={item.kind === 'decision' ? 'qtag si' : 'qtag wf'}>{tag}</span>}
            </button>
          );
        })}
        <button type="button" className="btn gh sm" style={{ marginTop: 8 }} onClick={add}>
          {w.add}
        </button>
      </div>

      <div className="card glass refl" style={{ padding: 24, gap: 16 }}>
        <div className="row-between">
          <button type="button" className="btn gh sm" onClick={cancel}>
            {t.common.cancel}
          </button>
          <span className="k" aria-live="polite">
            {step ? w.stepOf(index + 1, total) : draft.name}
          </span>
          <button type="button" className="btn sm" onClick={save}>
            {t.common.save}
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
        {step ? (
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
                  {id === 'step' ? w.tabStep : id === 'after' ? w.tabAfter : w.tabDelays}
                </button>
              ))}
            </div>
            {tab === 'step' && (
              <div key={step.id} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <StepFields process={draft} step={step} onApply={apply} />
                <StepKindChoice process={draft} step={step} onApply={apply} />
                <StepActions process={draft} step={step} onApply={apply} />
              </div>
            )}
            {tab === 'after' && (
              <div key={step.id} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <p className="h3" style={{ fontSize: 18 }}>
                  {w.afterTitle(step.title || t.untitled)}
                </p>
                {step.kind !== 'start' && step.kind !== 'end' && step.kind !== 'parallel' && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }} role="radiogroup">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={step.kind !== 'decision'}
                      className={step.kind !== 'decision' ? 'tile on' : 'tile'}
                      onClick={() => step.kind === 'decision' && apply(makeSimpleStep(draft, step.id))}>
                      {w.always}
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={step.kind === 'decision'}
                      className={step.kind === 'decision' ? 'tile on' : 'tile'}
                      onClick={() => step.kind !== 'decision' && apply(makeYesNo(draft, step.id, t.webProcess.yesNo))}>
                      {w.depends}
                    </button>
                  </div>
                )}
                <div className="card glass" style={{ gap: 10 }}>
                  <StepAfter process={draft} step={step} onApply={apply} />
                </div>
                <div
                  className="card"
                  style={{
                    background: 'linear-gradient(135deg,rgba(20,168,140,.12),rgba(0,119,187,.08))',
                    border: '1px solid rgba(20,168,140,.3)',
                    gap: 10,
                  }}>
                  <p className="k">{w.plain}</p>
                  <p className="p" style={{ color: 'var(--ink)' }}>
                    {afterSentence(draft, step, w)}
                  </p>
                </div>
              </div>
            )}
            {tab === 'delays' && (
              <div key={step.id} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <p className="h3" style={{ fontSize: 18 }}>
                  {w.delayTitle}
                </p>
                <div className="fld">
                  <label htmlFor="pe-delay">{t.webProcess.delay}</label>
                  <input
                    id="pe-delay"
                    type="number"
                    min={0}
                    defaultValue={step.duration ?? ''}
                    onBlur={(event) => {
                      const value = event.currentTarget.value.trim();
                      apply(updateStep(draft, step.id, { duration: value === '' ? null : Number(value) }));
                    }}
                  />
                </div>
                <p className="p" style={{ fontSize: 13 }}>
                  {w.delayHint}
                </p>
                <div className="fld">
                  <label htmlFor="pe-sla">{w.sla}</label>
                  <input
                    id="pe-sla"
                    type="number"
                    min={0}
                    defaultValue={draft.sla ?? ''}
                    onBlur={(event) => {
                      const value = event.currentTarget.value.trim();
                      apply(setSla(draft, value === '' ? null : Number(value)));
                    }}
                  />
                </div>
                <p className="p" style={{ fontSize: 13 }}>
                  {w.slaHint}
                </p>
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="btn gh"
                style={{ flex: 1 }}
                disabled={index === 0}
                onClick={() => setCurrentId(draft.steps[index - 1]?.id)}>
                {w.previous}
              </button>
              {index < total - 1 ? (
                <button
                  type="button"
                  className="btn"
                  style={{ flex: 2 }}
                  onClick={() => setCurrentId(draft.steps[index + 1]?.id)}>
                  {w.next}
                </button>
              ) : (
                <button type="button" className="btn" style={{ flex: 2 }} onClick={add}>
                  {w.add}
                </button>
              )}
            </div>
          </>
        ) : null}
      </div>

      <div className="card glass" style={{ gap: 12, position: 'sticky', top: 0 }}>
        <div className="row-between">
          <p className="k">{w.preview}</p>
          <span className="live">
            <i />
            {w.live}
          </span>
        </div>
        <span className={issues > 0 ? 'chip w' : 'chip o'} style={{ alignSelf: 'flex-start' }}>
          {issues > 0 ? w.issues(issues) : w.noIssue}
        </span>
        <OceanDiagram
          layout={layout}
          process={draft}
          paint={{ selected: step?.id }}
          height={Math.min(460, Math.max(240, layout.height * PREVIEW_SCALE + 40))}
          minScale={PREVIEW_SCALE}
          focus={step?.id}
          onStep={(id) => setCurrentId(id)}
        />
        <button type="button" className="btn" onClick={tryIt}>
          {w.tryIt}
        </button>
        <p className="p" style={{ fontSize: 12.5 }}>
          {w.previewHint}
        </p>
      </div>
    </div>
  );
}
