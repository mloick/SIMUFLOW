import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

import type { ViewLinkView } from '@/backend/view-links';
import { FormField } from '@/components/form-field';
import { Simulator } from '@/components/simulator';
import { nextProcess } from '@/components/view-link-screen';
import type { LinkedWorkflow } from '@/data/form-store';
import type { Process } from '@/domain';
import { useT } from '@/i18n';
import {
  answerSummary,
  checkAnswers,
  situationName,
  situationToProcess,
  visibleQuestions,
  type FormAnswer,
  type FormAnswers,
  type FormTemplate,
} from '@/import/tableau';

/**
 * Page d'un lien de consultation, version web sur grand écran (vue « voir »
 * de la maquette, style Océan) : un bandeau « Consultation sans compte »
 * (qui a partagé, lecture seule, jusqu'à quand), le titre, puis le formulaire
 * à essayer et le workflow côte à côte. « Envoyer » vérifie les réponses
 * comme dans l'app ; le workflow qui suit (ou celui choisi) se simule ensuite.
 * Rien n'est envoyé ni enregistré. Importé seulement par
 * `src/app/voir/[token].web.tsx`.
 */

export type WorkflowRow = { key: string; title: string; detail: string; process: Process | null };

/** Les lignes de la carte « Son workflow » : les situations, ou les étapes du process (sans départ ni fin). */
export function workflowRows(workflow: LinkedWorkflow, days: (n: number) => string): WorkflowRow[] {
  if (workflow.kind === 'situations') {
    return workflow.situations.map((situation, index) => ({
      key: `s${index}`,
      title: situationName(situation),
      detail: [situation.owner, situation.slaDays ? days(situation.slaDays) : null].filter(Boolean).join(' · '),
      process: situationToProcess(situation, `lien-situation-${index + 1}`),
    }));
  }
  const { process } = workflow;
  const titles = new Map(process.steps.map((step) => [step.id, step.title]));
  return process.steps
    .filter((step) => step.kind !== 'start' && step.kind !== 'end')
    .map((step) => {
      const branches =
        step.kind === 'decision'
          ? process.links
              .filter((link) => link.from === step.id)
              .map((link) =>
                link.label ? `${link.label} → ${titles.get(link.to) ?? ''}` : (titles.get(link.to) ?? ''),
              )
          : [];
      return {
        key: step.id,
        title: step.title,
        detail: [step.actor, step.duration ? days(step.duration) : null, ...branches].filter(Boolean).join(' · '),
        process: null,
      };
    });
}

export function OceanViewLink({ view }: { view: ViewLinkView }) {
  const t = useT();
  const v = t.viewLink;
  const w = t.webView;
  const dark = useColorScheme() === 'dark';
  const [process, setProcess] = useState<Process | null>(null);
  const until = v.until(new Date(view.expiresAt));

  return (
    <div className={`sfw${dark ? ' dark' : ''}`}>
      <div className="sea" />
      <div className="blob b1" />
      <div className="blob b2" />
      <div className="blob b3" />
      <div className="grain" />
      <div className="view-page">
        <div
          className="card glass"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: '14px 18px' }}>
          <span className="chip n">{w.badge}</span>
          <span className="p" style={{ flex: 1, minWidth: 0 }}>
            {`${v.from(view.ownerName)} · ${w.readOnly} · ${until.charAt(0).toLowerCase()}${until.slice(1)}`}
          </span>
          <button type="button" className="btn sm" onClick={() => router.replace('/')}>
            {v.openApp}
          </button>
        </div>
        <h1 className="h1">{view.title}</h1>
        {view.note && (
          <div className="card glass" style={{ gap: 6 }}>
            <p className="k">{v.noteTitle}</p>
            <p className="p" style={{ color: 'var(--ink)' }}>
              {view.note}
            </p>
          </div>
        )}
        {process ? (
          <SimulationCard view={view} process={process} onBack={() => setProcess(null)} />
        ) : (
          <div
            className="view"
            style={{
              display: 'grid',
              gridTemplateColumns: view.form && view.workflow ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 760px)',
              gap: 20,
              alignItems: 'start',
            }}>
            {view.form && <FormCard view={view} form={view.form} onSimulate={setProcess} />}
            {view.workflow && <WorkflowCard view={view} workflow={view.workflow} onSimulate={setProcess} />}
          </div>
        )}
      </div>
    </div>
  );
}

/** Le formulaire à essayer : mêmes règles que l'écran Formulaire de l'app, sans rien garder. */
function FormCard({
  view,
  form,
  onSimulate,
}: {
  view: ViewLinkView;
  form: FormTemplate;
  onSimulate: (process: Process) => void;
}) {
  const t = useT();
  const v = t.viewLink;
  const f = t.form;
  const [answers, setAnswers] = useState<FormAnswers>({});
  const [attempted, setAttempted] = useState(false);
  const [sent, setSent] = useState(false);
  const shown = useMemo(() => visibleQuestions(form.questions, answers), [form, answers]);
  const problems = useMemo(
    () => (attempted ? checkAnswers(form.questions, answers, t) : new Map<number, string>()),
    [form, answers, attempted, t],
  );
  const answer = (n: number, value: FormAnswer) => setAnswers((current) => ({ ...current, [n]: value }));
  const send = () => {
    setAttempted(true);
    if (checkAnswers(form.questions, answers).size === 0) setSent(true);
  };
  const restart = () => {
    setAnswers({});
    setAttempted(false);
    setSent(false);
  };

  if (sent) {
    const lines = answerSummary(form.questions, answers);
    const next = nextProcess(form, view.workflow, answers);
    return (
      <div className="card glass refl" style={{ gap: 12 }}>
        <span className="chip o" style={{ alignSelf: 'flex-start' }}>
          {v.sentTitle}
        </span>
        <p className="p">{v.sentText}</p>
        <div className="white-card" style={{ display: 'flex', flexDirection: 'column' }}>
          {lines.length === 0 && <p className="p">{f.noAnswer}</p>}
          {lines.map((line) => (
            <div className="lg" key={line.n} style={{ gridTemplateColumns: '40% 1fr' }}>
              <span className="p" style={{ fontSize: 13 }}>
                {line.label}
              </span>
              <span className="p" style={{ color: 'var(--ink)' }}>
                {line.answer}
              </span>
            </div>
          ))}
        </div>
        {view.workflow &&
          (next ? (
            <button type="button" className="btn" onClick={() => onSimulate(next)}>
              {`${v.seeWorkflow} · ${next.name}`}
            </button>
          ) : (
            <p className="p" style={{ color: 'var(--warn)' }}>
              {v.noWorkflowFor}
            </p>
          ))}
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn gh sm" onClick={() => setSent(false)}>
            {f.editAnswers}
          </button>
          <button type="button" className="btn gh sm" onClick={restart}>
            {v.tryAgain}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card glass refl" style={{ gap: 10 }}>
      <p className="k">{t.webView.form(form.questions.length)}</p>
      {form.description && <p className="p">{form.description}</p>}
      {shown.map((question) => (
        <div
          key={question.n}
          className="view-field"
          style={question.partOf !== undefined ? { marginLeft: 16 } : undefined}>
          <FormField
            question={question}
            questions={form.questions}
            value={answers[question.n]}
            onChange={(value) => answer(question.n, value)}
            error={problems.get(question.n)}
          />
        </div>
      ))}
      {problems.size > 0 && (
        <p className="p" style={{ color: 'var(--warn)', textAlign: 'center' }} aria-live="polite">
          {f.toFix(t.format.count(problems.size, f.answer))}
        </p>
      )}
      {form.questions.length > 0 && (
        <button type="button" className="btn" onClick={send}>
          {f.send}
        </button>
      )}
    </div>
  );
}

/** Le workflow : les situations (une à simuler) ou les étapes du process, avec qui et en combien de temps. */
function WorkflowCard({
  view,
  workflow,
  onSimulate,
}: {
  view: ViewLinkView;
  workflow: LinkedWorkflow;
  onSimulate: (process: Process) => void;
}) {
  const t = useT();
  const w = t.webView;
  const rows = workflowRows(workflow, w.days);
  // Avec un formulaire, ce sont les réponses qui choisissent le chemin ; sans, on choisit ici.
  const choose = !view.form;
  return (
    <div className="card glass" style={{ gap: 6, position: 'sticky', top: 0 }}>
      <p className="k">{workflow.kind === 'situations' ? w.situations(rows.length) : w.steps(rows.length)}</p>
      {rows.map((row, index) => (
        <div key={row.key} className="row-between" style={{ gap: 12, padding: '6px 0' }}>
          <div style={{ minWidth: 0 }}>
            <p className="h3">{`${index + 1} · ${row.title}`}</p>
            {row.detail && <p className="p">{row.detail}</p>}
          </div>
          {choose && row.process && (
            <button type="button" className="btn gh sm" onClick={() => onSimulate(row.process!)}>
              {w.simulateOne}
            </button>
          )}
        </div>
      ))}
      {choose && workflow.kind === 'process' && (
        <button type="button" className="btn" style={{ marginTop: 8 }} onClick={() => onSimulate(workflow.process)}>
          {w.simulate}
        </button>
      )}
      {!choose && (
        <p className="p" style={{ fontSize: 13, marginTop: 6 }}>
          {w.afterSend}
        </p>
      )}
    </div>
  );
}

/** Le workflow simulé, avec le guide de lecture à gauche. */
function SimulationCard({ view, process, onBack }: { view: ViewLinkView; process: Process; onBack: () => void }) {
  const t = useT();
  const v = t.viewLink;
  return (
    <div className="view" style={{ display: 'grid', gridTemplateColumns: '300px minmax(0, 1fr)', gap: 20 }}>
      <div className="card glass" style={{ gap: 12, alignSelf: 'start' }}>
        <p className="k">{t.webView.simulation}</p>
        <p className="h3">{process.name}</p>
        <p className="k" style={{ marginTop: 6 }}>
          {v.guideTitle}
        </p>
        {v.guide.workflow.map((step, index) => (
          <div key={step} style={{ display: 'flex', gap: 10 }}>
            <span className="chip n" style={{ flex: 'none' }}>
              {index + 1}
            </span>
            <span className="p" style={{ fontSize: 13 }}>
              {step}
            </span>
          </div>
        ))}
        <button type="button" className="btn gh sm" style={{ alignSelf: 'flex-start' }} onClick={onBack}>
          {view.form ? v.backToForm : t.webView.back}
        </button>
      </div>
      <div
        className="white-card"
        style={{ height: 'calc(100vh - 230px)', minHeight: 480, display: 'flex', padding: 0 }}>
        <Simulator process={process} exportable={false} />
      </div>
    </div>
  );
}
