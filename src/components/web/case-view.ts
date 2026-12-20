import { buildGraph, type Link, type Process, type Step } from '@/domain';

/**
 * Vue « Ce cas » de la simulation web : au lieu de tout le workflow, le schéma
 * ne montre que le cas étudié. Un aiguillage (une étape dont les sorties ne
 * sont pas toutes Oui / Non : « Quelle situation ? », groupe selon la réponse)
 * n'ouvre que la sortie prise pendant la simulation ; tant qu'il n'est pas
 * passé, rien n'est montré après lui. Les décisions Oui / Non gardent leurs
 * deux branches, et les tâches en parallèle toutes les leurs.
 */

const YES_NO = /^(oui|non|yes|no)\b/i;

/** Une étape qui aiguille vers des cas différents (et pas une question Oui / Non). */
export function isRoute(step: Step, outs: Link[]): boolean {
  if (step.kind === 'parallel' || outs.length < 2) return false;
  return !outs.every((link) => YES_NO.test((link.label ?? '').trim()));
}

export type CaseView = {
  process: Process;
  /** Le dernier aiguillage passé et le libellé de la sortie prise, s'il y en a un. */
  chosen: { stepId: string; label: string; index: number } | null;
  /** L'aiguillage où la simulation attend un choix, s'il y en a un. */
  waiting: string | null;
};

/**
 * Le process réduit au cas étudié. `trail` : les étapes parcourues, chacune
 * avec le lien qui y a mené (comme `SimulationState.trail`).
 */
export function caseView(process: Process, trail: { stepId: string; linkId?: string }[]): CaseView {
  const graph = buildGraph(process);
  const taken = new Set(trail.flatMap((item) => (item.linkId ? [item.linkId] : [])));
  const start = trail[0]?.stepId ?? process.steps.find((step) => step.kind === 'start')?.id ?? process.steps[0]?.id;
  const shown = new Set<string>();
  let waiting: string | null = null;
  const queue = start ? [start] : [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (shown.has(id)) continue;
    const step = graph.steps.get(id);
    if (!step) continue;
    shown.add(id);
    const outs = graph.outgoing.get(id) ?? [];
    let next = outs;
    if (isRoute(step, outs)) {
      next = outs.filter((link) => taken.has(link.id));
      if (next.length === 0 && waiting === null) waiting = id;
    }
    for (const link of next) queue.push(link.to);
  }
  // Une étape déjà parcourue reste visible, même atteinte autrement (retour en arrière, boucle).
  for (const item of trail) shown.add(item.stepId);

  let chosen: CaseView['chosen'] = null;
  trail.forEach((item, index) => {
    const step = graph.steps.get(item.stepId);
    const outs = graph.outgoing.get(item.stepId) ?? [];
    const link = outs.find((out) => out.id === trail[index + 1]?.linkId);
    if (step && link && isRoute(step, outs)) {
      chosen = { stepId: step.id, label: link.label?.trim() || graph.steps.get(link.to)?.title || '', index };
    }
  });

  return {
    process: {
      ...process,
      steps: process.steps.filter((step) => shown.has(step.id)),
      links: process.links.filter((link) => shown.has(link.from) && shown.has(link.to)),
    },
    chosen,
    waiting,
  };
}
