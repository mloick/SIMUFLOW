import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { buildParcours, elapsedDays, type ParcoursStation } from '@/components/web/parcours-model';
import { useShownForm } from '@/data/form-store';
import { useT } from '@/i18n';

/**
 * « Parcours complet » d'une demande, version web dans le cadre Océan (vue
 * « parcours » de la maquette) : le formulaire affiché, rempli avec des
 * réponses d'exemple, devient une demande qui parcourt les étapes de son
 * workflow, une à une (Lecture / Pause, Précédent, Suivant, ou un clic sur une
 * étape). Les données viennent du formulaire et du workflow liés
 * (`buildParcours`) : rien n'est enregistré. Importé seulement par
 * `src/app/parcours.web.tsx`.
 */

/** Temps passé sur chaque étape pendant la lecture, en millisecondes. */
const STEP_MS = 2400;

/** Position (en %) de la station `i` sur `count` le long de la piste. */
export function stationX(i: number, count: number): number {
  return count <= 1 ? 50 : 8 + (i * 84) / (count - 1);
}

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
  const last = stations.length + 1;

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

  const labels = [w.fill, w.send, ...stations.map((station) => station.title)];
  const current = phase - 2;
  const done = phase >= last && stations.length > 0;
  const formName = shown.form.name ?? t.form.unnamed;
  const elapsed = elapsedDays(stations, Math.max(0, current + 1));
  const tokenX = stationX(Math.max(0, Math.min(current, stations.length - 1)), stations.length);
  const conditional = parcours.fields.find((field) => field.byCondition);
  const chooser = parcours.fields.find((field) => field.chooses);

  return (
    <div className="view" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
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

      <div className="card glass" style={{ padding: '14px 18px', overflowX: 'auto' }}>
        <div style={{ position: 'relative', display: 'flex' }}>
          <div
            style={{
              position: 'absolute',
              left: '7%',
              right: '7%',
              top: 7,
              height: 3,
              borderRadius: 2,
              background: 'rgba(11,37,64,.1)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: '7%',
              top: 7,
              height: 3,
              borderRadius: 2,
              background: 'linear-gradient(90deg,#14a88c,#0077bb)',
              width: `${labels.length > 1 ? (phase / (labels.length - 1)) * 86 : 0}%`,
              transition: 'width .9s cubic-bezier(.5,0,.2,1)',
            }}
          />
          {labels.map((label, i) => (
            <button
              key={`${i}-${label}`}
              type="button"
              className={i < phase ? 'pst done' : i === phase ? 'pst on' : 'pst'}
              aria-current={i === phase ? 'step' : undefined}
              onClick={() => go(i)}>
              <i />
              <span className="pst-label">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '340px minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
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
                style={{ animationDelay: `${phase === 0 ? Math.min(i, 12) * 0.25 : 0}s` }}>
                <span className="lb">{field.label}</span>
                <span className="vl" style={{ animationDelay: `${phase === 0 ? Math.min(i, 12) * 0.25 : 0}s` }}>
                  {field.value}
                </span>
                {tag && <span className="tg">{tag}</span>}
              </div>
            );
          })}
          <div className={phase >= 1 ? 'psend ok' : 'psend'}>{phase >= 1 ? w.sent : w.sendButton}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
          <div className="card glass" style={{ padding: 22, gap: 8 }}>
            <div className="row-between" style={{ gap: 10 }}>
              <div>
                <p className="k">{w.workflow}</p>
                <p className="h3">
                  {parcours.processName ? w.steps(parcours.processName, stations.length) : w.noWorkflow}
                </p>
              </div>
              {stations.length > 0 && (
                <span className="chip n">{`${w.elapsed} : ${phase < 2 ? w.notStarted : w.days(elapsed)}`}</span>
              )}
            </div>
            {stations.length > 0 && (
              <div
                className="trk"
                style={{ overflowX: 'auto', minWidth: stations.length > 6 ? stations.length * 110 : undefined }}>
                <div
                  style={{
                    position: 'absolute',
                    left: '8%',
                    right: '8%',
                    top: 69,
                    height: 4,
                    borderRadius: 2,
                    background: 'rgba(11,37,64,.1)',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    left: '8%',
                    top: 69,
                    height: 4,
                    borderRadius: 2,
                    background: 'linear-gradient(90deg,#14a88c,#0077bb)',
                    width: `${phase < 2 ? 0 : Math.max(0, tokenX - 8)}%`,
                    transition: 'width 1s cubic-bezier(.5,0,.2,1)',
                  }}
                />
                {stations.map((station, i) => (
                  <div
                    key={station.id}
                    className={done || i < current ? 'stn done' : i === current ? 'stn on' : 'stn todo'}
                    style={{
                      left: `${stationX(i, stations.length)}%`,
                      width: `${Math.min(16, 92 / stations.length)}%`,
                    }}>
                    <span className="dot" />
                    <span className="nm">{station.title}</span>
                    <span className="wh">{stationWho(station, w.days)}</span>
                  </div>
                ))}
                <div
                  className={['ctok', phase < 2 && 'off', done && 'ok'].filter(Boolean).join(' ')}
                  style={{ left: `${tokenX}%` }}>
                  {done ? w.closedToken : w.caseToken}
                </div>
              </div>
            )}
          </div>

          <div className={done ? 'glass pnow fin' : 'glass pnow'} key={`now-${phase}`}>
            <p className="k">{w.stepOf(phase + 1, last + 1, labels[phase] ?? '')}</p>
            <p className="h2">{nowTitle(phase, stations, done, w)}</p>
            <p className="p" style={{ color: 'var(--ink)' }}>
              {phase === 0
                ? w.fillText + (conditional ? w.fillCondition(conditional.label) : '')
                : phase === 1
                  ? w.sendText +
                    (chooser && parcours.chooserLabel && parcours.pathLabel
                      ? w.sendChooses(chooser.value, parcours.chooserLabel, parcours.pathLabel)
                      : '') +
                    (stations.length === 0 ? ` ${w.noWorkflow}` : '')
                  : done
                    ? w.endText(w.days(elapsedDays(stations, stations.length))) +
                      (parcours.slaDays
                        ? w.endSla(w.days(parcours.slaDays), elapsedDays(stations, stations.length) <= parcours.slaDays)
                        : '') +
                      w.endReview
                    : stationText(stations[current], w)}
            </p>
            {phase === 1 && chooser && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="p" style={{ fontSize: 13 }}>
                  {w.used}
                </span>
                <span className="chip o">{chooser.label}</span>
              </div>
            )}
            {done && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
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

          <div className="card glass" style={{ gap: 0 }}>
            <p className="k" style={{ marginBottom: 6 }}>
              {w.log}
            </p>
            {phase === 0 ? (
              <p className="p" style={{ padding: '8px 0' }}>
                {w.logEmpty}
              </p>
            ) : (
              [
                { key: 'sent', when: w.send, what: w.logSent, who: w.logRequester },
                ...stations.slice(0, Math.max(0, done ? stations.length : current + 1)).map((station, i) => ({
                  key: station.id,
                  when: w.logStep(i + 1),
                  what: w.logDone(station.title, station.branch),
                  who: station.actor,
                })),
              ]
                .reverse()
                .map((line) => (
                  <div className="lg" key={line.key}>
                    <span className="k" style={{ letterSpacing: '.02em' }}>
                      {line.when}
                    </span>
                    <span className="p" style={{ color: 'var(--ink)' }}>
                      {line.what}
                      {line.who && <span style={{ color: 'var(--ink2)' }}> · {line.who}</span>}
                    </span>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

type ParcoursTexts = ReturnType<typeof useT>['webParcours'];

/** Sous le nom d'une étape : qui, et le délai prévu ; après une décision, la branche prise. */
function stationWho(station: ParcoursStation, days: (n: number) => string): string {
  if (station.kind === 'decision') return station.branch ?? '';
  return [station.actor, station.duration ? days(station.duration) : null].filter(Boolean).join(' · ');
}

function nowTitle(phase: number, stations: ParcoursStation[], done: boolean, w: ParcoursTexts): string {
  if (phase === 0) return w.fillTitle;
  if (phase === 1) return w.sendTitle;
  if (done) return w.endTitle;
  const station = stations[phase - 2];
  if (!station) return '';
  return station.kind === 'decision' && station.branch ? `${station.title} ${station.branch}` : station.title;
}

function stationText(station: ParcoursStation | undefined, w: ParcoursTexts): string {
  if (!station) return '';
  if (station.kind === 'decision') return w.decisionText(station.branch);
  return w.taskText(station.actor) + (station.duration ? w.taskDelay(w.days(station.duration)) : '');
}
