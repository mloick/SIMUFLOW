import { buildGraph, type Link, type Process, type Step } from '@/domain';

/**
 * La « carte du parcours » : tout le workflow enregistré, lu de haut en bas,
 * pour le « Parcours complet » de la version web. Ce n'est pas une
 * simulation : on ne choisit rien, on voit toutes les suites.
 *
 * Trois sortes d'embranchements, jamais confondues :
 * - `decision` : un losange de décision (Oui / Non…), une seule branche est prise ;
 * - `route` : une étape qui part vers plusieurs étapes sans être un losange
 *   (par exemple vers le bon groupe selon la réponse au formulaire) : une seule
 *   branche est prise, elle aussi ;
 * - `parallel` : seulement une étape marquée « en parallèle » dans le process
 *   (losange « + » d'un schéma, passerelle BPMN parallèle, éditeur) : toutes
 *   les branches avancent en même temps. Rien n'est deviné.
 *
 * Chaque étape reçoit un niveau (1, 2, 3…) : les étapes de branches voisines
 * ont le même niveau, et la lecture animée les allume ensemble. Une étape
 * n'est dessinée qu'une fois : une flèche vers une étape déjà dessinée devient
 * un renvoi (« revient à… » pour une boucle, « continue à… » sinon).
 * Fonctions pures, testées dans __tests__/parcours-carte.test.ts.
 */

export type ForkKind = 'decision' | 'route' | 'parallel';

export type MapNode =
  | {
      type: 'step';
      id: string;
      title: string;
      actor: string | null;
      duration: number | null;
      level: number;
    }
  | {
      type: 'fork';
      id: string;
      kind: ForkKind;
      /** Le texte de la décision ; vide pour un aiguillage ou un parallèle. */
      title: string;
      /** Niveau de la décision elle-même ; `null` : l'embranchement n'est pas une étape à part. */
      level: number | null;
      branches: MapBranch[];
      /** Les branches se retrouvent ensuite sur une même étape. */
      joined: boolean;
    }
  | { type: 'goto'; id: string; title: string; loop: boolean }
  | { type: 'end'; id: string; title: string; level: number };

export type MapBranch = {
  label: string | null;
  nodes: MapNode[];
  /** Aiguillage : la branche dont le libellé est une réponse du formulaire. */
  chosen: boolean;
};

export type ParcoursMap = {
  nodes: MapNode[];
  /** Le plus grand niveau : nombre de pas de la lecture. */
  levels: number;
  /** Étapes dessinées (décisions comprises, départ et fins exclus). */
  stepCount: number;
};

type Graph = ReturnType<typeof buildGraph>;

const clean = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** Une étape « en parallèle » qui n'ouvre pas de branches (une jonction) : on ne la dessine pas. */
const isJoinOnly = (graph: Graph, step: Step) =>
  step.kind === 'parallel' && (graph.outgoing.get(step.id)?.length ?? 0) <= 1;

/** Distances depuis `from`, sans entrer dans les étapes déjà dessinées, ni dépasser `stop`. */
function distances(graph: Graph, from: string, blocked: Set<string>, stop: string | null): Map<string, number> {
  const seen = new Map<string, number>();
  if (blocked.has(from)) return seen;
  seen.set(from, 0);
  const queue = [from];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (id === stop) continue;
    for (const link of graph.outgoing.get(id) ?? []) {
      if (seen.has(link.to) || blocked.has(link.to)) continue;
      seen.set(link.to, seen.get(id)! + 1);
      queue.push(link.to);
    }
  }
  return seen;
}

/** L'étape où toutes les branches se retrouvent (la plus proche), ou `null`. */
export function meetingPoint(graph: Graph, links: Link[], blocked: Set<string>, stop: string | null): string | null {
  const maps = links.map((link) => distances(graph, link.to, blocked, stop));
  let best: string | null = null;
  let bestScore = Infinity;
  for (const [id] of maps[0] ?? []) {
    if (!maps.every((map) => map.has(id))) continue;
    const score = maps.reduce((sum, map) => sum + map.get(id)!, 0);
    if (score < bestScore) {
      best = id;
      bestScore = score;
    }
  }
  return best;
}

/** La carte du parcours d'un process. `answers` : les réponses du formulaire, pour repérer la branche d'un aiguillage. */
export function buildParcoursMap(process: Process, answers: string[] = []): ParcoursMap {
  const graph = buildGraph(process);
  const drawn = new Set<string>();
  const sharedEnds: string[] = [];
  const wanted = new Set(answers.map(clean).filter(Boolean));
  let levels = 0;
  let stepCount = 0;

  const reach = (level: number) => {
    levels = Math.max(levels, level);
    return level;
  };

  /** Dessine depuis `id` jusqu'à `stop` (exclu). Renvoie les nœuds et le prochain niveau libre. */
  const walk = (
    first: string,
    stop: string | null,
    level: number,
    trail: Set<string>,
  ): { nodes: MapNode[]; level: number; atStop: boolean } => {
    const nodes: MapNode[] = [];
    const path = new Set(trail);
    let id: string | null = first;
    while (id && id !== stop) {
      const step = graph.steps.get(id);
      if (!step) break;
      if (drawn.has(id)) {
        nodes.push({ type: 'goto', id, title: step.title, loop: path.has(id) });
        break;
      }
      drawn.add(id);
      path.add(id);
      const outs: Link[] = graph.outgoing.get(id) ?? [];

      // Une fin où arrivent plusieurs branches est dessinée une seule fois, tout en bas.
      if (step.kind === 'end' && trail.size > 0 && (graph.incoming.get(id)?.length ?? 0) > 1) {
        drawn.delete(id);
        if (!sharedEnds.includes(id)) sharedEnds.push(id);
        nodes.push({ type: 'goto', id, title: step.title, loop: false });
        break;
      }
      if (step.kind === 'end' || (outs.length === 0 && step.kind !== 'start')) {
        if (step.kind === 'end')
          nodes.push({
            type: 'end',
            id,
            title: step.title,
            level: reach(level),
          });
        else {
          stepCount++;
          nodes.push({
            type: 'step',
            ...stepFields(step),
            level: reach(level),
          });
        }
        return { nodes, level: level + 1, atStop: false };
      }

      if (outs.length === 1) {
        if (step.kind !== 'start' && !isJoinOnly(graph, step)) {
          stepCount++;
          nodes.push({
            type: 'step',
            ...stepFields(step),
            level: reach(level),
          });
          level++;
        }
        id = outs[0].to;
        continue;
      }

      // Plusieurs sorties : un embranchement.
      const kind: ForkKind = isDecisionShape(step) ? 'decision' : step.kind === 'parallel' ? 'parallel' : 'route';
      let forkLevel: number | null = null;
      if (kind === 'decision') {
        stepCount++;
        forkLevel = reach(level);
        level++;
      } else if (kind === 'route' && step.kind !== 'start') {
        stepCount++;
        nodes.push({ type: 'step', ...stepFields(step), level: reach(level) });
        level++;
      }
      const meet = meetingPoint(graph, outs, new Set([...drawn]), stop);
      let after = level;
      const ordered = kind === 'decision' ? [...outs].sort((a, b) => answerRank(a) - answerRank(b)) : outs;
      const branches: MapBranch[] = ordered.map((link) => {
        const branch = walk(link.to, meet ?? stop, level, path);
        after = Math.max(after, branch.level);
        // Sans point de rencontre, une branche qui arrive à la suite du niveau au-dessus le dit.
        if (!meet && stop && branch.atStop) {
          branch.nodes.push({
            type: 'goto',
            id: stop,
            title: graph.steps.get(stop)?.title ?? '',
            loop: false,
          });
        }
        const label = link.label?.trim() || null;
        return {
          label,
          nodes: branch.nodes,
          chosen: kind === 'route' && !!label && wanted.has(clean(label)),
        };
      });
      nodes.push({
        type: 'fork',
        id,
        kind,
        title: kind === 'decision' ? step.title : '',
        level: forkLevel,
        branches,
        joined: !!meet,
      });
      level = after;
      id = meet;
    }
    return { nodes, level, atStop: id !== null && id === stop };
  };

  const start = graph.starts[0] ?? process.steps.find((step) => step.kind === 'start') ?? process.steps[0];
  const nodes = start ? walk(start.id, null, 1, new Set()).nodes : [];
  const last = levels + 1;
  for (const id of sharedEnds) {
    if (drawn.has(id)) continue;
    drawn.add(id);
    nodes.push({ type: 'end', id, title: graph.steps.get(id)?.title ?? '', level: reach(last) });
  }
  return { nodes, levels, stepCount };
}

/**
 * Une vraie décision : une étape « décision » dessinée en losange (ou sans
 * forme connue). Une étape rectangulaire dont les flèches portent un libellé
 * est lue comme une décision à l'import, mais c'est un aiguillage.
 */
function isDecisionShape(step: Step): boolean {
  return step.kind === 'decision' && (!step.shape || /rhombus|diamond|gateway/i.test(step.shape));
}

/** Oui avant Non, le reste dans l'ordre du schéma. */
function answerRank(link: Link): number {
  const label = clean(link.label ?? '');
  if (/^(oui|yes)\b/.test(label)) return 0;
  if (/^(non|no)\b/.test(label)) return 1;
  return 2;
}

function stepFields(step: Step) {
  return {
    id: step.id,
    title: step.title,
    actor: step.actor?.trim() || null,
    duration: step.duration ?? null,
  };
}

/** Les étapes d'un niveau, avec la branche où elles sont (« Oui », « Branche 2 »…), dans l'ordre de la carte. */
export function stepsAtLevel(
  nodes: MapNode[],
  level: number,
  branch: string | null = null,
): {
  title: string;
  branch: string | null;
  kind: MapNode['type'] | ForkKind;
  actor: string | null;
  duration: number | null;
}[] {
  const found: ReturnType<typeof stepsAtLevel> = [];
  for (const node of nodes) {
    if (node.type === 'step' && node.level === level) {
      found.push({
        title: node.title,
        branch,
        kind: 'step',
        actor: node.actor,
        duration: node.duration,
      });
    } else if (node.type === 'end' && node.level === level) {
      found.push({
        title: node.title,
        branch,
        kind: 'end',
        actor: null,
        duration: null,
      });
    } else if (node.type === 'fork') {
      if (node.level === level) {
        found.push({
          title: node.title,
          branch,
          kind: node.kind,
          actor: null,
          duration: null,
        });
      }
      for (const item of node.branches) found.push(...stepsAtLevel(item.nodes, level, item.label ?? branch));
    }
  }
  return found;
}
