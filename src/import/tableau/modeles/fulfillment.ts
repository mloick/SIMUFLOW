/**
 * Le workflow décrit par l'onglet « Fulfillment flow » d'un template de
 * formulaire : la demande, puis ses tasks, puis la clôture.
 *
 * Un template sans onglet SLA / OLA n'a que ce flow pour dire ce qui suit
 * l'envoi du formulaire : sans lui, la simulation s'arrêtait au formulaire.
 * Les tasks s'enchaînent dans l'ordre des colonnes. Celles qui partagent un
 * numéro de séquence (« 3a » et « 3b », ou deux « 3 »), ou dont la séquence
 * dit « en parallèle », avancent en même temps : une étape « En parallèle »
 * les lance, une autre attend qu'elles soient toutes finies. Les lignes
 * facultatives « OLA (jours) » et « SLA (jours) » donnent le délai de chaque
 * task et celui de tout le workflow.
 *
 * Plusieurs cas dans un même flow : quand chaque task commence par le nom
 * d'un choix du formulaire (« PV de livraison – Fournir le doc »), les tasks
 * sont rangées par cas (`fulfillmentCases`) et le workflow commence par une
 * étape de choix (la question du formulaire) dont chaque sortie mène aux tasks
 * de son cas (`fulfillmentWorkflows`, `groupAsChoice`). Deux tasks de cas
 * différents ne sont jamais mises en parallèle, même avec le même numéro de
 * séquence.
 */

import type { Link, Process, Step } from '@/domain/types';

import type { FormTask, FormTemplate } from './formulaire';
import { labelOfOption } from './lien';
import { groupAsChoice } from './regrouper';

/** Un cas du flow : le choix du formulaire qui le désigne, et ses tasks (sans le préfixe). */
export type FulfillmentCase = { label: string; tasks: FormTask[] };

/** Les coupures possibles « Cas – action » (tiret long, moyen, ou court entouré d'espaces). */
const CASE_SEPARATOR = /\s+[–—-]\s+/g;

/** Le choix qui commence la description (« Cas – action »), et l'action ; `null` sinon. */
function splitCase(description: string, options: string[]): { label: string; rest: string } | null {
  for (const separator of description.matchAll(CASE_SEPARATOR)) {
    const prefix = description.slice(0, separator.index).trim();
    const index = options.findIndex((option) => option.trim() === prefix);
    const found = index >= 0 ? index : labelOfOption(prefix, options);
    if (found >= 0)
      return { label: options[found], rest: description.slice(separator.index + separator[0].length).trim() };
  }
  return null;
}

/** Le numéro de séquence d'une task (« 3a » → 3), `null` s'il n'y en a pas. */
const sequenceNumber = (task: FormTask): number | null => {
  const match = (task.sequence ?? '').trim().match(/^(?:task|tache|tâche|step|étape|etape)?\s*(\d+)\s*[a-z]?$/i);
  return match ? Number(match[1]) : null;
};

const saysParallel = (task: FormTask) => /parall[eè]l/i.test(task.sequence ?? '');

/** Les tasks rangées en groupes : une task seule, ou plusieurs en parallèle. */
export function taskGroups(tasks: FormTask[]): FormTask[][] {
  const groups: FormTask[][] = [];
  for (const task of tasks) {
    const last = groups[groups.length - 1];
    const number = sequenceNumber(task);
    const together = last && (saysParallel(task) || (number !== null && sequenceNumber(last[0]) === number));
    if (together) last.push(task);
    else groups.push([task]);
  }
  return groups;
}

/**
 * Les cas du flow, quand chaque task commence par un choix d'une même
 * question du formulaire ; `null` s'il n'y a pas au moins deux cas.
 */
export function fulfillmentCases(form: FormTemplate): { question: string; cases: FulfillmentCase[] } | null {
  if (form.tasks.length < 2) return null;
  for (const question of form.questions) {
    if (question.options.length < 2) continue;
    const cases: FulfillmentCase[] = [];
    let all = true;
    for (const task of form.tasks) {
      const split = splitCase((task.description ?? '').trim(), question.options);
      if (!split) {
        all = false;
        break;
      }
      const { label } = split;
      const rest = { ...task, description: split.rest };
      const found = cases.find((item) => item.label === label);
      if (found) found.tasks.push(rest);
      else cases.push({ label, tasks: [rest] });
    }
    if (all && cases.length >= 2) return { question: question.label.split('\n')[0].trim(), cases };
  }
  return null;
}

/**
 * Le workflow du Fulfillment flow : un seul process. S'il décrit plusieurs
 * cas, il commence par le choix du cas (« Sous-rubrique ? »), puis chaque
 * sortie suit les tasks de son cas. Une liste vide s'il n'a aucune task.
 */
export function fulfillmentWorkflows(form: FormTemplate, id: string): Process[] {
  const found = fulfillmentCases(form);
  if (!found) {
    const whole = fulfillmentProcess(form, id);
    return whole ? [whole] : [];
  }
  const cases = found.cases.map((item, index) => {
    const tasks = item.tasks.map((task, n) => ({ ...task, n: n + 1 }));
    return { label: item.label, process: fulfillmentProcess({ ...form, tasks }, `${id}-${index + 1}`)! };
  });
  const question = /\?\s*$/.test(found.question) ? found.question : `${found.question} ?`;
  return [groupAsChoice(form.name ?? 'Fulfillment flow', question, cases, id)];
}

/** Le process des tasks du formulaire, ou `null` s'il n'en a aucune. */
export function fulfillmentProcess(form: FormTemplate, id: string): Process | null {
  if (form.tasks.length === 0) return null;
  const steps: Step[] = [];
  const links: Link[] = [];
  const add = (kind: Step['kind'], title: string, actor?: string | null, duration?: number | null): string => {
    const stepId = `${id}-s${steps.length + 1}`;
    steps.push({ id: stepId, kind, title, ...(actor ? { actor } : {}), ...(duration ? { duration } : {}) });
    return stepId;
  };
  const link = (from: string, to: string) => links.push({ id: `${id}-l${links.length + 1}`, from, to });
  const owner = form.assignmentGroup ?? form.tasks[0].group;
  const taskStep = (task: FormTask) =>
    add('task', `Task ${task.n}${task.description ? ` : ${task.description}` : ''}`, task.group, task.ola);

  let previous = add('start', 'Remplir et envoyer le formulaire', 'Demandeur');
  const next = (stepId: string) => {
    link(previous, stepId);
    previous = stepId;
  };
  next(add('task', 'Ticket créé et attribué', owner));
  for (const group of taskGroups(form.tasks)) {
    if (group.length === 1) {
      next(taskStep(group[0]));
      continue;
    }
    // En parallèle : toutes les tasks du groupe partent ensemble, la suite attend la dernière.
    const split = add('parallel', 'En parallèle');
    link(previous, split);
    const branches = group.map(taskStep);
    const join = add('parallel', 'Attendre toutes les tasks');
    for (const branch of branches) {
      link(split, branch);
      link(branch, join);
    }
    previous = join;
  }
  next(add('end', 'Ticket clôturé', form.tasks[form.tasks.length - 1].group ?? owner));

  return {
    id,
    name: form.name ?? 'Fulfillment flow',
    source: 'tableau',
    steps,
    links,
    ...(form.sla ? { sla: form.sla } : {}),
  };
}
