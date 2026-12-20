/**
 * Plusieurs workflows qui commencent par le même choix (une situation, un cas
 * du Fulfillment flow) regroupés en un seul : un départ commun, puis une étape
 * de choix (« Quelle situation ? ») dont chaque sortie, nommée d'après le cas,
 * mène à son workflow ; toutes les fins se rejoignent en une seule.
 *
 * L'étape de choix est une décision de forme rectangulaire : le parcours
 * complet la montre comme un aiguillage selon la réponse du formulaire, la
 * simulation la propose comme un choix. Ce n'est jamais un parallèle.
 */

import type { Link, Process, Step } from '@/domain/types';

export type ChoiceCase = { label: string; process: Process };

/** Les cas en un seul process nommé `name` ; un seul cas est rendu tel quel, renommé. */
export function groupAsChoice(name: string, question: string, cases: ChoiceCase[], id: string): Process {
  if (cases.length === 1) return { ...cases[0].process, id, name };
  const steps: Step[] = [];
  const links: Link[] = [];
  const firstStart = cases[0].process.steps.find((step) => step.kind === 'start');
  const firstEnd = cases[0].process.steps.find((step) => step.kind === 'end');
  const start: Step = {
    id: `${id}-depart`,
    kind: 'start',
    title: firstStart?.title ?? 'Début',
    ...(firstStart?.actor ? { actor: firstStart.actor } : {}),
  };
  const choice: Step = { id: `${id}-choix`, kind: 'decision', title: question, shape: 'rounded' };
  const end: Step = {
    id: `${id}-fin`,
    kind: 'end',
    title: firstEnd?.title ?? 'Fin',
    ...(firstEnd?.actor ? { actor: firstEnd.actor } : {}),
  };
  steps.push(start, choice);
  links.push({ id: `${id}-l0`, from: start.id, to: choice.id });

  cases.forEach(({ label, process }, index) => {
    const prefix = `${id}-c${index + 1}`;
    const starts = new Set(process.steps.filter((step) => step.kind === 'start').map((step) => step.id));
    const ends = new Set(process.steps.filter((step) => step.kind === 'end').map((step) => step.id));
    const map = (stepId: string) => (ends.has(stepId) ? end.id : `${prefix}-${stepId}`);
    for (const step of process.steps) {
      if (starts.has(step.id) || ends.has(step.id)) continue;
      steps.push({ ...step, id: map(step.id) });
    }
    for (const link of process.links) {
      const from = starts.has(link.from) ? choice.id : map(link.from);
      links.push({
        ...link,
        id: `${prefix}-${link.id}`,
        from,
        to: map(link.to),
        ...(starts.has(link.from) ? { label } : {}),
      });
    }
  });
  steps.push(end);

  const slas = cases.map((item) => item.process.sla ?? 0).filter((sla) => sla > 0);
  return {
    id,
    name,
    source: cases[0].process.source,
    steps,
    links,
    ...(slas.length > 0 ? { sla: Math.max(...slas) } : {}),
  };
}
