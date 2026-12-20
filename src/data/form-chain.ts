/**
 * La suite d'un formulaire rempli : le process de la situation choisie (ou le
 * process lié), ajouté à la liste des process la première fois, puis simulé
 * ou suivi en vrai avec les réponses du formulaire.
 */

import type { DocumentPickerAsset } from 'expo-document-picker';

import type { Process } from '@/domain';
import { ImportError, importProcessFile } from '@/import';
import {
  describeWorkbook,
  findFormLink,
  findLabelLink,
  fulfillmentWorkflows,
  readFormTemplate,
  readTableFile,
  situationFamilies,
  situationsToProcesses,
  situationToProcess,
  workbookToProcesses,
  workbookToSituations,
  type AnswerLine,
  type FormTemplate,
  type Situation,
} from '@/import/tableau';
import { completeStep, startTracking } from '@/tracking/tracking';
import { readPickedBytes, readPickedFile } from '@/utils/read-file';

import { getShownForm, setShownWorkflow, type LinkedWorkflow, type ShownForm } from './form-store';
import { addImportedProcess, getProcess } from './process-store';
import { applyReadingRules, getLearnedHeaders } from './rules-store';
import { saveTracking } from './tracking-store';
import { getT } from '@/i18n';

/** Le process qui suit le formulaire : celui de la situation `index`, la page `index` d'un schéma, ou le process lié. Créé une seule fois. */
export function processForForm(shown: ShownForm, index: number | null): Process | null {
  const { workflow } = shown;
  if (!workflow) return null;
  let process: Process;
  if (workflow.kind === 'situations') {
    const situation = index !== null ? workflow.situations[index] : undefined;
    if (!situation) return null;
    process = situationToProcess(situation, `${shown.key}-situation-${index! + 1}`);
  } else {
    const page = workflow.pages?.[index ?? 0] ?? workflow.process;
    process = { ...page, id: pageProcessId(shown, workflow.pages ? (index ?? 0) : null) };
  }
  const existing = getProcess(process.id);
  if (existing) return existing;
  addImportedProcess(process);
  return process;
}

/**
 * « Garder ce formulaire et son workflow » : le formulaire va dans les formulaires,
 * et son workflow dans les process (chaque page, ou chaque situation). Un process
 * déjà créé par une simulation n'est pas ajouté deux fois. Rend le nombre de process gardés.
 */
export function keepFormWorkflow(shown: ShownForm): number {
  const { workflow } = shown;
  if (!workflow) return 0;
  const count = workflow.kind === 'situations' ? workflow.situations.length : (workflow.pages?.length ?? 1);
  let kept = 0;
  for (let index = 0; index < count; index++) if (processForForm(shown, index)) kept++;
  return kept;
}

/**
 * Le workflow du formulaire affiché reprend les corrections faites dans
 * l'éditeur pendant la simulation (« Modifier le workflow ») : « Garder ce
 * formulaire » les garde, et un formulaire déjà gardé est mis à jour. Seul un
 * workflow « process » est concerné : une situation SLA / OLA corrigée reste
 * corrigée le temps de la session, sans changer le classeur lié.
 */
export function syncShownWorkflowEdits() {
  const shown = getShownForm();
  const workflow = shown?.workflow;
  if (!shown || workflow?.kind !== 'process') return;
  const pages = workflow.pages ?? [workflow.process];
  let changed = false;
  const next = pages.map((page, index) => {
    const edited = getProcess(pageProcessId(shown, workflow.pages ? index : null));
    if (!edited?.editedAt || edited.editedAt === page.editedAt) return page;
    changed = true;
    return { ...edited, id: page.id };
  });
  if (!changed) return;
  setShownWorkflow({ ...workflow, process: next[0], ...(workflow.pages ? { pages: next } : {}) });
}

/** Identifiant du process créé pour le formulaire affiché : une page (`index`) d'un schéma, ou le process lié. */
function pageProcessId(shown: ShownForm, index: number | null): string {
  return index === null ? `${shown.key}-process` : `${shown.key}-process-${index + 1}`;
}

/** Un workflow « process » d'un schéma à plusieurs pages : toutes les pages ; sinon le seul process. */
function processWorkflow(source: string, processes: Process[]): LinkedWorkflow {
  return { kind: 'process', source, process: processes[0], ...(processes.length > 1 ? { pages: processes } : {}) };
}

/**
 * Commence le suivi en vrai d'une demande faite avec ce formulaire, réponses
 * jointes. Pour une situation, l'étape « remplir le formulaire » est déjà faite.
 */
export function startFormTracking(process: Process, formName: string, lines: AnswerLine[], skipForm: boolean, now = new Date()): string | null {
  const label = `${formName} · ${getT().dates.short(now)}`;
  let tracking = startTracking(process, now, `suivi-${now.getTime()}`, label);
  if (!tracking) return null;
  tracking = { ...tracking, answers: lines.map(({ label: question, answer }) => ({ label: question, answer })) };
  if (skipForm) tracking = completeStep(process, tracking, now);
  saveTracking(tracking);
  return tracking.id;
}

/** Lit le fichier d'un workflow à lier : un classeur SLA / OLA (ses situations) ou un process (draw.io, JSON, tableau de process). */
export async function readWorkflowFile(asset: DocumentPickerAsset): Promise<LinkedWorkflow> {
  const prefix = `lien-${Date.now()}`;
  if (/\.(xlsx|xlsm|xls|csv)$/i.test(asset.name)) {
    const workbook = readTableFile(asset.name, await readPickedBytes(asset));
    const { situations } = workbookToSituations(workbook);
    if (situations.length > 0) return { kind: 'situations', source: asset.name, situations };
    const read = workbookToProcesses(workbook, prefix, getLearnedHeaders());
    if (read.processes.length > 0) return processWorkflow(asset.name, read.processes);
    throw new ImportError(getT().errors.noWorkflowInBook);
  }
  const { result } = applyReadingRules(importProcessFile(asset.name, await readPickedFile(asset), prefix));
  return processWorkflow(asset.name, result.processes);
}

const TABLE_NAME = /\.(xlsx|xlsm|xls|csv)$/i;

/**
 * Le workflow que donnent des situations pour ce formulaire. Quand une question
 * a pour choix leurs familles (les rubriques), un workflow par rubrique, dont
 * les situations sont les choix (`situationsToProcesses`) : la rubrique choisit
 * le workflow, la sous-rubrique sa branche. Sinon, une situation par choix,
 * comme avant ; et une seule rubrique donne un seul workflow.
 */
export function situationsWorkflow(form: FormTemplate, source: string, situations: Situation[]): LinkedWorkflow {
  const families = situationFamilies(situations);
  const byFamily = () => situationsToProcesses(situations, `rubrique-${Date.now()}`).processes;
  if (families.length > 1) {
    const link = findLabelLink(form, families.map((item) => item.family));
    if (link && link.linked > 1) return processWorkflow(source, byFamily());
  }
  if (findFormLink(form, situations)) return { kind: 'situations', source, situations };
  if (families.length === 1) return processWorkflow(source, byFamily());
  return { kind: 'situations', source, situations };
}

/**
 * Le workflow écrit dans le classeur du formulaire : ses situations SLA / OLA,
 * sinon les tasks de son onglet « Fulfillment flow », sinon aucun.
 */
export function sameWorkbookWorkflow(form: FormTemplate, source: string, situations: Situation[]): LinkedWorkflow | null {
  if (situations.length > 0) return situationsWorkflow(form, source, situations);
  // Un flow à plusieurs cas : un workflow par cas, la réponse du formulaire choisit le sien (comme les pages d'un schéma).
  const [process, ...others] = fulfillmentWorkflows(form, `flow-${Date.now()}`);
  if (!process) return null;
  return others.length > 0
    ? { kind: 'process', source, process, pages: [process, ...others] }
    : { kind: 'process', source, process };
}

export type FormBundle = { form: FormTemplate; source: string; workflow: LinkedWorkflow | null };

/**
 * Un formulaire et son workflow, choisis ensemble : un seul classeur qui
 * contient les deux, ou deux fichiers (le template, et le workflow en Excel,
 * draw.io ou JSON), dans n'importe quel ordre. Le fichier qui contient un
 * template de formulaire est le formulaire ; l'autre, son workflow.
 */
export async function readFormBundle(assets: DocumentPickerAsset[]): Promise<FormBundle> {
  if (assets.length === 0) throw new ImportError(getT().errors.pickForm);
  if (assets.length > 2) throw new ImportError(getT().errors.twoFilesMax);
  let found: { form: FormTemplate; asset: DocumentPickerAsset; workflow: LinkedWorkflow | null } | null = null;
  const others: DocumentPickerAsset[] = [];
  for (const asset of assets) {
    if (!found && TABLE_NAME.test(asset.name)) {
      const workbook = readTableFile(asset.name, await readPickedBytes(asset));
      const { kind } = describeWorkbook(workbook, getLearnedHeaders());
      const form = kind === 'formulaire' || kind === 'formulaire-workflow' ? readFormTemplate(workbook) : null;
      if (form) {
        const { situations } = workbookToSituations(workbook);
        found = { form, asset, workflow: sameWorkbookWorkflow(form, asset.name, situations) };
        continue;
      }
    }
    others.push(asset);
  }
  if (!found) {
    throw new ImportError(getT().errors.noForm);
  }
  let { workflow } = found;
  // Un workflow dans un fichier à part passe avant celui du même classeur.
  if (others[0]) workflow = await readWorkflowFile(others[0]);
  if (workflow?.kind === 'situations') workflow = situationsWorkflow(found.form, workflow.source, workflow.situations);
  if (workflow?.kind === 'situations' && !findFormLink(found.form, workflow.situations)) {
    throw new ImportError(getT().errors.noFormLink(workflow.source));
  }
  return { form: found.form, source: found.asset.name, workflow };
}
