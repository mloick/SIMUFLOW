/**
 * Fiche de construction pour le Catalog Builder de ServiceNow, en Markdown.
 *
 * Le Catalog Builder n'a pas d'import : on y construit le formulaire à la main.
 * Cette fiche suit l'ordre de ses écrans, avec leurs libellés en anglais, pour
 * que chaque valeur se recopie sans réfléchir. Elle part du formulaire tel qu'il
 * est dans l'app, corrections comprises.
 *
 * Parties produites : 0 Avant de commencer, 1 Template, 2 Details,
 * 3 Destination, 4 Location, 5 Questions, 6 UI Policy, 7 Settings, 8 Access,
 * puis les contrôles et les points à vérifier. Release (10) viendra plus tard.
 *
 * Seuls quelques types de question ont été relevés sur le Builder
 * (BUILDER_TYPES) ; les autres sont marqués « à relever » dans la fiche.
 */

import type { FormCondition, FormQuestion, FormTemplate, QuestionType } from '@/import/tableau';

/** Type et sous-type tels que le Builder les affiche. */
type BuilderType = { type: string; subtype?: string };

/** Correspondances relevées sur le Builder. Un type absent est « à relever ». */
export const BUILDER_TYPES: Partial<Record<QuestionType, BuilderType>> = {
  text: { type: 'Text', subtype: 'Single line text' },
  multiline: { type: 'Text', subtype: 'Multi-line text' },
  select: { type: 'Choice', subtype: 'Dropdown (fixed values)' },
  attachment: { type: 'Attachment' },
  richlabel: { type: 'Display label', subtype: 'Rich text' },
  // Texte d'information ajouté dans l'app : saisi comme un libellé mis en forme.
  info: { type: 'Display label', subtype: 'Rich text' },
};

/** Types sans réponse : pas de case Mandatory ni de Question label dans le Builder. */
const DISPLAY_ONLY: ReadonlySet<QuestionType> = new Set(['richlabel', 'info']);

type BuilderTemplate = { template: string; table: string | null };

/** Modèle du Builder déduit du type de ticket (onglet Basic info). */
export function builderTemplate(ticketType: string | null): BuilderTemplate | null {
  const text = (ticketType ?? '').toLowerCase();
  if (/incident/.test(text)) return { template: 'Incident Record Producer', table: 'incident' };
  if (/\bcase\b|dossier/.test(text)) return { template: 'Case Record Producer', table: null };
  if (/request|demande|ritm/.test(text)) return { template: 'Standard Catalog Item', table: 'sc_req_item' };
  return null;
}

/**
 * Nom technique proposé pour une question : l'intitulé sans accents, en
 * minuscules, mots reliés par « _ ». Le Builder le propose aussi ; il sert
 * dans les UI policies pour retrouver la question.
 */
export function variableName(label: string): string {
  const name = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!name) return 'question';
  if (name.length <= MAX_NAME) return name;
  // Coupé à la fin d'un mot, pour rester lisible.
  const cut = name.slice(0, MAX_NAME + 1).lastIndexOf('_');
  return cut > 0 ? name.slice(0, cut) : name.slice(0, MAX_NAME);
}

const MAX_NAME = 40;

/** Un nom unique par question, dans l'ordre du formulaire (« nom », « nom_2 »…). */
function variableNames(questions: readonly FormQuestion[]): Map<number, string> {
  const names = new Map<number, string>();
  const used = new Set<string>();
  for (const question of questions) {
    const base = variableName(question.label);
    let name = base;
    for (let i = 2; used.has(name); i++) name = `${base}_${i}`;
    used.add(name);
    names.set(question.n, name);
  }
  return names;
}

/** Une ligne de Markdown sans retour à la ligne, pour garder la liste lisible. */
const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim();

/** Ensemble de conditions écrit de façon stable, pour regrouper les questions qui le partagent. */
const conditionKey = (conditions: readonly FormCondition[]) =>
  conditions
    .map((condition) => `${condition.question}=${condition.equals}`)
    .sort()
    .join('&');

/** Les questions affichées sous les mêmes conditions, dans l'ordre du formulaire. */
export type UiPolicy = { conditions: FormCondition[]; questions: FormQuestion[] };

/** Une UI policy par ensemble de conditions : les questions qui le partagent sont ses actions. */
export function uiPolicies(form: FormTemplate): UiPolicy[] {
  const policies = new Map<string, UiPolicy>();
  for (const question of form.questions) {
    if (question.conditions.length === 0) continue;
    const key = conditionKey(question.conditions);
    const policy = policies.get(key) ?? { conditions: question.conditions, questions: [] };
    policy.questions.push(question);
    policies.set(key, policy);
  }
  return [...policies.values()];
}

export type BuilderSheetOptions = {
  /** Date écrite en tête de la fiche (aaaa-mm-jj). Par défaut, aujourd'hui. */
  date?: string;
};

/** Écrit la fiche Catalog Builder d'un formulaire, en Markdown. */
export function formToBuilderSheet(form: FormTemplate, options: BuilderSheetOptions = {}): string {
  const name = form.name?.trim() || 'Formulaire sans nom';
  const date = options.date ?? new Date().toISOString().slice(0, 10);
  const names = variableNames(form.questions);
  const byNumber = new Map(form.questions.map((question) => [question.n, question]));
  /** Points à vérifier, chacun avec les questions ou règles concernées. */
  const toCheck = new Map<string, { questions: number[]; rules: number[] }>();
  const check = (point: string, where: { question?: number; rule?: number } = {}) => {
    const refs = toCheck.get(point) ?? { questions: [], rules: [] };
    if (where.question !== undefined && !refs.questions.includes(where.question)) refs.questions.push(where.question);
    if (where.rule !== undefined && !refs.rules.includes(where.rule)) refs.rules.push(where.rule);
    toCheck.set(point, refs);
  };
  const out: string[] = [];
  const line = (text = '') => out.push(text);
  /** Une ligne « Libellé : valeurs », ou « à renseigner » et un point à vérifier si la liste est vide. */
  const listPart = (label: string, values: readonly string[] | undefined, missing?: string) => {
    if (values && values.length > 0) line(`- **${label}** : ${values.map(oneLine).join(', ')}`);
    else {
      line(`- **${label}** : à renseigner`);
      if (missing) check(missing);
    }
  };

  line(`# Fiche Catalog Builder : ${name}`);
  line();
  line(`Générée par SimuFlow le ${date}. Suivre les parties dans l'ordre des écrans du Builder. Tout se saisit en anglais.`);
  line();

  // 0. Avant de commencer
  line('## 0. Avant de commencer');
  line();
  line(`- Créer l'update set **${name}** (même nom que l'item), puis **Submit and Make Current**.`);
  line("- Vérifier dans le sélecteur d'update set, en haut de l'écran, qu'il est bien l'update set courant.");
  line();

  // 1. Template
  const template = builderTemplate(form.ticketType);
  line('## 1. Template');
  line();
  if (template) line(`- Modèle : **${template.template}**`);
  else {
    line(`- Modèle : **à choisir** (type de ticket « ${form.ticketType ?? 'vide'} » non reconnu)`);
    check('Choisir le modèle du Builder : le type de ticket ne permet pas de le déduire.');
  }
  line();

  // 2. Details
  line('## 2. Details');
  line();
  line(`- **Item name** : ${name}`);
  line(`- **Short description** : ${form.description ? oneLine(form.description) : '(à rédiger)'}`);
  const details = form.details ?? form.description;
  line(`- **Description** : ${details ? oneLine(details) : '(à rédiger)'}`);
  line('- Remplacer le texte par défaut du modèle : il ne doit jamais rester.');
  if (form.keywords.length > 0) line(`- Mots clés pour la recherche : ${form.keywords.join(', ')}`);
  line();

  // 3. Destination
  line('## 3. Destination');
  line();
  if (template?.table) line(`- Table attendue : **${template.table}** (lecture seule, à vérifier).`);
  else line('- Table attendue : à vérifier à l’écran.');
  line();

  // 4. Location : le catalogue manque souvent, et sans lui le formulaire est introuvable.
  line('## 4. Location');
  line();
  listPart('Catalog', form.catalogs, 'Renseigner le catalogue (onglet Location du template)');
  listPart('Category', form.categories, 'Renseigner la catégorie (onglet Location du template)');
  line();

  // 5. Questions
  line('## 5. Questions');
  line();
  line('Une fiche par question, dans cet ordre.');
  line();
  for (const question of form.questions) {
    const builder = BUILDER_TYPES[question.type];
    const displayOnly = DISPLAY_ONLY.has(question.type);
    line(`### ${question.n}. ${oneLine(question.label)}`);
    line();
    if (builder) line(`- **Question type** : ${builder.type}${builder.subtype ? ` > ${builder.subtype}` : ''}`);
    else {
      line(`- **Question type** : à relever sur le Builder (format du template : « ${question.typeText || question.type} »)`);
      check(`Relever le type du Builder pour « ${question.typeText || question.type} »`, { question: question.n });
    }
    if (displayOnly) {
      line(`- **Name** : \`${names.get(question.n)}\` (sert dans les UI policies)`);
      line(`- Texte, saisi dans l'éditeur : ${oneLine(question.explanation ?? question.label)}`);
      line("- Pas de Question label ni de case Hidden. Un lien se pose avec l'icône lien de l'éditeur.");
    } else {
      line(`- **Question label** : ${oneLine(question.label)}`);
      line(`- **Name** : \`${names.get(question.n)}\``);
      line(`- **Mandatory** : ${question.mandatory ? 'Yes' : 'No'}`);
    }
    if (question.help) line(`- **Annotation** : ${oneLine(question.help)}`);
    if (question.example) line(`- **Example text** : ${oneLine(question.example)}`);
    if (question.fields.length > 0) line(`- Champs annoncés dans l'explication : ${question.fields.join(', ')}`);
    for (const [field, max] of Object.entries(question.limits ?? {})) line(`- Longueur maximale de « ${field} » : ${max} caractères`);
    if (question.options.length > 0) {
      line('- **Choices**, un par ligne :');
      for (const option of question.options) line(`  - ${oneLine(option)}`);
    }
    if (question.type === 'select') {
      line('- Cocher **Include none** (« -- None -- ») et ne mettre **aucune** valeur par défaut.');
    }
    if (question.conditions.length > 0) {
      line('- Ne **pas** cocher Hidden : la UI policy la cache et la montre.');
    }
    line();
  }

  // 6. UI Policy
  const policies = uiPolicies(form);
  line('## 6. UI Policy');
  line();
  if (policies.length === 0) line('Aucune : toutes les questions sont toujours affichées.');
  else {
    line('Pour chaque règle : **On load** et **Reverse if false** cochés, **Applies to** : tout cocher.');
    line('Enregistrer **chaque action** avant « Add behavior ».');
    line();
    policies.forEach((policy, index) => {
      const shown = policy.questions.map((question) => oneLine(question.label));
      line(`### Règle ${index + 1} : afficher ${shown.length > 1 ? `${shown.length} questions` : `« ${shown[0]} »`}`);
      line();
      const description = policy.conditions
        .map((condition) => `${names.get(condition.question) ?? condition.question} = ${condition.equals}`)
        .join(' and ');
      line(`- **Short description** : Show when ${description}`);
      line('- **Conditions** (toutes vraies) :');
      for (const condition of policy.conditions) {
        const source = byNumber.get(condition.question);
        const field = source ? `${names.get(source.n)} (question ${source.n})` : `question ${condition.question}`;
        line(`  - ${field} · is · ${condition.equals}`);
        if (source && source.type !== 'select' && !DISPLAY_ONLY.has(source.type)) {
          check(`Vérifier comment le Builder écrit une condition sur « ${source.typeText || source.type} »`, { rule: index + 1 });
        }
      }
      line('- **Actions** : Visible = True, le reste « Leave alone » :');
      for (const question of policy.questions) line(`  - ${names.get(question.n)}`);
      line();
    });
  }

  // 7. Settings : le template ne les décrit pas, on les décide à l'écran.
  line('## 7. Settings');
  line();
  line('- **Hide attachment button** : à décider. Sans lui, la zone « Add attachments » générale apparaît sous la dernière question.');
  line();

  // 8. Access
  line('## 8. Access');
  line();
  listPart('Available for', form.availableFor, 'Renseigner « Available for » (onglet Access du template)');
  if ((form.notAvailableFor ?? []).length > 0) listPart('Not available for', form.notAvailableFor);
  line('- « Not available for » l’emporte sur « Available for ».');
  line();

  // Contrôles et points ouverts
  line('## Avant de soumettre');
  line();
  line(`- Le formulaire publié doit avoir ${form.questions.length} questions et ${policies.length} UI ${policies.length > 1 ? 'policies' : 'policy'}.`);
  line('- « Review and submit » peut afficher « No ui policies added » alors qu’elles existent : contrôler l’onglet Catalog UI Policies de la fiche publiée.');
  line();
  line('## Points à vérifier');
  line();
  if (toCheck.size === 0) line('Aucun.');
  else
    for (const [point, { questions, rules }] of toCheck) {
      const where = [
        questions.length > 0 ? `${questions.length > 1 ? 'questions' : 'question'} ${questions.join(', ')}` : null,
        rules.length > 0 ? `${rules.length > 1 ? 'règles' : 'règle'} ${rules.join(', ')}` : null,
      ].filter(Boolean);
      line(`- [ ] ${point}${where.length > 0 ? ` (${where.join(' ; ')})` : ''}.`);
    }
  line();
  return out.join('\n');
}

/** Nom du fichier de la fiche : « Demande de matériel » → « fiche-catalog-builder-demande-de-materiel.pdf ». */
export function builderSheetFileName(form: FormTemplate, extension: 'pdf' | 'md' = 'md'): string {
  const base = (form.name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/, '');
  return `fiche-catalog-builder${base ? `-${base}` : ''}.${extension}`;
}
