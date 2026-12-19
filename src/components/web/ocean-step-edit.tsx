import {
  actorsOf,
  addBranch,
  addStepAfter,
  makeSimpleStep,
  makeYesNo,
  removeStep,
  renameLink,
  retargetLink,
  updateStep,
  type Process,
  type Step,
} from '@/domain';
import { useT } from '@/i18n';

/**
 * Les réglages d'une étape, version web, partagés par la carte « Étape
 * choisie » de la simulation et par l'éditeur de process. Chaque changement
 * agit sur l'étape elle-même et passe par les fonctions du domaine de
 * l'éditeur (`updateStep`, `makeYesNo`, `removeStep`…) : `onApply` reçoit le
 * nouveau process, et l'étape à choisir ensuite quand elle change (étape
 * ajoutée, étape supprimée).
 */
export type StepApply = (next: Process, select?: string | null) => void;

/** Un texte s'enregistre à la sortie du champ ou sur Entrée, pas à chaque lettre. */
const onEnter = (event: { key: string; currentTarget: HTMLInputElement }) => {
  if (event.key === 'Enter') event.currentTarget.blur();
};

/** Nom, qui, délai. */
export function StepFields({ process, step, onApply }: { process: Process; step: Step; onApply: StepApply }) {
  const w = useT().webProcess;
  const actors = actorsOf(process);
  return (
    <>
      <div className="fld">
        <label htmlFor={`sp-title-${step.id}`}>{w.stepName}</label>
        <input
          id={`sp-title-${step.id}`}
          defaultValue={step.title}
          onBlur={(event) => onApply(updateStep(process, step.id, { title: event.currentTarget.value }))}
          onKeyDown={onEnter}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 96px', gap: 10 }}>
        <div className="fld">
          <label htmlFor={`sp-actor-${step.id}`}>{w.who}</label>
          <input
            id={`sp-actor-${step.id}`}
            list="sp-actors"
            defaultValue={step.actor ?? ''}
            onBlur={(event) => onApply(updateStep(process, step.id, { actor: event.currentTarget.value }))}
            onKeyDown={onEnter}
          />
          <datalist id="sp-actors">
            {actors.map((actor) => (
              <option key={actor} value={actor} />
            ))}
          </datalist>
        </div>
        <div className="fld">
          <label htmlFor={`sp-delay-${step.id}`}>{w.delay}</label>
          <input
            id={`sp-delay-${step.id}`}
            type="number"
            min={0}
            defaultValue={step.duration ?? ''}
            onBlur={(event) => {
              const value = event.currentTarget.value.trim();
              onApply(updateStep(process, step.id, { duration: value === '' ? null : Number(value) }));
            }}
            onKeyDown={onEnter}
          />
        </div>
      </div>
    </>
  );
}

/** « Cette étape est » : une étape, ou une décision Oui / Non (l'étape elle-même devient la question). */
export function StepKindChoice({ process, step, onApply }: { process: Process; step: Step; onApply: StepApply }) {
  const w = useT().webProcess;
  if (step.kind === 'start' || step.kind === 'end' || step.kind === 'parallel') return null;
  const decision = step.kind === 'decision';
  return (
    <>
      <p className="k">{w.stepIs}</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }} role="radiogroup">
        <button
          type="button"
          role="radio"
          aria-checked={!decision}
          className={decision ? 'btn gh sm' : 'btn sm'}
          onClick={() => decision && onApply(makeSimpleStep(process, step.id))}>
          {w.kindStep}
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={decision}
          className={decision ? 'btn sm' : 'btn gh sm'}
          onClick={() => !decision && onApply(makeYesNo(process, step.id, w.yesNo))}>
          {w.kindYesNo}
        </button>
      </div>
    </>
  );
}

/**
 * « Après cette étape » : une seule suite (« Mène à »), ou, pour une décision,
 * une ligne par cas (« Si oui → », « Si non → »…) avec « Ajouter un cas ».
 */
export function StepAfter({ process, step, onApply }: { process: Process; step: Step; onApply: StepApply }) {
  const t = useT();
  const w = t.webProcess;
  const exits = process.links.filter((link) => link.from === step.id);
  const others = process.steps.filter((other) => other.id !== step.id);
  const decision = step.kind === 'decision';
  const placeholders = new Set([w.yesNo.noStep, w.newCase]);
  const options = others.map((other) => (
    <option key={other.id} value={other.id}>
      {`→ ${other.title || t.untitled}`}
    </option>
  ));
  return (
    <>
      <p className="k">{w.after}</p>
      {exits.length === 0 && step.kind !== 'end' && (
        <select
          className="inp sel-step"
          aria-label={w.goesTo}
          value=""
          onChange={(event) => onApply(addBranch(process, step.id, '', event.currentTarget.value))}>
          <option value="">{w.noExitPick}</option>
          {options}
        </select>
      )}
      {exits.length === 0 && step.kind === 'end' && <p className="p">{w.noExit}</p>}
      {exits.map((link) => {
        const no = /^(non|no)\b/i.test((link.label ?? '').trim());
        return (
          <div key={link.id} className={decision || exits.length > 1 ? 'exit-row case' : 'exit-row'}>
            {decision || exits.length > 1 ? (
              <label className={no ? 'case-name w' : 'case-name o'}>
                <span>{w.caseIf}</span>
                <input
                  aria-label={w.branch}
                  defaultValue={link.label ?? ''}
                  onBlur={(event) => onApply(renameLink(process, link.id, event.currentTarget.value))}
                  onKeyDown={onEnter}
                />
              </label>
            ) : null}
            <select
              className="inp sel-step"
              aria-label={w.goesTo}
              value={link.to}
              onChange={(event) => onApply(retargetAndTidy(process, link.id, event.currentTarget.value, placeholders))}>
              {options}
            </select>
          </div>
        );
      })}
      {decision && (
        <button
          type="button"
          className="chip-btn"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => onApply(addBranch(process, step.id, w.newCase))}>
          {w.addCase}
        </button>
      )}
    </>
  );
}

/**
 * Fait mener une branche ailleurs. L'étape qu'elle quitte est retirée si
 * c'était l'étape vide créée pour ce cas (« À faire si non », « Autre cas ») et
 * que plus rien n'y mène : on ne laisse pas d'étape orpheline derrière soi.
 */
export function retargetAndTidy(process: Process, linkId: string, toId: string, placeholders: Set<string>): Process {
  const old = process.links.find((link) => link.id === linkId)?.to;
  const next = retargetLink(process, linkId, toId);
  const left = next.steps.find((item) => item.id === old);
  if (
    left &&
    placeholders.has(left.title) &&
    !next.links.some((link) => link.to === left.id || link.from === left.id)
  ) {
    return removeStep(next, left.id);
  }
  return next;
}

/** « + Étape après » et « Supprimer l'étape » (l'étape d'avant est reliée à la suivante). */
export function StepActions({ process, step, onApply }: { process: Process; step: Step; onApply: StepApply }) {
  const t = useT();
  const w = t.webProcess;
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {step.kind !== 'end' ? (
          <button
            type="button"
            className="btn gh sm"
            onClick={() => {
              const added = addStepAfter(process, step.id, t.editor.newStepTitle);
              onApply(added.process, added.stepId);
            }}>
            {w.stepAfter}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          className="btn gh sm danger-text"
          onClick={() => {
            const before = process.links.find((link) => link.to === step.id)?.from ?? null;
            onApply(removeStep(process, step.id), before);
          }}>
          {w.removeStep}
        </button>
      </div>
      <p className="p" style={{ fontSize: 12 }}>
        {w.removeHint}
      </p>
    </>
  );
}
