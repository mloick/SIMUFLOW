import { isRoute } from '@/components/web/case-view';
import { buildGraph, type Link, type Process, type Step } from '@/domain';

/**
 * Le « Parcours complet » en ligne : on choisit d'abord le cas, puis son
 * parcours se dessine de gauche à droite. Fonctions pures, testées dans
 * __tests__/parcours-ligne.test.ts.
 */

/** Le premier aiguillage du workflow (« Quelle situation ? »), atteint en suivant les étapes à une seule suite. */
export function firstRoute(process: Process): { step: Step; links: Link[] } | null {
  const graph = buildGraph(process);
  let id = process.steps.find((step) => step.kind === 'start')?.id ?? process.steps[0]?.id;
  const seen = new Set<string>();
  while (id && !seen.has(id)) {
    seen.add(id);
    const step = graph.steps.get(id);
    const outs = graph.outgoing.get(id) ?? [];
    if (!step) return null;
    if (outs.length >= 2) return isRoute(step, outs) ? { step, links: outs } : null;
    id = outs[0]?.to;
  }
  return null;
}

/** Le workflow réduit à un cas : à l'aiguillage `routeId`, seule la sortie `linkId` est gardée. */
export function onlyCase(process: Process, routeId: string, linkId: string): Process {
  const graph = buildGraph(process);
  const start = process.steps.find((step) => step.kind === 'start')?.id ?? process.steps[0]?.id;
  const shown = new Set<string>();
  const kept = new Set<string>();
  const queue = start ? [start] : [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (shown.has(id)) continue;
    shown.add(id);
    for (const link of graph.outgoing.get(id) ?? []) {
      if (id === routeId && link.id !== linkId) continue;
      kept.add(link.id);
      queue.push(link.to);
    }
  }
  return {
    ...process,
    steps: process.steps.filter((step) => shown.has(step.id)),
    links: process.links.filter((link) => kept.has(link.id)),
  };
}

/**
 * Un titre court pour la ligne : « Task 1 : Fournir le document (OLA 1 : 3 JO) »
 * devient « Task 1 », et un texte entre parenthèses à la fin est retiré. Le
 * titre complet reste au survol.
 */
export function shortTitle(title: string, max = 34): string {
  const text = title.replace(/\s+/g, ' ').trim();
  const task = /^((?:task|tâche|tache|étape|etape)\s*\d+[a-z]?)\s*[:–—-]/i.exec(text);
  if (task) return task[1];
  const bare = text.replace(/\s*\([^()]*\)\s*$/, '').trim() || text;
  return bare.length > max ? `${bare.slice(0, max - 1).trimEnd()}…` : bare;
}
