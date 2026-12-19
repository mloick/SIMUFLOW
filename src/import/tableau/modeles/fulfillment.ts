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
 */

import type { Link, Process, Step } from '@/domain/types';

import type { FormTask, FormTemplate } from './formulaire';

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
