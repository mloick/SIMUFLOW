import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  buildParcoursMap,
  stepsAtLevel,
  type ForkKind,
  type MapNode,
} from "@/components/web/parcours-map";
import {
  firstRoute,
  onlyCase,
  shortTitle,
} from "@/components/web/parcours-line";
import {
  buildParcours,
  caseOfAnswer,
  elapsedDays,
  type ParcoursField,
} from "@/components/web/parcours-model";
import { useShownForm } from "@/data/form-store";
import { useT } from "@/i18n";
import { pathCount } from "@/simulation/runs";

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
  /** Le cas suivi : une sortie du premier aiguillage (« Quelle situation ? »), ou -1 pour tous. */
  const [caseIndex, setCaseIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  /** Les réponses changées dans le formulaire du parcours, et la dernière changée (pour l'allumer). */
  const [picked, setPicked] = useState<Record<number, string>>({});
  const [changed, setChanged] = useState<{
    n: number;
    linked: boolean;
    at: number;
  } | null>(null);
  const base = useMemo(
    () =>
      shown
        ? buildParcours(
            shown.form,
            shown.workflow,
            choice,
            w.sample,
            undefined,
            picked,
          )
        : null,
    [shown, choice, w.sample, picked],
  );
  const route = useMemo(
    () => (base?.process ? firstRoute(base.process) : null),
    [base],
  );
  const caseLabel =
    route && caseIndex >= 0
      ? route.links[Math.min(caseIndex, route.links.length - 1)]?.label
      : undefined;
  // Le formulaire d'exemple répond comme le cas suivi, quand une de ses questions propose ce cas.
  const parcours = useMemo(
    () =>
      shown && caseLabel
        ? buildParcours(
            shown.form,
            shown.workflow,
            choice,
            w.sample,
            caseLabel,
            picked,
          )
        : base,
    [shown, choice, w.sample, caseLabel, base, picked],
  );
  const stations = parcours?.stations ?? [];
  const answers = useMemo(
    () => parcours?.fields.map((field) => field.value) ?? [],
    [parcours],
  );
  const followed = useMemo(() => {
    const process = parcours?.process ?? null;
    if (!process || !route || caseIndex < 0) return process;
    const link = route.links[Math.min(caseIndex, route.links.length - 1)];
    return link ? onlyCase(process, route.step.id, link.id) : process;
  }, [parcours, route, caseIndex]);
  const map = useMemo(
    () =>
      followed
        ? buildParcoursMap(followed, answers)
        : { nodes: [], levels: 0, stepCount: 0 },
    [followed, answers],
  );
  // 0 : remplissage, 1 : envoi, puis un pas par niveau de la carte, et la fin.
  const last = map.levels + 2;

  // Une carte plus large que l'écran défile toute seule jusqu'à l'étape en cours (au milieu au départ).
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const on = box.querySelector<HTMLElement>(".on");
    if (!on) {
      box.scrollTo({ left: 0, top: 0, behavior: "smooth" });
      return;
    }
    const target = on.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    const left =
      box.scrollLeft +
      target.left +
      target.width / 2 -
      (frame.left + frame.width / 2);
    const top =
      box.scrollTop +
      target.top +
      target.height / 2 -
      (frame.top + frame.height / 2);
    box.scrollTo({ left, top, behavior: "smooth" });
  }, [phase, map]);

  // La lecture avance d'une étape à la fois, puis s'arrête à la fin.
  const playing = running && phase < last;
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(
      () => setPhase((current) => Math.min(last, current + 1)),
      STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [playing, phase, last]);

  if (!shown || !parcours) {
    return (
      <div
        className="view"
        style={{ display: "flex", flexDirection: "column", gap: 16 }}
      >
        <h1 className="h1">{w.title}</h1>
        <div className="card glass" style={{ maxWidth: 560, gap: 12 }}>
          <p className="p">{w.noForm}</p>
          <button
            type="button"
            className="btn"
            style={{ alignSelf: "flex-start" }}
            onClick={() => router.replace("/formulaires")}
          >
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
  const caseLabels = route ? route.links.map((link) => link.label ?? "") : [];
  /** Cette réponse choisit-elle le chemin (le workflow, ou un cas du premier aiguillage) ? */
  const drives = (field: ParcoursField) =>
    field.chooses ||
    field.options.some((option) => caseOfAnswer(caseLabels, option) >= 0);
  const withoutDrivers = (current: Record<number, string>) =>
    Object.fromEntries(
      Object.entries(current).filter(([n]) => {
        const field = parcours.fields.find((item) => item.n === Number(n));
        return !field || !drives(field);
      }),
    );
  const pickChoice = (index: number) => {
    setChoice(index);
    setCaseIndex(0);
    setPicked({});
    setChanged(null);
    restart();
  };
  const pickCase = (index: number) => {
    setCaseIndex(index);
    setPicked(withoutDrivers);
    setChanged(null);
    restart();
  };
  /** Une réponse changée dans le formulaire : le parcours suit, quand elle porte le nom d'un chemin ou d'un cas. */
  const pickAnswer = (field: ParcoursField, value: string) => {
    let linked = false;
    const next = { ...picked, [field.n]: value };
    if (field.chooses) {
      const index = parcours.choices.indexOf(value);
      if (index >= 0) {
        linked = true;
        setChoice(index);
        setCaseIndex(0);
        delete next[field.n];
      }
    } else {
      const index = caseOfAnswer(caseLabels, value);
      if (index >= 0) {
        linked = true;
        setCaseIndex(index);
        delete next[field.n];
      }
    }
    setPicked(next);
    setChanged((previous) => ({ n: field.n, linked, at: (previous?.at ?? 0) + 1 }));
    // Le parcours repart de l'envoi de la demande, sans rejouer la saisie.
    setPhase(1);
    setRunning(true);
  };
  const anyDriver = parcours.fields.some(drives);
  const linkable =
    parcours.choices.length > 1 || (route?.links.length ?? 0) > 1;
  const zoomTo = (next: number) =>
    setZoom(Math.min(2, Math.max(0.3, Math.round(next * 20) / 20)));
  const fitAll = () => {
    const box = scroller.current;
    const inner = box?.firstElementChild as HTMLElement | null;
    if (!box || !inner) return;
    zoomTo(Math.min(1, (box.clientWidth - 24) / (inner.scrollWidth / zoom)));
  };

  const level = phase - 1;
  const done = phase >= last && map.levels > 0;
  const formName = shown.form.name ?? t.form.unnamed;
  const conditional = parcours.fields.find((field) => field.byCondition);
  const chooser = parcours.fields.find((field) => field.chooses);
  const here = phase >= 2 && !done ? stepsAtLevel(map.nodes, level) : [];
  const shortest = elapsedDays(stations, stations.length);
  const paths = followed ? pathCount(followed) : null;
  const state = (nodeLevel: number | null): string =>
    nodeLevel === null
      ? ""
      : done || nodeLevel < level
        ? "done"
        : nodeLevel === level
          ? "on"
          : "todo";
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
    <div
      className="view"
      style={{ display: "flex", flexDirection: "column", gap: 16 }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <p className="k">{w.kicker(formName, parcours.processName)}</p>
          <h1 className="h1" style={{ marginTop: 6 }}>
            {w.title}
          </h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn gh sm" onClick={restart}>
            {w.restart}
          </button>
          <button
            type="button"
            className="btn gh sm"
            disabled={phase === 0}
            onClick={() => go(phase - 1)}
          >
            {w.previous}
          </button>
          <button
            type="button"
            className="btn sm"
            style={{ minWidth: 120 }}
            onClick={toggle}
          >
            {playing ? w.pause : phase >= last ? w.replay : w.play}
          </button>
          <button
            type="button"
            className="btn gh sm"
            disabled={phase >= last}
            onClick={() => go(phase + 1)}
          >
            {w.next}
          </button>
        </div>
      </div>

      {(parcours.choices.length > 1 || route) && (
        <div className="card glass" style={{ padding: 18, gap: 10 }}>
          {parcours.choices.length > 1 && (
            <>
              <p className="k">{parcours.chooserLabel ?? w.pickCase}</p>
              <div className="pl-chips">
                {parcours.choices.map((label, index) => (
                  <button
                    key={label}
                    type="button"
                    className={
                      index === parcours.choice ? "chip-btn on" : "chip-btn"
                    }
                    aria-pressed={index === parcours.choice}
                    onClick={() => pickChoice(index)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
          {route && (
            <>
              <p className="k">{route.step.title || w.pickCase}</p>
              <div className="pl-chips">
                {route.links.map((link, index) => (
                  <button
                    key={link.id}
                    type="button"
                    className={index === caseIndex ? "chip-btn on" : "chip-btn"}
                    aria-pressed={index === caseIndex}
                    onClick={() => pickCase(index)}
                  >
                    {link.label || w.case(index + 1)}
                  </button>
                ))}
                <button
                  type="button"
                  className={caseIndex < 0 ? "chip-btn on" : "chip-btn"}
                  aria-pressed={caseIndex < 0}
                  onClick={() => pickCase(-1)}
                >
                  {w.allCases}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <div className="card glass" style={{ padding: 22, gap: 8, minWidth: 0 }}>
        <div className="row-between" style={{ gap: 10, flexWrap: "wrap" }}>
          <div>
            <p className="k">{w.workflow}</p>
            <p className="h3">
              {parcours.processName
                ? w.steps(
                    parcours.processName,
                    map.stepCount,
                    paths?.count ?? 0,
                  )
                : w.noWorkflow}
            </p>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {parcours.slaDays ? (
              <span className="chip n">{w.sla(w.days(parcours.slaDays))}</span>
            ) : null}
            <button
              type="button"
              className="chip-btn"
              aria-label="Zoom −"
              onClick={() => zoomTo(zoom / 1.25)}
            >
              −
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => zoomTo(1)}
            >
              {Math.round(zoom * 100)} %
            </button>
            <button
              type="button"
              className="chip-btn"
              aria-label="Zoom +"
              onClick={() => zoomTo(zoom * 1.25)}
            >
              +
            </button>
            <button type="button" className="chip-btn" onClick={fitAll}>
              {w.zoomFit}
            </button>
          </div>
        </div>
        {map.nodes.length > 0 && (
          <div
            className="pl-scroll"
            ref={scroller}
            onWheel={(event) => {
              if (!event.ctrlKey && !event.metaKey) return;
              event.preventDefault();
              zoomTo(zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1));
            }}
            onMouseDown={(event) => {
              const box = scroller.current;
              if (!box || (event.target as HTMLElement).closest("button"))
                return;
              drag.current = {
                x: event.clientX,
                y: event.clientY,
                left: box.scrollLeft,
                top: box.scrollTop,
              };
            }}
            onMouseMove={(event) => {
              const box = scroller.current;
              if (!drag.current || !box) return;
              box.scrollLeft =
                drag.current.left - (event.clientX - drag.current.x);
              box.scrollTop =
                drag.current.top - (event.clientY - drag.current.y);
            }}
            onMouseUp={() => (drag.current = null)}
            onMouseLeave={() => (drag.current = null)}
          >
            <div className="pl-line" style={{ zoom }}>
              <span className={`pl-start ${phase >= 1 ? "done" : "on"}`}>
                <i />
                <b>{w.startLabel}</b>
              </span>
              <span className={phase >= 2 ? "pl-con done" : "pl-con"} />
              <LineNodes
                nodes={map.nodes}
                state={state}
                onLevel={(n) => go(n + 1)}
                w={w}
                untitled={t.untitled}
              />
            </div>
          </div>
        )}
        {map.nodes.length > 0 && (
          <p className="p" style={{ fontSize: 12 }}>
            {w.lineHint}
          </p>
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

      <div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
            gap: 16,
            alignItems: "start",
          }}
        >
          <div
            className={done ? "glass pnow fin" : "glass pnow"}
            key={`now-${phase}`}
          >
            <p className="k">{w.stepOf(phase + 1, last + 1)}</p>
            <p className="h2">{phaseTitle}</p>
            <p className="p" style={{ color: "var(--ink)" }}>
              {phase === 0
                ? w.fillText +
                  (conditional ? w.fillCondition(conditional.label) : "")
                : phase === 1
                  ? w.sendText +
                    (chooser &&
                    !(changed && !changed.linked && changed.n === chooser.n) &&
                    parcours.chooserLabel &&
                    parcours.pathLabel
                      ? w.sendChooses(
                          chooser.value,
                          parcours.chooserLabel,
                          parcours.pathLabel,
                        )
                      : "") +
                    (map.levels === 0 ? ` ${w.noWorkflow}` : "")
                  : done
                    ? w.endText(w.days(shortest)) +
                      (parcours.slaDays
                        ? w.endSla(
                            w.days(parcours.slaDays),
                            shortest <= parcours.slaDays,
                          )
                        : "") +
                      w.endReview
                    : hereText(here, w)}
            </p>
            {here.length > 1 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {here.map((item, i) => (
                  <span
                    key={`${i}-${item.title}`}
                    className="p"
                    style={{ fontSize: 13 }}
                  >
                    {item.branch ? (
                      <b
                        style={{ color: "var(--ink)" }}
                      >{`${item.branch} : `}</b>
                    ) : null}
                    {item.title || t.untitled}
                  </span>
                ))}
              </div>
            )}
            {done && (
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                  marginTop: 6,
                }}
              >
                <button type="button" className="btn" onClick={restart}>
                  {w.again}
                </button>
              </div>
            )}
          </div>

          <div className={phase >= 1 ? "pform glass envoye" : "pform glass"}>
            <div className="row-between">
              <div>
                <p className="k">{w.form}</p>
                <p className="h3">{w.filledBy}</p>
              </div>
              <span className={phase >= 1 ? "chip o" : "chip n"}>
                {phase >= 1 ? w.sent : w.inProgress}
              </span>
            </div>
            {linkable && !anyDriver && (
              <p className="pwarn">{w.notLinkedForm}</p>
            )}
            {parcours.fields.map((field, i) => {
              const isDriver = drives(field);
              const used =
                (field.chooses || (isDriver && changed?.n === field.n)) &&
                phase === 1;
              const justChanged = changed?.n === field.n;
              const tag = justChanged
                ? changed.linked
                  ? w.followsAnswer
                  : isDriver || field.options.length === 0
                    ? w.notLinked
                    : w.notOnPath
                : (field.chooses || isDriver) && phase >= 1
                  ? w.chooses
                  : field.byCondition && phase === 0
                    ? w.byCondition
                    : null;
              const warn =
                justChanged && !changed.linked && (isDriver || !anyDriver);
              return (
                <div
                  key={`${phase === 0 ? "typ" : "ok"}-${field.n}-${justChanged ? changed.at : 0}`}
                  className={[
                    "pfr",
                    phase === 0 && "typ",
                    field.byCondition && "cond",
                    used && "used",
                    justChanged && "chg",
                    warn && "warn",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  style={{
                    animationDelay: `${phase === 0 ? Math.min(i, 12) * 0.25 : 0}s`,
                  }}
                >
                  <span className="lb">{field.label}</span>
                  <span
                    className="vl"
                    style={{
                      animationDelay: `${phase === 0 ? Math.min(i, 12) * 0.25 : 0}s`,
                    }}
                  >
                    {field.options.length > 1 ? (
                      <select
                        className="psel"
                        value={field.value}
                        aria-label={field.label}
                        onChange={(event) =>
                          pickAnswer(field, event.target.value)
                        }
                      >
                        {field.options.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : (
                      field.value
                    )}
                  </span>
                  {tag && <span className={warn ? "tg bad" : "tg"}>{tag}</span>}
                </div>
              );
            })}
            <div className={phase >= 1 ? "psend ok" : "psend"}>
              {phase >= 1 ? w.sent : w.sendButton}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Le parcours en ligne, de gauche à droite : étapes, embranchements (branches l'une sous l'autre), renvois et fins. */
function LineNodes({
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
    <div className="pl-row">
      {nodes.map((node, i) => {
        const before =
          i > 0 ? <span className={`pl-con ${conState(node, state)}`} /> : null;
        if (node.type === "step") {
          const who = [node.actor, node.duration ? w.days(node.duration) : null]
            .filter(Boolean)
            .join(" · ");
          return (
            <div key={node.id} className="pl-row">
              {before}
              <button
                type="button"
                className={`pl-st ${state(node.level)}`}
                title={node.title}
                onClick={() => onLevel(node.level)}
              >
                <b>{shortTitle(node.title) || untitled}</b>
                {who && <small>{who}</small>}
              </button>
            </div>
          );
        }
        if (node.type === "end") {
          return (
            <div key={node.id} className="pl-row">
              {before}
              <button
                type="button"
                className={`pl-end ${state(node.level)}`}
                title={node.title}
                onClick={() => onLevel(node.level)}
              >
                <i />
                <b>{shortTitle(node.title) || w.endLabel("")}</b>
              </button>
            </div>
          );
        }
        if (node.type === "goto") {
          return (
            <div key={`goto-${node.id}-${i}`} className="pl-row">
              {before}
              <span
                className={node.loop ? "pl-goto loop" : "pl-goto"}
                title={node.title}
              >
                {node.loop
                  ? w.backTo(shortTitle(node.title) || untitled)
                  : w.goesTo(shortTitle(node.title) || untitled)}
              </span>
            </div>
          );
        }
        return (
          <div key={`fork-${node.id}`} className="pl-row">
            {before}
            <button
              type="button"
              className={`pl-head ${node.kind} ${state(node.level)}`}
              title={node.title}
              disabled={node.level === null}
              onClick={() => node.level !== null && onLevel(node.level)}
            >
              <i>{node.kind === "parallel" ? <em>+</em> : null}</i>
              <span>
                {node.kind === "decision"
                  ? shortTitle(node.title, 26) || untitled
                  : node.kind === "route"
                    ? w.route
                    : w.parallel}
              </span>
            </button>
            <div
              className={`pl-fork ${node.kind}${node.joined ? " joined" : ""}`}
            >
              {node.branches.map((branch, b) => (
                <div key={`${node.id}-${b}`} className="pl-br">
                  <span
                    className={`pl-lbl ${labelClass(node.kind, branch.label)}`}
                  >
                    {branch.label ??
                      (node.kind === "parallel"
                        ? w.branch(b + 1)
                        : w.case(b + 1))}
                  </span>
                  {branch.nodes.length > 0 ? (
                    <LineNodes
                      nodes={branch.nodes}
                      state={state}
                      onLevel={onLevel}
                      w={w}
                      untitled={untitled}
                    />
                  ) : (
                    <span className="pl-goto">{w.direct}</span>
                  )}
                  <span className="pl-fill" />
                </div>
              ))}
            </div>
            {node.joined && (
              <span
                className="pl-join"
                title={
                  node.kind === "parallel"
                    ? w.joinAll
                    : w.joinBranches(node.branches.length)
                }
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Le trait qui mène à une étape se remplit quand la lecture l'atteint. */
function conState(
  node: MapNode,
  state: (level: number | null) => string,
): string {
  const level =
    node.type === "step" || node.type === "end"
      ? node.level
      : node.type === "fork"
        ? node.level
        : null;
  const value = state(level);
  return value === "done" || value === "on" ? "done" : "";
}

function labelClass(kind: ForkKind, label: string | null) {
  if (kind !== "decision") return kind;
  const text = (label ?? "").trim().toLowerCase();
  if (/^(oui|yes)\b/.test(text)) return "yes";
  if (/^(non|no)\b/.test(text)) return "no";
  return "decision";
}

type ParcoursTexts = ReturnType<typeof useT>["webParcours"];

/** Ce qui se passe au pas en cours de la lecture. */
function hereText(
  here: ReturnType<typeof stepsAtLevel>,
  w: ParcoursTexts,
): string {
  if (here.length > 1) return w.manyText;
  const item = here[0];
  if (!item) return "";
  if (item.kind === "decision") return w.decisionText;
  if (item.kind === "end") return w.endStepText;
  return (
    (item.branch ? w.inBranch(item.branch) : "") +
    w.taskText(item.actor) +
    (item.duration ? w.taskDelay(w.days(item.duration)) : "")
  );
}
