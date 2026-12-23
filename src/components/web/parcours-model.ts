import type { LinkedWorkflow } from "@/data/form-store";
import { shortestPath, type Process } from "@/domain";
import {
  answersOf,
  answerText,
  expectsAnswer,
  findLabelLink,
  listKind,
  pageLabel,
  situationToProcess,
  visibleQuestions,
  type FormAnswer,
  type FormAnswers,
  type FormQuestion,
  type FormTemplate,
} from "@/import/tableau";

/**
 * Le « Parcours complet » d'une demande (vue « parcours » de la maquette web),
 * calculé à partir du vrai formulaire et de son workflow : des réponses
 * d'exemple (celles qui affichent le plus de questions conditionnelles), le
 * chemin que la réponse choisit, puis les étapes de ce chemin, du départ à la
 * fin (le chemin le plus court, comme le « cas simple » de la simulation).
 * Fonctions pures, testées dans __tests__/parcours-web.test.tsx.
 */

/** Valeurs d'exemple, dans la langue de l'app. Toutes fictives. */
export type SampleValues = {
  text: string;
  email: string;
  date: string;
  file: string;
};

export type ParcoursField = {
  n: number;
  label: string;
  value: string;
  /** Visible seulement grâce à une réponse précédente (condition réglée dans l'éditeur). */
  byCondition: boolean;
  /** C'est la réponse qui choisit le chemin du workflow. */
  chooses: boolean;
  /** Les autres réponses possibles, quand on peut changer celle-ci dans le parcours (choix unique). */
  options: string[];
};

export type ParcoursStation = {
  id: string;
  title: string;
  kind: "task" | "decision" | "parallel" | "end";
  actor: string | null;
  /** Délai prévu (OLA), en jours ouvrés. */
  duration: number | null;
  /** Après une décision : le libellé de la branche prise (« Oui »). */
  branch: string | null;
};

export type Parcours = {
  fields: ParcoursField[];
  /** Les choix possibles de la question qui choisit le chemin, et celui de cet exemple. */
  choices: string[];
  choice: number;
  /** La question qui choisit le chemin, et le chemin choisi. */
  chooserLabel: string | null;
  pathLabel: string | null;
  processName: string | null;
  /** Le workflow suivi par cette demande (la page ou la situation choisie), pour la carte du parcours. */
  process: Process | null;
  stations: ParcoursStation[];
  /** Délai promis au demandeur (SLA), en jours ouvrés, s'il est connu. */
  slaDays: number | null;
};

const firstLine = (label: string) => label.split("\n")[0] ?? "";

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
/** Un choix du formulaire et un cas du workflow qui portent le même nom (aux accents et majuscules près). */
const sameLabel = (option: string, label: string) =>
  plain(option) === plain(label);

/** Le choix qui affiche le plus de questions suivantes ; le premier sinon. */
function unlockingChoice(
  question: FormQuestion,
  form: FormTemplate,
): string | undefined {
  const choices = answersOf(question);
  let best = choices[0];
  let bestCount = 0;
  for (const choice of choices) {
    const count = form.questions.filter((item) =>
      item.conditions.some(
        (condition) =>
          condition.question === question.n && condition.equals === choice,
      ),
    ).length;
    if (count > bestCount) {
      best = choice;
      bestCount = count;
    }
  }
  return best;
}

/** Une réponse d'exemple pour une question. */
function sampleAnswer(
  question: FormQuestion,
  form: FormTemplate,
  sample: SampleValues,
  forced?: string,
): FormAnswer {
  if (forced !== undefined)
    return question.type === "checkbox" && !question.single ? [forced] : forced;
  if (
    listKind(question.type) === "fields" &&
    question.fields.some((field) => field.trim())
  ) {
    return Object.fromEntries(
      question.fields
        .filter((field) => field.trim())
        .map((field) => [field, sample.text]),
    );
  }
  const choice = unlockingChoice(question, form);
  if (choice !== undefined)
    return question.type === "checkbox" && !question.single ? [choice] : choice;
  if (question.type === "date") return sample.date;
  if (question.type === "email") return sample.email;
  if (question.type === "attachment") return sample.file;
  return sample.text;
}

/** Les libellés des chemins du workflow (situations, ou pages d'un schéma qui en a plusieurs). */
function pathLabels(workflow: LinkedWorkflow): string[] {
  return workflow.kind === "situations"
    ? workflow.situations.map((situation) => situation.label)
    : (workflow.pages ?? []).map((page) => pageLabel(page.name));
}

/** Les étapes du chemin le plus court, sans le départ, avec la branche prise après chaque décision. */
export function stationsOf(process: Process): ParcoursStation[] {
  const path = shortestPath(process);
  if (!path) return [];
  const steps = new Map(process.steps.map((step) => [step.id, step]));
  const links = new Map(process.links.map((link) => [link.id, link]));
  const stations: ParcoursStation[] = [];
  path.steps.forEach((item, index) => {
    const step = steps.get(item.stepId);
    if (!step || step.kind === "start") return;
    const next = path.steps[index + 1];
    const branch =
      step.kind === "decision" && next?.linkId
        ? (links.get(next.linkId)?.label ?? null)
        : null;
    stations.push({
      id: step.id,
      title: step.title,
      kind: step.kind,
      actor: step.actor ?? null,
      duration: step.duration ?? null,
      branch,
    });
  });
  return stations;
}

/** Le parcours complet pour le choix `choice` de la question qui choisit le chemin. */
export function buildParcours(
  form: FormTemplate,
  workflow: LinkedWorkflow | null,
  choice: number,
  sample: SampleValues,
  /** Le cas suivi dans le workflow (« PV de livraison ») : une question qui le propose y répond. */
  caseLabel?: string,
  /** Les réponses changées à la main dans le formulaire du parcours (numéro de question → choix). */
  picked: Record<number, string> = {},
): Parcours {
  const labels = workflow ? pathLabels(workflow) : [];
  const link = labels.length > 0 ? findLabelLink(form, labels) : null;
  const choices = link
    ? link.question.options.filter((_, index) => link.matches[index] >= 0)
    : [];
  const safeChoice =
    choices.length > 0
      ? ((choice % choices.length) + choices.length) % choices.length
      : 0;
  const chosenOption = choices[safeChoice];

  // Les réponses, dans l'ordre : une question cachée ne reçoit pas de réponse.
  const answers: FormAnswers = {};
  for (const question of form.questions) {
    if (!expectsAnswer(question)) continue;
    const forced =
      picked[question.n] ??
      (link && question.n === link.question.n
        ? chosenOption
        : caseLabel
          ? answersOf(question).find((option) => sameLabel(option, caseLabel))
          : undefined);
    answers[question.n] = sampleAnswer(question, form, sample, forced);
  }
  const shown = visibleQuestions(form.questions, answers).filter(expectsAnswer);
  const fields = shown.map((question) => ({
    n: question.n,
    label: firstLine(question.label),
    value: answerText(question, answers[question.n]),
    byCondition: question.conditions.length > 0,
    chooses: link?.question.n === question.n,
    options:
      question.type === "checkbox" && !question.single
        ? []
        : answersOf(question),
  }));

  let process: Process | null = null;
  let pathLabel: string | null = null;
  let slaDays: number | null = null;
  if (workflow?.kind === "situations") {
    const index =
      link && chosenOption !== undefined
        ? link.matches[link.question.options.indexOf(chosenOption)]
        : 0;
    const situation = workflow.situations[index ?? 0];
    if (situation) {
      process = situationToProcess(situation, "parcours");
      pathLabel = situation.label;
      slaDays = situation.slaDays;
    }
  } else if (workflow?.kind === "process") {
    const index =
      link && chosenOption !== undefined
        ? link.matches[link.question.options.indexOf(chosenOption)]
        : -1;
    process =
      (index !== undefined && index >= 0
        ? workflow.pages?.[index]
        : undefined) ?? workflow.process;
    pathLabel = link ? (labels[index ?? 0] ?? null) : null;
  }

  return {
    fields,
    choices,
    choice: safeChoice,
    chooserLabel: link ? firstLine(link.question.label) : null,
    pathLabel,
    processName: process?.name ?? null,
    process,
    stations: process ? stationsOf(process) : [],
    slaDays,
  };
}

/** Le cas du workflow qui porte le nom de cette réponse (aux accents et majuscules près), ou -1. */
export function caseOfAnswer(labels: string[], answer: string): number {
  return labels.findIndex((label) => sameLabel(answer, label));
}

/** Jours ouvrés écoulés une fois passées les `count` premières étapes. */
export function elapsedDays(
  stations: ParcoursStation[],
  count: number,
): number {
  return stations
    .slice(0, Math.max(0, count))
    .reduce((sum, station) => sum + (station.duration ?? 0), 0);
}
