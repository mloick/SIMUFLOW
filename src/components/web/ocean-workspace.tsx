import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { startNewTracking } from '@/components/process-detail-screen';
import { OceanDiagram } from '@/components/web/ocean-diagram';
import { FamilyColors } from '@/constants/theme';
import { isImported, updateImportedProcess, useCloudId } from '@/data/process-store';
import { useShared } from '@/data/shared-store';
import { useTrackings } from '@/data/tracking-store';
import {
  actorsOf,
  addYesNoDecision,
  explainIssue,
  renameLink,
  retargetLink,
  summarize,
  updateStep,
  type Process,
  type Step,
} from '@/domain';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useT } from '@/i18n';
import { createSimulation } from '@/simulation/engine';
import { overviewOf, paintFamilies } from '@/simulation/families';
import { layoutProcess } from '@/simulation/layout';
import { pathCount } from '@/simulation/runs';
import { formatMoment } from '@/tracking/format';

/**
 * L'espace de travail d'un process dans la version web, à l'identique de la
 * maquette Océan : fil d'Ariane, nom, pastilles, Partager / Partager par lien
 * / Exporter, puis six onglets (Aperçu, Simuler, Tous les cas, Modifier,
 * Suivre, Équipe). Le schéma en couloirs est celui de `layoutProcess`.
 */

export const WORKSPACE_TABS = ['apercu', 'simuler', 'tous', 'modifier', 'suivre', 'equipe'] as const;
export type WorkspaceTab = (typeof WORKSPACE_TABS)[number];
/** Largeur d'un onglet, comme la maquette : l'indicateur glisse de cette largeur. */
const TAB_WIDTH = 132;

export function OceanWorkspace({ process, initialTab = 'apercu' }: { process: Process; initialTab?: WorkspaceTab }) {
  const t = useT();
  const w = t.webProcess;
  const [tab, setTab] = useState<WorkspaceTab>(initialTab);
  const shared = useShared(process.id);
  const summary = useMemo(() => summarize(process), [process]);
  const paths = useMemo(() => pathCount(process), [process]);
  const layout = useMemo(() => layoutProcess(process), [process]);
  const toFix = summary.errorCount + summary.warningCount;
  const source = process.source ? t.sources[process.source] : '';
  const id = process.id;

  return (
    <div className="scrollv">
      <div className="view" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 280 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" className="btn gh sm" onClick={() => router.navigate('/process')}>
                {w.back}
              </button>
              <span className="p">/</span>
              <span className="chip n">{shared ? w.sharedBy(shared.ownerName) : source || t.sources.texte}</span>
            </div>
            <h1 className="h1" style={{ marginTop: 10 }}>
              {process.name}
            </h1>
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <span className="chip dkc">{w.steps(summary.stepCount)}</span>
              <span className="chip dkc">{w.paths(paths.count, paths.capped)}</span>
              <span className="chip dkc">{w.actors(summary.actors.length)}</span>
              {toFix > 0 ? (
                <button
                  type="button"
                  className="chip w"
                  style={{ border: 0, cursor: 'pointer' }}
                  onClick={() => setTab('apercu')}>
                  {w.toFix(toFix)}
                </button>
              ) : (
                <span className="chip o">{t.webDashboard.noIssue}</span>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn gh"
              onClick={() => router.push({ pathname: '/partage/[id]', params: { id } })}>
              {w.share}
            </button>
            <button
              type="button"
              className="btn gh"
              onClick={() => router.push({ pathname: '/partager-lien', params: { source: 'process', id } })}>
              {w.shareLink}
            </button>
            <button
              type="button"
              className="btn gh"
              onClick={() => router.push({ pathname: '/export/[id]', params: { id } })}>
              {w.export}
            </button>
          </div>
        </div>

        <div className="tabs" role="tablist" aria-label={process.name}>
          <div className="tind" style={{ transform: `translateX(${WORKSPACE_TABS.indexOf(tab) * TAB_WIDTH}px)` }} />
          {WORKSPACE_TABS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              className={tab === item ? 'tb on' : 'tb'}
              onClick={() => setTab(item)}>
              {w.tabs[item]}
            </button>
          ))}
        </div>

        {tab === 'apercu' && <Overview process={process} layout={layout} onSimulate={() => setTab('simuler')} />}
        {tab === 'simuler' && <Simulate process={process} layout={layout} />}
        {tab === 'tous' && <AllCases process={process} layout={layout} />}
        {tab === 'modifier' && <EditTab process={process} />}
        {tab === 'suivre' && <TrackTab process={process} />}
        {tab === 'equipe' && <TeamTab process={process} />}
      </div>
    </div>
  );
}

type Layout = ReturnType<typeof layoutProcess>;

/** Hauteur du schéma : celle du process, entre 420 et 600 points (il défile au-delà). */
const diagramHeight = (layout: Layout) => Math.min(600, Math.max(420, layout.height + 8));

function Overview({ process, layout, onSimulate }: { process: Process; layout: Layout; onSimulate: () => void }) {
  const t = useT();
  const w = t.webProcess;
  const summary = useMemo(() => summarize(process), [process]);
  const issues = summary.issues.filter((issue) => issue.severity !== 'info');
  const warn = new Set(issues.flatMap((issue) => (issue.stepId ? [issue.stepId] : [])));
  const editable = isImported(process.id);
  const cloudId = useCloudId(process.id);
  const shared = useShared(process.id);
  const id = process.id;
  return (
    <div className="view stag ws-grid">
      <OceanDiagram layout={layout} process={process} paint={{ warn }} height={diagramHeight(layout)} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {issues.length > 0 ? (
          <div className="card glass warm">
            <p className="k" style={{ color: 'var(--warn)' }}>
              {w.diagnostic(issues.length)}
            </p>
            {issues.slice(0, 3).map((issue, index) => {
              const text = explainIssue(issue, process, t);
              return (
                <div key={index} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <p className="h3">{text.title}</p>
                  <p className="p">{text.detail}</p>
                </div>
              );
            })}
            {editable && (
              <button
                type="button"
                className="btn sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => router.push({ pathname: '/process/modifier/[id]', params: { id } })}>
                {w.fixInEditor}
              </button>
            )}
          </div>
        ) : (
          <div className="card glass">
            <p className="k">{w.diagnostic(0)}</p>
            <p className="p">{w.noIssue}</p>
          </div>
        )}
        <div className="card glass">
          <p className="k">{w.actorsTitle}</p>
          {summary.actors.length > 0 ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {summary.actors.map((actor) => (
                <span key={actor} className="chip n">
                  {actor}
                </span>
              ))}
            </div>
          ) : (
            <p className="p">{w.noActor}</p>
          )}
        </div>
        {(cloudId || shared) && (
          <button
            type="button"
            className="card glass tilt"
            onClick={() =>
              router.push(
                shared
                  ? { pathname: '/ma-partie/[id]', params: { id } }
                  : { pathname: '/validation/[id]', params: { id } },
              )
            }>
            <span className="k">{w.validation}</span>
            <span className="h3">{shared ? w.teamMyPart : w.validationOpen}</span>
            <span className="p">{w.validationText}</span>
          </button>
        )}
        <button type="button" className="btn" onClick={onSimulate}>
          {w.launch}
        </button>
      </div>
    </div>
  );
}

function Simulate({ process, layout }: { process: Process; layout: Layout }) {
  const t = useT();
  const w = t.webProcess;
  const sim = useMemo(() => createSimulation(process), [process]);
  const [saved, setState] = useState(() => sim.start());
  // Corrigé pendant la simulation, le process change : on reprend les mêmes choix sur la nouvelle version.
  const state = useMemo(() => sim.resume(saved), [sim, saved]);
  const [follow, setFollow] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [history, setHistory] = useState<Process[]>([]);
  /** Change à chaque « Annuler » : le panneau relit alors les valeurs de l'étape. */
  const [undone, setUndone] = useState(0);
  const current = sim.current(state);
  const choices = sim.choices(state);
  const steps = new Map(process.steps.map((step) => [step.id, step]));
  const done = new Set(state.trail.map((item) => item.stepId));
  const live = new Set(state.trail.flatMap((item) => (item.linkId ? [item.linkId] : [])));
  const isFirst = state.trail.length <= 1;
  const picked = selected ? steps.get(selected) : undefined;
  const focus = picked ? picked.id : follow ? (current?.id ?? null) : null;

  /** Une modification de l'étape choisie : enregistrée tout de suite, l'ancienne version gardée pour « Annuler ». */
  const apply = (next: Process) => {
    if (next === process) return;
    setHistory([...history, process]);
    updateImportedProcess(next);
  };
  const undo = () => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory(history.slice(0, -1));
    setUndone(undone + 1);
    updateImportedProcess(previous);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === ' ' && choices.length === 1) {
        event.preventDefault();
        setState(sim.step(state, choices[0].id));
      } else if (key === 'r') {
        setState(sim.start());
      } else if (key === 'backspace') {
        setState(sim.back(state));
      } else if (key === 'escape') {
        setSelected(null);
      } else if (key === 'o' || key === 'y' || key === 'n') {
        const wanted = key === 'n' ? /^(non|no)\b/i : /^(oui|yes)\b/i;
        const link = choices.find((choice) => wanted.test((choice.label ?? '').trim()));
        if (link) setState(sim.step(state, link.id));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sim, state, choices]);

  return (
    <div className="view ws-grid sim">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className={follow ? 'chip o' : 'chip n'}
            aria-pressed={follow}
            onClick={() => setFollow(!follow)}>
            <span className="fdot" style={{ background: follow ? '#0a7a66' : '#9bb8d3' }} />
            {w.follow}
          </button>
          <span className="p" style={{ fontSize: 13 }}>
            {follow ? w.followOn : w.followOff}
          </span>
        </div>
        <OceanDiagram
          layout={layout}
          process={process}
          paint={{ active: state.status === 'running' ? current?.id : null, done, live, selected }}
          height={diagramHeight(layout)}
          onStep={setSelected}
          focus={focus}
          onManualScroll={() => setFollow(false)}
        />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {picked ? (
          <StepPanel
            key={`${picked.id}-${undone}`}
            process={process}
            step={picked}
            canUndo={history.length > 0}
            onApply={apply}
            onUndo={undo}
            onPick={setSelected}
            onSimulateFrom={() => {
              setState(sim.start(picked.id));
              setSelected(null);
              setFollow(true);
            }}
            onClose={() => setSelected(null)}
          />
        ) : (
          <p className="p" style={{ fontSize: 13 }}>
            {w.pickHint}
          </p>
        )}
        <div className="card glass refl" style={{ gap: 12 }}>
          {state.status === 'no-start' ? (
            <p className="p">{w.noStart}</p>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="k">{w.current}</span>
                {current?.duration ? <span className="k">{w.days(current.duration)}</span> : null}
              </div>
              <p className="h2">{current?.title || t.untitled}</p>
              <p className="p">
                {[
                  current ? w.kinds[current.kind] : w.kinds.end,
                  current?.actor || w.noActorShort,
                  isFirst ? w.firstStep : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {state.status === 'running' && choices.length === 1 && (
                <button type="button" className="btn" onClick={() => setState(sim.step(state, choices[0].id))}>
                  {w.next}
                  <kbd style={{ background: 'rgba(255,255,255,.2)', color: '#fff', border: 0 }}>{w.space}</kbd>
                </button>
              )}
              {state.status === 'running' && choices.length > 1 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  {choices.map((link, index) => (
                    <button
                      key={link.id}
                      type="button"
                      className={index % 2 ? 'btn dk' : 'btn'}
                      onClick={() => setState(sim.step(state, link.id))}>
                      {link.label || steps.get(link.to)?.title || t.untitled}
                    </button>
                  ))}
                </div>
              )}
              {state.status === 'finished' && (
                <>
                  <div className="chip o" style={{ alignSelf: 'flex-start' }}>
                    {w.finished(state.trail.length)}
                  </div>
                  <button type="button" className="btn" onClick={() => setState(sim.start())}>
                    {w.replay}
                  </button>
                </>
              )}
              {state.status === 'stuck' && <p className="p">{w.stuck}</p>}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <button
                  type="button"
                  className="btn gh sm"
                  disabled={isFirst}
                  onClick={() => setState(sim.back(state))}>
                  {w.backStep}
                </button>
                <button type="button" className="btn gh sm" onClick={() => setState(sim.start())}>
                  {w.restart}
                </button>
              </div>
            </>
          )}
        </div>
        <div className="card glass" style={{ gap: 8 }}>
          <p className="k">{w.trail}</p>
          {state.trail.map((item, index) => (
            <button
              key={`${item.stepId}-${index}`}
              type="button"
              className="trail-row"
              onClick={() => setSelected(item.stepId)}>
              <span className="trail-dot" />
              <span className="p" style={{ color: 'var(--ink)' }}>
                {steps.get(item.stepId)?.title || t.untitled}
              </span>
            </button>
          ))}
        </div>
        <p className="p" style={{ fontSize: 13 }}>
          {w.shortcuts}
        </p>
      </div>
    </div>
  );
}

/**
 * « Étape choisie » : cliquée sur le schéma pendant la simulation, l'étape se
 * modifie ici avec les mêmes fonctions que l'éditeur (onglet Modifier) : nom,
 * qui, délai, ce qui vient après, et une décision Oui / Non à ajouter. Chaque
 * changement est enregistré tout de suite ; « Annuler » revient en arrière.
 */
function StepPanel({
  process,
  step,
  canUndo,
  onApply,
  onUndo,
  onPick,
  onSimulateFrom,
  onClose,
}: {
  process: Process;
  step: Step;
  canUndo: boolean;
  onApply: (next: Process) => void;
  onUndo: () => void;
  onPick: (stepId: string) => void;
  onSimulateFrom: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const w = t.webProcess;
  const editable = isImported(process.id);
  const exits = process.links.filter((link) => link.from === step.id);
  const others = process.steps.filter((other) => other.id !== step.id);
  const actors = actorsOf(process);
  const many = exits.length > 1 || step.kind === 'decision';
  /** Valide un champ texte à la sortie du champ ou sur Entrée (pas à chaque lettre). */
  const commit = (event: { currentTarget: HTMLInputElement }, apply: (value: string) => Process) => {
    onApply(apply(event.currentTarget.value));
  };
  const onEnter = (event: { key: string; currentTarget: HTMLInputElement }) => {
    if (event.key === 'Enter') event.currentTarget.blur();
  };

  return (
    <div className="card glass refl step-panel" style={{ gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="chip w">{w.picked}</span>
        <span className="k">{editable ? w.editHere : w.kinds[step.kind]}</span>
      </div>
      {editable ? (
        <>
          <div className="fld">
            <label htmlFor="sp-title">{w.stepName}</label>
            <input
              id="sp-title"
              defaultValue={step.title}
              onBlur={(event) => commit(event, (value) => updateStep(process, step.id, { title: value }))}
              onKeyDown={onEnter}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 96px', gap: 10 }}>
            <div className="fld">
              <label htmlFor="sp-actor">{w.who}</label>
              <input
                id="sp-actor"
                list="sp-actors"
                defaultValue={step.actor ?? ''}
                onBlur={(event) => commit(event, (value) => updateStep(process, step.id, { actor: value }))}
                onKeyDown={onEnter}
              />
              <datalist id="sp-actors">
                {actors.map((actor) => (
                  <option key={actor} value={actor} />
                ))}
              </datalist>
            </div>
            <div className="fld">
              <label htmlFor="sp-delay">{w.delay}</label>
              <input
                id="sp-delay"
                type="number"
                min={0}
                defaultValue={step.duration ?? ''}
                onBlur={(event) =>
                  commit(event, (value) =>
                    updateStep(process, step.id, { duration: value.trim() === '' ? null : Number(value) }),
                  )
                }
                onKeyDown={onEnter}
              />
            </div>
          </div>
          <p className="k">{w.after}</p>
          {exits.length === 0 && <p className="p">{w.noExit}</p>}
          {exits.map((link) => (
            <div key={link.id} className="exit-row">
              {many && (
                <input
                  className="inp"
                  aria-label={w.branch}
                  defaultValue={link.label ?? ''}
                  onBlur={(event) => commit(event, (value) => renameLink(process, link.id, value))}
                  onKeyDown={onEnter}
                />
              )}
              <select
                className="inp"
                aria-label={w.goesTo}
                value={link.to}
                onChange={(event) => onApply(retargetLink(process, link.id, event.currentTarget.value))}>
                {others.map((other) => (
                  <option key={other.id} value={other.id}>
                    {`→ ${other.title || t.untitled}`}
                  </option>
                ))}
              </select>
            </div>
          ))}
          {step.kind !== 'end' && (
            <button
              type="button"
              className="btn gh"
              onClick={() => {
                const added = addYesNoDecision(process, step.id, w.yesNo);
                onApply(added.process);
                onPick(added.stepId);
              }}>
              {w.addYesNo}
            </button>
          )}
        </>
      ) : (
        <>
          <p className="h2">{step.title || t.untitled}</p>
          <p className="p">{w.pickedShared}</p>
        </>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 8 }}>
        <button type="button" className="btn sm" onClick={onSimulateFrom}>
          {w.simulateFrom}
        </button>
        <button type="button" className="btn gh sm" onClick={onClose}>
          {w.resume}
        </button>
      </div>
      {editable && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 8 }}>
          <p className="p" style={{ fontSize: 12.5, flex: 1 }}>
            {w.pickedNote}
          </p>
          <button type="button" className="btn gh sm" disabled={!canUndo} onClick={onUndo}>
            {w.undo}
          </button>
        </div>
      )}
    </div>
  );
}

function AllCases({ process, layout }: { process: Process; layout: Layout }) {
  const t = useT();
  const w = t.webProcess;
  const dark = useColorScheme() === 'dark';
  const colors = FamilyColors[dark ? 'dark' : 'light'];
  const overview = useMemo(() => overviewOf(process, t), [process, t]);
  const [isolated, setIsolated] = useState<string | null>(null);
  const paint = paintFamilies(overview, colors, isolated);
  return (
    <div className="view ws-grid">
      <OceanDiagram
        layout={layout}
        process={process}
        paint={{ strokes: paint.strokes, dimSteps: paint.dimmedSteps, dimLinks: paint.dimmedLinks }}
        height={diagramHeight(layout)}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="card glass" style={{ gap: 6 }}>
          <p className="h3">{w.families(overview.pathCount, overview.capped)}</p>
          <p className="p" style={{ fontSize: 13 }}>
            {w.familyHint}
          </p>
        </div>
        {overview.families.map((family, index) => (
          <button
            key={family.id}
            type="button"
            className={isolated === family.id ? 'card fsel tilt' : 'card glass tilt'}
            aria-pressed={isolated === family.id}
            onClick={() => setIsolated(isolated === family.id ? null : family.id)}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="swatch" style={{ background: colors[index % colors.length] }} />
              <span className="h3" style={{ flex: 1 }}>
                {family.label}
              </span>
            </span>
            <span className="p">
              {[
                w.familyPaths(family.paths.length),
                w.familyDays(family.minDays, family.maxDays),
                family.critical ? w.critical : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </button>
        ))}
        {isolated && (
          <button
            type="button"
            className="btn gh sm"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => setIsolated(null)}>
            {w.showAll}
          </button>
        )}
      </div>
    </div>
  );
}

function EditTab({ process }: { process: Process }) {
  const w = useT().webProcess;
  const editable = isImported(process.id);
  return (
    <div className="view card glass refl" style={{ maxWidth: 640, padding: 24 }}>
      <p className="h2">{w.editTitle}</p>
      <p className="p">{editable ? w.editText : w.editShared}</p>
      {editable && (
        <button
          type="button"
          className="btn"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => router.push({ pathname: '/process/modifier/[id]', params: { id: process.id } })}>
          {w.editOpen}
        </button>
      )}
    </div>
  );
}

function TrackTab({ process }: { process: Process }) {
  const t = useT();
  const w = t.webProcess;
  const trackings = useTrackings(process.id);
  const start = () => {
    const id = startNewTracking(t, process);
    if (id) router.push({ pathname: '/suivi/[id]', params: { id } });
  };
  return (
    <div className="view" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 720 }}>
      <div className="card glass refl" style={{ padding: 24 }}>
        <p className="h2">{w.trackTitle}</p>
        <p className="p">{w.trackText}</p>
        <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={start}>
          {w.trackStart}
        </button>
      </div>
      {trackings.length === 0 && <p className="p">{w.trackNone}</p>}
      {trackings.map((tracking) => (
        <button
          key={tracking.id}
          type="button"
          className="card glass tilt"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}
          onClick={() => router.push({ pathname: '/suivi/[id]', params: { id: tracking.id } })}>
          <span style={{ flex: 1 }}>
            <span className="h3" style={{ display: 'block' }}>
              {tracking.label}
            </span>
            <span className="p">{formatMoment(tracking.startedAt, t)}</span>
          </span>
          <span className={tracking.finishedAt ? 'chip o' : 'chip n'}>
            {tracking.finishedAt ? w.trackDone : w.trackOpen}
          </span>
        </button>
      ))}
    </div>
  );
}

function TeamTab({ process }: { process: Process }) {
  const w = useT().webProcess;
  const shared = useShared(process.id);
  const cloudId = useCloudId(process.id);
  const id = process.id;
  return (
    <div className="view card glass refl" style={{ maxWidth: 640, padding: 24 }}>
      <p className="h2">{w.teamTitle}</p>
      <p className="p">{w.teamText}</p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {shared ? (
          <button
            type="button"
            className="btn"
            onClick={() => router.push({ pathname: '/ma-partie/[id]', params: { id } })}>
            {w.teamMyPart}
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            onClick={() => router.push({ pathname: '/partage/[id]', params: { id } })}>
            {w.teamShare}
          </button>
        )}
        {cloudId && !shared && (
          <button
            type="button"
            className="btn gh"
            onClick={() => router.push({ pathname: '/validation/[id]', params: { id } })}>
            {w.teamValidation}
          </button>
        )}
      </div>
    </div>
  );
}
