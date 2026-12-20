import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';

import { buildParcoursMap, stepsAtLevel, type ForkKind, type MapNode } from '@/components/web/parcours-map';
import { buildParcours, elapsedDays } from '@/components/web/parcours-model';
import { useShownForm } from '@/data/form-store';
import { useT } from '@/i18n';
import { pathCount } from '@/simulation/runs';

/**
 * « Parcours complet » d'une demande, version web dans le cadre Océan (vue
 * « parcours » de la maquette) : le formulaire affiché, rempli avec des
 * réponses d'exemple, devient une demande ; à côté, la carte de tout le
 * workflow enregistré (`buildParcoursMap`) : décisions avec leurs deux
 * suites, aiguillages selon la réponse, parallèles marqués, boucles. La
 * lecture allume la carte niveau par niveau (Lecture / Pause, Précédent,
 * Suivant, ou un clic sur une étape). Ce n'est pas une simulation : on ne
 * choisit rien, rien n'est enregistré. Importé seulement par
 * `src/app/parcours.web.tsx`.
 */

/** Temps passé sur chaque étape pendant la lecture, en millisecondes. */
const STEP_MS = 2400;

export function OceanParcours() {
  const t = useT();
  const w = t.webParcours;
  const shown = useShownForm();
  const [choice, setChoice] = useState(0);
  const [phase, setPhase] = useState(0);
  const [running, setRunning] = useState(true);
  const parcours = useMemo(
    () => (shown ? buildParcours(shown.form, shown.workflow, choice, w.sample) : null),
    [shown, choice, w.sample],
  );
  const stations = parcours?.stations ?? [];
  const answers = useMemo(() => parcours?.fields.map((field) => field.value) ?? [], [parcours]);
  const map = useMemo(
    () => (parcours?.process ? buildParcoursMap(parcours.process, answers) : { nodes: [], levels: 0, stepCount: 0 }),
    [parcours, answers],
  );
  // 0 : remplissage, 1 : envoi, puis un pas par niveau de la carte, et la fin.
  const last = map.levels + 2;

  // Une carte plus large que l'écran défile toute seule jusqu'à l'étape en cours (au milieu au départ).
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    if (!box || box.scrollWidth <= box.clientWidth) return;
    const on = box.querySelector<HTMLElement>('.on');
    if (!on) {
      box.scrollTo({ left: (box.scrollWidth - box.clientWidth) / 2, behavior: 'smooth' });
      return;
    }
    const target = on.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    const left = box.scrollLeft + target.left + target.width / 2 - (frame.left + frame.width / 2);
    box.scrollTo({ left, behavior: 'smooth' });
  }, [phase, map]);

  // La lecture avance d'une étape à la fois, puis s'arrête à la fin.
  const playing = running && phase < last;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setPhase((current) => Math.min(last, current + 1)), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, phase, last]);

  if (!shown || !parcours) {
    return (
      <div className="view" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 className="h1">{w.title}</h1>
        <div className="card glass" style={{ maxWidth: 560, gap: 12 }}>
          <p className="p">{w.noForm}</p>
          <button
            type="button"
            className="btn"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => router.replace('/formulaires')}>
            {w.openForms}
          </button>
        </div>
      </div>
    );
  }

  const go = (next: number) => {
    setRunning(false);
    setPhase(Math.max(0, Math.min(last, next)));
  };
  const restart = () => {
    setPhase(0);
    setRunning(true);
  };
  const toggle = () => {
    if (playing) return setRunning(false);
    if (phase >= last) setPhase(0);
    setRunning(true);
  };
  const other = () => {
    setChoice((current) => current + 1);
    restart();
  };

  const level = phase - 1;
  const done = phase >= last && map.levels > 0;
  const formName = shown.form.name ?? t.form.unnamed;
  const conditional = parcours.fields.find((field) => field.byCondition);
  const chooser = parcours.fields.find((field) => field.chooses);
  const here = phase >= 2 && !done ? stepsAtLevel(map.nodes, level) : [];
  const shortest = elapsedDays(stations, stations.length);
  const paths = parcours.process ? pathCount(parcours.process) : null;
  const state = (nodeLevel: number | null): string =>
    nodeLevel === null ? '' : done || nodeLevel < level ? 'done' : nodeLevel === level ? 'on' : 'todo';
  const phaseTitle =
    phase === 0
      ? w.fillTitle
      : phase === 1
        ? w.sendTitle
        : done
          ? w.endTitle
          : here.length === 1
            ? here[0].title
            : w.many(here.length);

  return (
    <div className="view" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 16,
          flexWrap: 'wrap',
        }}>
        <div>
          <p className="k">{w.kicker(formName, parcours.processName)}</p>
          <h1 className="h1" style={{ marginTop: 6 }}>
            {w.title}
          </h1>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn gh sm" onClick={restart}>
            {w.restart}
          </button>
          <button type="button" className="btn gh sm" disabled={phase === 0} onClick={() => go(phase - 1)}>
            {w.previous}
          </button>
          <button type="button" className="btn sm" style={{ minWidth: 120 }} onClick={toggle}>
            {playing ? w.pause : phase >= last ? w.replay : w.play}
          </button>
          <button type="button" className="btn gh sm" disabled={phase >= last} onClick={() => go(phase + 1)}>
            {w.next}
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '290px minmax(0, 1fr)',
          gap: 16,
          alignItems: 'start',
        }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className={done ? 'glass pnow fin' : 'glass pnow'} key={`now-${phase}`}>
            <p className="k">{w.stepOf(phase + 1, last + 1)}</p>
            <p className="h2">{phaseTitle}</p>
            <p className="p" style={{ color: 'var(--ink)' }}>
              {phase === 0
                ? w.fillText + (conditional ? w.fillCondition(conditional.label) : '')
                : phase === 1
                  ? w.sendText +
                    (chooser && parcours.chooserLabel && parcours.pathLabel
                      ? w.sendChooses(chooser.value, parcours.chooserLabel, parcours.pathLabel)
                      : '') +
                    (map.levels === 0 ? ` ${w.noWorkflow}` : '')
                  : done
                    ? w.endText(w.days(shortest)) +
                      (parcours.slaDays ? w.endSla(w.days(parcours.slaDays), shortest <= parcours.slaDays) : '') +
                      w.endReview
                    : hereText(here, w)}
            </p>
            {here.length > 1 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {here.map((item, i) => (
                  <span key={`${i}-${item.title}`} className="p" style={{ fontSize: 13 }}>
                    {item.branch ? <b style={{ color: 'var(--ink)' }}>{`${item.branch} : `}</b> : null}
                    {item.title || t.untitled}
                  </span>
                ))}
              </div>
            )}
            {done && (
              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  flexWrap: 'wrap',
                  marginTop: 6,
                }}>
                <button type="button" className="btn" onClick={restart}>
                  {w.again}
                </button>
                {parcours.choices.length > 1 && (
                  <button type="button" className="btn gh" onClick={other}>
                    {w.other}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className={phase >= 1 ? 'pform glass envoye' : 'pform glass'}>
            <div className="row-between">
              <div>
                <p className="k">{w.form}</p>
                <p className="h3">{w.filledBy}</p>
              </div>
              <span className={phase >= 1 ? 'chip o' : 'chip n'}>{phase >= 1 ? w.sent : w.inProgress}</span>
            </div>
            {parcours.fields.map((field, i) => {
              const used = field.chooses && phase === 1;
              const tag =
                field.chooses && phase >= 1 ? w.chooses : field.byCondition && phase === 0 ? w.byCondition : null;
              return (
                <div
                  key={`${phase === 0 ? 'typ' : 'ok'}-${field.n}`}
                  className={['pfr', phase === 0 && 'typ', field.byCondition && 'cond', used && 'used']
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    animationDelay: `${phase === 0 ? Math.min(i, 12) * 0.25 : 0}s`,
                  }}>
                  <span className="lb">{field.label}</span>
                  <span
                    className="vl"
                    style={{
                      animationDelay: `${phase === 0 ? Math.min(i, 12) * 0.25 : 0}s`,
                    }}>
                    {field.value}
                  </span>
                  {tag && <span className="tg">{tag}</span>}
                </div>
              );
            })}
            <div className={phase >= 1 ? 'psend ok' : 'psend'}>{phase >= 1 ? w.sent : w.sendButton}</div>
          </div>
        </div>

        <div className="card glass" style={{ padding: 22, gap: 8, minWidth: 0 }}>
          <div className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div>
              <p className="k">{w.workflow}</p>
              <p className="h3">
                {parcours.processName ? w.steps(parcours.processName, map.stepCount, paths?.count ?? 0) : w.noWorkflow}
              </p>
            </div>
            {parcours.slaDays ? <span className="chip n">{w.sla(w.days(parcours.slaDays))}</span> : null}
          </div>
          {map.nodes.length > 0 && (
            <div className="pmap-scroll" ref={scroller}>
              <div className="pmap">
                <MapNodes nodes={map.nodes} state={state} onLevel={(n) => go(n + 1)} w={w} untitled={t.untitled} />
              </div>
            </div>
          )}
          {map.nodes.length > 0 && (
            <div className="pm-legend">
              <span>
                <i className="pm-dia decision" />
                {w.legendDecision}
              </span>
              <span>
                <i className="pm-dia route" />
                {w.legendRoute}
              </span>
              <span>
                <i className="pm-dia parallel" />
                {w.legendParallel}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** La carte, une colonne : étapes, embranchements (branches côte à côte), renvois et fins. */
function MapNodes({
  nodes,
  state,
  onLevel,
  w,
  untitled,
}: {
  nodes: MapNode[];
  state: (level: number | null) => string;
  onLevel: (level: number) => void;
  w: ParcoursTexts;
  untitled: string;
}) {
  return (
    <div className="pm-col">
      {nodes.map((node, i) => {
        const line = i > 0 ? <span className="pm-v" /> : null;
        if (node.type === 'step') {
          return (
            <div key={node.id} className="pm-col">
              {line}
              <button type="button" className={`pm-st ${state(node.level)}`} onClick={() => onLevel(node.level)}>
                <span className="pm-n">{node.level}</span>
                <span className="pm-tx">
                  <span className="pm-tt">{node.title || untitled}</span>
                  {(node.actor || node.duration) && (
                    <span className="pm-who">
                      {[node.actor, node.duration ? w.days(node.duration) : null].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
              </button>
            </div>
          );
        }
        if (node.type === 'end') {
          return (
            <div key={node.id} className="pm-col">
              {line}
              <button type="button" className={`pm-end ${state(node.level)}`} onClick={() => onLevel(node.level)}>
                {w.endLabel(node.title)}
              </button>
            </div>
          );
        }
        if (node.type === 'goto') {
          return (
            <div key={`goto-${node.id}-${i}`} className="pm-col">
              {line}
              <span className={node.loop ? 'pm-goto loop' : 'pm-goto'}>
                {node.loop ? w.backTo(node.title || untitled) : w.goesTo(node.title || untitled)}
              </span>
            </div>
          );
        }
        const anyChosen = node.branches.some((branch) => branch.chosen);
        return (
          <div key={`fork-${node.id}`} className="pm-col">
            {line}
            <button
              type="button"
              className={`pm-head ${state(node.level)}`}
              disabled={node.level === null}
              onClick={() => node.level !== null && onLevel(node.level)}>
              <i className={`pm-dia ${node.kind}`} />
              {node.kind === 'decision' ? node.title || untitled : node.kind === 'route' ? w.route : w.parallel}
            </button>
            <div className={`pm-fork ${node.kind}`}>
              {node.branches.map((branch, b) => (
                <div key={`${node.id}-${b}`} className={anyChosen && !branch.chosen ? 'pm-br dim' : 'pm-br'}>
                  <span className={`pm-lbl ${labelClass(node.kind, branch.label)}`}>
                    {branch.label ?? (node.kind === 'parallel' ? w.branch(b + 1) : w.case(b + 1))}
                  </span>
                  {branch.nodes.length > 0 ? (
                    <MapNodes nodes={branch.nodes} state={state} onLevel={onLevel} w={w} untitled={untitled} />
                  ) : (
                    <span className="pm-goto">{w.direct}</span>
                  )}
                </div>
              ))}
            </div>
            {node.joined && (
              <span className="pm-join">
                {node.kind === 'parallel' ? w.joinAll : w.joinBranches(node.branches.length)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function labelClass(kind: ForkKind, label: string | null) {
  if (kind !== 'decision') return kind;
  const text = (label ?? '').trim().toLowerCase();
  if (/^(oui|yes)\b/.test(text)) return 'yes';
  if (/^(non|no)\b/.test(text)) return 'no';
  return 'decision';
}

type ParcoursTexts = ReturnType<typeof useT>['webParcours'];

/** Ce qui se passe au pas en cours de la lecture. */
function hereText(here: ReturnType<typeof stepsAtLevel>, w: ParcoursTexts): string {
  if (here.length > 1) return w.manyText;
  const item = here[0];
  if (!item) return '';
  if (item.kind === 'decision') return w.decisionText;
  if (item.kind === 'end') return w.endStepText;
  return (
    (item.branch ? w.inBranch(item.branch) : '') +
    w.taskText(item.actor) +
    (item.duration ? w.taskDelay(w.days(item.duration)) : '')
  );
}
