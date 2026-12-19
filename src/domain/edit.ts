/**
 * Modifications d'un process, pour l'éditeur : chaque fonction renvoie un
 * nouveau process, sans toucher à l'ancien (l'écran peut annuler).
 */

import type { Process, Step, StepKind } from './types';
import { getT } from '@/i18n';

export type StepChanges = {
  title?: string;
  /** Chaîne vide : plus d'acteur. */
  actor?: string;
  /** `null` : plus de délai. */
  duration?: number | null;
  kind?: StepKind;
};

/** Modifie une étape : titre, acteur, délai, rôle. */
export function updateStep(process: Process, stepId: string, changes: StepChanges): Process {
  return {
    ...process,
    steps: process.steps.map((step) => {
      if (step.id !== stepId) return step;
      const next: Step = { ...step };
      if (changes.title !== undefined) next.title = changes.title.trim() || step.title;
      if (changes.kind !== undefined) next.kind = changes.kind;
      if (changes.actor !== undefined) {
        const actor = changes.actor.trim();
        if (actor) next.actor = actor;
        else delete next.actor;
      }
      if (changes.duration !== undefined) {
        if (changes.duration === null || !(changes.duration >= 0)) delete next.duration;
        else next.duration = changes.duration;
      }
      return next;
    }),
  };
}

/** Renomme une branche (lien) ; un nom vide la laisse sans nom. */
export function renameLink(process: Process, linkId: string, label: string): Process {
  return {
    ...process,
    links: process.links.map((link) => {
      if (link.id !== linkId) return link;
      const trimmed = label.trim();
      const next = { ...link };
      if (trimmed) next.label = trimmed;
      else delete next.label;
      return next;
    }),
  };
}

/**
 * Fait d'une étape une décision, et nomme ses branches sans nom d'après
 * l'étape où elles mènent (« Payer », « Faire viser »…).
 */
export function makeDecision(process: Process, stepId: string): Process {
  const titles = new Map(process.steps.map((step) => [step.id, step.title]));
  const next = updateStep(process, stepId, { kind: 'decision' });
  return {
    ...next,
    links: next.links.map((link) =>
      link.from === stepId && !link.label?.trim()
        ? { ...link, label: titles.get(link.to) || getT().editor.otherCase }
        : link,
    ),
  };
}

/** Acteurs déjà présents dans le process, pour les proposer dans l'éditeur. */
export function actorsOf(process: Process): string[] {
  return [...new Set(process.steps.map((step) => step.actor).filter((actor): actor is string => !!actor))];
}

/** Identifiant libre dans le process : « etape-1 », « etape-2 »… */
function freeId(taken: Set<string>, prefix: string): string {
  let n = 1;
  while (taken.has(`${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
}

/**
 * Ajoute une étape après une autre. Si celle-ci n'avait qu'une suite, la
 * nouvelle s'insère entre les deux ; sinon elle devient une suite de plus.
 * Renvoie le process et l'identifiant de la nouvelle étape.
 */
export function addStepAfter(process: Process, afterId: string, title: string): { process: Process; stepId: string } {
  const stepId = freeId(new Set(process.steps.map((step) => step.id)), 'etape');
  const linkIds = new Set(process.links.map((link) => link.id));
  const exits = process.links.filter((link) => link.from === afterId);
  const step: Step = { id: stepId, kind: 'task', title: title.trim() || getT().editor.newStepTitle };
  const at = process.steps.findIndex((other) => other.id === afterId);
  const steps = [...process.steps];
  steps.splice(at < 0 ? steps.length : at + 1, 0, step);

  let links = process.links;
  if (exits.length === 1) {
    // Entre les deux : « après » → nouvelle → ancienne suite, le nom de branche reste au départ.
    const [exit] = exits;
    links = links.map((link) => (link.id === exit.id ? { ...link, to: stepId } : link));
    links = [...links, { id: freeId(linkIds, 'lien'), from: stepId, to: exit.to }];
  } else {
    links = [...links, { id: freeId(linkIds, 'lien'), from: afterId, to: stepId }];
  }
  return { process: { ...process, steps, links }, stepId };
}

/**
 * Ajoute un cas (une branche nommée) à une étape : vers une étape existante
 * (`toId`), ou vers une nouvelle étape qui porte le nom du cas.
 */
export function addBranch(process: Process, fromId: string, label: string, toId?: string): Process {
  const linkIds = new Set(process.links.map((link) => link.id));
  const name = label.trim();
  let next = process;
  let target = toId;
  if (!target) {
    target = freeId(new Set(process.steps.map((step) => step.id)), 'etape');
    const at = process.steps.findIndex((step) => step.id === fromId);
    const steps = [...process.steps];
    steps.splice(at < 0 ? steps.length : at + 1, 0, {
      id: target,
      kind: 'task',
      title: name || getT().editor.newCaseTitle,
    });
    next = { ...process, steps };
  }
  const link = { id: freeId(linkIds, 'lien'), from: fromId, to: target, ...(name ? { label: name } : {}) };
  return { ...next, links: [...next.links, link] };
}

/** Retire une branche (un lien). */
export function removeLink(process: Process, linkId: string): Process {
  return { ...process, links: process.links.filter((link) => link.id !== linkId) };
}

/**
 * Supprime une étape et ses liens. Si elle était un simple passage (une entrée,
 * une sortie), l'étape d'avant est reliée directement à celle d'après.
 */
export function removeStep(process: Process, stepId: string): Process {
  const incoming = process.links.filter((link) => link.to === stepId);
  const outgoing = process.links.filter((link) => link.from === stepId);
  let links = process.links.filter((link) => link.from !== stepId && link.to !== stepId);
  if (incoming.length === 1 && outgoing.length === 1 && incoming[0].from !== outgoing[0].to) {
    links = [...links, { ...incoming[0], to: outgoing[0].to }];
  }
  return { ...process, steps: process.steps.filter((step) => step.id !== stepId), links };
}

/**
 * « Ça se fait en même temps » : les sorties d'une étape deviennent des
 * branches en parallèle. Une étape « En parallèle » est insérée juste après
 * (le partage), les noms de branche sont retirés (toutes les branches sont
 * prises). Si les branches se retrouvent plus loin sur une même étape, une
 * jonction « Attendre toutes les branches » est insérée juste avant elle :
 * l'étape où elles se retrouvent attendra qu'elles soient toutes finies.
 * Renvoie le process tel quel si l'étape a moins de deux sorties.
 */
export function makeParallel(process: Process, stepId: string): Process {
  const exits = process.links.filter((link) => link.from === stepId);
  if (exits.length < 2) return process;
  const t = getT().editor;
  const stepIds = new Set(process.steps.map((step) => step.id));
  const linkIds = new Set(process.links.map((link) => link.id));
  const newId = (taken: Set<string>, prefix: string) => {
    const id = freeId(taken, prefix);
    taken.add(id);
    return id;
  };

  // Le partage : étape → « En parallèle » → chaque ancienne suite (sans nom de branche).
  const splitId = newId(stepIds, 'parallele');
  const steps = [...process.steps];
  steps.splice(steps.findIndex((step) => step.id === stepId) + 1, 0, {
    id: splitId,
    kind: 'parallel',
    title: t.parallelTitle,
  });
  let links = [
    ...process.links.filter((link) => link.from !== stepId),
    { id: newId(linkIds, 'lien'), from: stepId, to: splitId },
    ...exits.map((exit) => ({ id: exit.id, from: splitId, to: exit.to })),
  ];

  // La jonction : avant la première étape où toutes les branches se retrouvent.
  const starts = exits.map((exit) => exit.to);
  const meeting = meetingPoint(process, starts, stepId);
  if (meeting && !starts.includes(meeting)) {
    const inside = new Set(starts.flatMap((start) => [...reachable(process, start, new Set([meeting, stepId])).keys()]));
    const arriving = links.filter((link) => link.to === meeting && inside.has(link.from));
    if (arriving.length >= 2) {
      const joinId = newId(stepIds, 'parallele');
      steps.splice(steps.findIndex((step) => step.id === meeting), 0, {
        id: joinId,
        kind: 'parallel',
        title: t.joinTitle,
      });
      links = [
        ...links.map((link) => (arriving.includes(link) ? { id: link.id, from: link.from, to: joinId } : link)),
        { id: newId(linkIds, 'lien'), from: joinId, to: meeting },
      ];
    }
  }
  return { ...process, steps, links };
}

/** Ajoute une branche à une étape « En parallèle » : une nouvelle étape, sans nom de branche. */
export function addParallelBranch(process: Process, splitId: string): { process: Process; stepId: string } {
  const stepId = freeId(new Set(process.steps.map((step) => step.id)), 'etape');
  const steps = [...process.steps];
  steps.splice(steps.findIndex((step) => step.id === splitId) + 1, 0, {
    id: stepId,
    kind: 'task',
    title: getT().editor.newBranchTitle,
  });
  const link = { id: freeId(new Set(process.links.map((one) => one.id)), 'lien'), from: splitId, to: stepId };
  return { process: { ...process, steps, links: [...process.links, link] }, stepId };
}

/** Étapes atteignables depuis `start` (comprise), sans passer par celles de `stop`. */
function reachable(process: Process, start: string, stop: Set<string>): Map<string, number> {
  const distance = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (stop.has(id)) continue;
    for (const link of process.links) {
      if (link.from === id && !distance.has(link.to)) {
        distance.set(link.to, distance.get(id)! + 1);
        queue.push(link.to);
      }
    }
  }
  return distance;
}

/**
 * Première étape atteinte par toutes les branches : celle dont la plus longue
 * distance depuis un départ de branche est la plus courte (à égalité, l'ordre du process).
 */
function meetingPoint(process: Process, starts: string[], origin: string): string | undefined {
  const maps = starts.map((start) => reachable(process, start, new Set([origin])));
  let best: { id: string; far: number } | undefined;
  for (const step of process.steps) {
    if (step.id === origin || !maps.every((map) => map.has(step.id))) continue;
    const far = Math.max(...maps.map((map) => map.get(step.id)!));
    if (!best || far < best.far) best = { id: step.id, far };
  }
  return best?.id;
}

/** Fait mener une branche (un lien) à une autre étape. */
export function retargetLink(process: Process, linkId: string, toId: string): Process {
  if (!process.steps.some((step) => step.id === toId)) return process;
  return { ...process, links: process.links.map((link) => (link.id === linkId ? { ...link, to: toId } : link)) };
}

/**
 * Fait de l'étape elle-même une décision Oui / Non. Sa suite actuelle devient
 * « Oui » ; « Non » mène à `noTarget` (une étape existante) ou, sans cible, à
 * une nouvelle étape qui porte `noStep`. Une étape qui avait déjà plusieurs
 * suites garde ses branches et devient seulement une décision.
 */
export function makeYesNo(
  process: Process,
  stepId: string,
  names: { yes: string; no: string; noStep: string },
  noTarget?: string,
): Process {
  let next = updateStep(process, stepId, { kind: 'decision' });
  const exits = next.links.filter((link) => link.from === stepId);
  if (exits.length > 1) return makeDecision(process, stepId);
  if (exits.length === 1 && !exits[0].label?.trim()) next = renameLink(next, exits[0].id, names.yes);
  const target = noTarget && next.steps.some((step) => step.id === noTarget) ? noTarget : undefined;
  next = addBranch(next, stepId, names.no, target);
  if (!target) {
    const added = next.links[next.links.length - 1];
    next = updateStep(next, added.to, { title: names.noStep });
  }
  return next;
}

/**
 * Fait d'une décision une étape simple : elle garde sa première suite, sans
 * nom de branche ; les autres branches sont retirées (les étapes restent).
 */
export function makeSimpleStep(process: Process, stepId: string): Process {
  const next = updateStep(process, stepId, { kind: 'task' });
  const [first, ...others] = next.links.filter((link) => link.from === stepId);
  const removed = new Set(others.map((link) => link.id));
  return {
    ...next,
    links: next.links
      .filter((link) => !removed.has(link.id))
      .map((link) => {
        if (link.id !== first?.id) return link;
        const plain = { ...link };
        delete plain.label;
        return plain;
      }),
  };
}
