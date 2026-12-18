/**
 * Le workflow décrit par l'onglet « Fulfillment flow » d'un template de
 * formulaire : la demande, puis ses tasks dans l'ordre, puis la clôture.
 *
 * Un template sans onglet SLA / OLA n'a que ce flow pour dire ce qui suit
 * l'envoi du formulaire : sans lui, la simulation s'arrêtait au formulaire.
 * Les tasks s'enchaînent dans l'ordre des colonnes ; une task marquée « en
 * parallèle » est pour l'instant lue à la suite des autres.
 */

import type { Link, Process, Step } from '@/domain/types';

import type { FormTemplate } from './formulaire';

/** Le process des tasks du formulaire, ou `null` s'il n'en a aucune. */
export function fulfillmentProcess(form: FormTemplate, id: string): Process | null {
  if (form.tasks.length === 0) return null;
  const steps: Step[] = [];
  const links: Link[] = [];
  const add = (kind: Step['kind'], title: string, actor?: string | null): string => {
    const stepId = `${id}-s${steps.length + 1}`;
    steps.push({ id: stepId, kind, title, ...(actor ? { actor } : {}) });
    return stepId;
  };
  const owner = form.assignmentGroup ?? form.tasks[0].group;

  let previous = add('start', 'Remplir et envoyer le formulaire', 'Demandeur');
  const next = (stepId: string) => {
    links.push({ id: `${id}-l${links.length + 1}`, from: previous, to: stepId });
    previous = stepId;
  };
  next(add('task', 'Ticket créé et attribué', owner));
  for (const task of form.tasks) {
    next(add('task', `Task ${task.n}${task.description ? ` : ${task.description}` : ''}`, task.group));
  }
  next(add('end', 'Ticket clôturé', form.tasks[form.tasks.length - 1].group ?? owner));

  return { id, name: form.name ?? 'Fulfillment flow', source: 'tableau', steps, links };
}
