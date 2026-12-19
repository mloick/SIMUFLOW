import { describe, expect, it } from '@jest/globals';

import { lireExemple } from '../../../../jest/lire-exemple';
import { isQuestionVisible, isSingleChoice, questionType, readFormTemplate, readTableFile, type Sheet, type Workbook } from '..';

const exemple = () => readFormTemplate(readTableFile('template-formulaire.xlsx', lireExemple('template-formulaire.xlsx')))!;
const sheet = (name: string, rows: string[][]): Sheet => ({ name, rows, merges: [] });
const workbook = (...sheets: Sheet[]): Workbook => ({ sheets, warnings: [] });

describe('template d’exemple', () => {
  const template = exemple();

  it('lit les informations du formulaire, les tasks et le ticket', () => {
    expect(template).toMatchObject({
      name: 'Demande sur un dossier',
      description: 'Signaler un problème sur un dossier',
      ticketType: 'Request',
      keywords: ['dossier', 'document', 'adresse'],
      assignmentGroup: 'Service P',
      summary: 'Demande sur le dossier {N° de dossier}',
    });
    expect(template.tasks).toEqual([
      { n: 1, description: 'Fournir le document', group: 'Groupe A', sequence: '1' },
      { n: 2, description: 'Fournir le document', group: 'Groupe B', sequence: '2' },
    ]);
    // Le seul point à vérifier : le rappel de longueurs, retiré du formulaire.
    expect(template.warnings.map(({ level, cell }) => [level, cell])).toEqual([['info', 'I3']]);
  });

  it('lit chaque question avec son type et ce qu’elle demande', () => {
    expect(template.questions.map(({ n, type, mandatory }) => [n, type, mandatory])).toEqual([
      [1, 'label', true],
      [2, 'select', true],
      [3, 'yesno', true],
      [4, 'label', true],
      [5, 'checkbox', true],
      [6, 'multiline', true],
      [7, 'label', true],
      [8, 'label', true],
      [9, 'attachment', true],
      [10, 'attachment', true],
      [11, 'attachment', false],
      [12, 'date', false],
      [13, 'text', true],
      [14, 'checkbox', true],
      [15, 'label', false],
      [16, 'attachment', true],
      [17, 'attachment', true],
      [18, 'label', false],
      [19, 'attachment', true],
      [20, 'attachment', true],
      [21, 'text', true],
    ]);
    const [coordonnees, situation, , , changement, adresse, , , domicile, , , date] = template.questions;
    expect(coordonnees.fields).toEqual(['N° de dossier', 'N° de contrat', 'Nom du demandeur', 'Prénom du demandeur', 'Téléphone']);
    expect(coordonnees.atLeastOne).toEqual([['N° de dossier', 'N° de contrat']]);
    expect(situation.options).toEqual(['Cas 1', 'Cas 2', 'Cas 3', 'Cas 4', 'Cas 5', 'Cas 6']);
    expect(situation.help).toBe('Choisissez la situation qui correspond à votre demande');
    expect(changement.options).toEqual(["MOTIF 1 : Changement d'adresse", 'MOTIF 2 : Changement de contact']);
    expect(adresse.example).toBe('12 rue des Lilas, 75000 Ville');
    expect(domicile.label).toBe('Justificatif de domicile');
    expect(date.cell).toBe('K3');
  });

  it('lit les conditions, dans leur ligne ou dans l’intitulé', () => {
    const conditions = template.questions.map((question) => question.conditions);
    expect(conditions[3]).toEqual([{ question: 3, equals: 'Non' }]);
    expect(conditions[5]).toEqual([{ question: 5, equals: "MOTIF 1 : Changement d'adresse" }]);
    expect(conditions[6]).toEqual([{ question: 5, equals: 'MOTIF 2 : Changement de contact' }]);
    expect(conditions[12]).toEqual([{ question: 2, equals: 'Cas 3' }]);
    expect(template.questions[12].conditionText).toBe('Si Question 2 = Cas 3');
  });

  it('affiche une question selon les réponses données', () => {
    const [, , , signataire, , adresse, , , , , , , commande] = template.questions;
    expect(isQuestionVisible(signataire, new Map())).toBe(false);
    expect(isQuestionVisible(signataire, new Map([[3, 'Non']]))).toBe(true);
    expect(isQuestionVisible(signataire, new Map([[3, 'Oui']]))).toBe(false);
    expect(isQuestionVisible(adresse, new Map([[5, ['MOTIF 2 : Changement de contact']]]))).toBe(false);
    expect(isQuestionVisible(adresse, new Map([[5, ["MOTIF 1 : Changement d'adresse", 'MOTIF 2 : Changement de contact']]]))).toBe(true);
    expect(isQuestionVisible(commande, new Map([[2, 'Cas 3']]))).toBe(true);
    expect(isQuestionVisible(template.questions[0], new Map())).toBe(true);
  });
});

describe('règles de lecture', () => {
  const template = exemple();
  const byLabel = (label: string) => template.questions.find((question) => question.label === label)!;

  it('sépare « Nom / Prénom » en deux champs', () => {
    expect(byLabel('MOTIF 2 : Indiquer le nouveau contact').fields).toEqual(['Nom du contact', 'Prénom du contact', 'Téléphone', 'Email']);
  });

  it('retire le rappel de longueurs du formulaire et l’applique aux champs du même nom', () => {
    const contact = byLabel('MOTIF 2 : Indiquer le nouveau contact');
    expect(contact.limits).toEqual({ 'Nom du contact': 40, Téléphone: 15 });
    expect(template.warnings[0].message).toContain('Rappel pour l’équipe, retiré du formulaire');
  });

  it('fait une pièce jointe par document, facultative quand le document ne sert que dans un cas', () => {
    expect(byLabel('Joindre le justificatif').type).toBe('label');
    expect(template.questions.slice(8, 11).map(({ label, type, mandatory }) => [label, type, mandatory])).toEqual([
      ['Justificatif de domicile', 'attachment', true],
      ["Pièce d'identité", 'attachment', true],
      ["Attestation de l'employeur uniquement en cas de mutation", 'attachment', false],
    ]);
  });

  it('ajoute un titre et une pièce jointe par document pour chaque choix, affichés quand ce choix est coché', () => {
    const lien = byLabel("MOTIF 2 : Quel est le lien avec l'ancien contact ?");
    expect(lien.options).toEqual(['Même service', 'Service repris', 'Fusion de services', 'Autre (préciser)']);
    const after = template.questions.slice(lien.n, lien.n + 5);
    expect(after.map(({ label, type, mandatory }) => [label, type, mandatory])).toEqual([
      ['Documents à fournir : Service repris', 'label', false],
      ['Acte de reprise', 'attachment', true],
      ["Attestation sur l'honneur", 'attachment', true],
      ['Documents à fournir : Fusion de services', 'label', false],
      ['Procès-verbal de fusion', 'attachment', true],
    ]);
    const acte = after[1];
    expect(acte.conditions).toEqual([
      { question: 5, equals: 'MOTIF 2 : Changement de contact' },
      { question: lien.n, equals: 'Service repris' },
    ]);
    const motif2 = ['MOTIF 2 : Changement de contact'];
    expect(isQuestionVisible(acte, new Map<number, string[]>([[5, motif2], [lien.n, ['Même service']]]))).toBe(false);
    expect(isQuestionVisible(acte, new Map<number, string[]>([[5, motif2], [lien.n, ['Service repris']]]))).toBe(true);
  });

  it('donne au choix « Autre (préciser) » une pièce jointe et sa description, quand les autres choix demandent des documents', () => {
    const lien = byLabel("MOTIF 2 : Quel est le lien avec l'ancien contact ?");
    const [fichier, description] = template.questions.filter((question) => question.partOf === lien.n);
    expect([fichier, description].map(({ label, type, mandatory }) => [label, type, mandatory])).toEqual([
      ['Document joint', 'attachment', true],
      ['Description du document joint', 'text', true],
    ]);
    // Juste après les documents des autres choix, et seulement si « Autre » est coché.
    expect(description.n).toBe(lien.n + 7);
    const motif2 = ['MOTIF 2 : Changement de contact'];
    expect(isQuestionVisible(fichier, new Map<number, string[]>([[5, motif2], [lien.n, ['Autre (préciser)']]]))).toBe(true);
    expect(isQuestionVisible(fichier, new Map<number, string[]>([[5, motif2], [lien.n, ['Service repris']]]))).toBe(false);
  });
});

describe('cas particuliers', () => {
  const questions = (rows: string[][]) => readFormTemplate(workbook(sheet('3 - Questions', rows)))!;

  it('suit « Si OUI » et « X = NON » vers la question oui / non précédente', () => {
    const template = questions([
      ['', 'Question 1', 'Question 2', 'Question 3', 'Question 4'],
      ['Nom de la question', 'Changement de motif ?', "S'agit-il d'une reprise ?", 'Reprise = OUI. Joindre le contrat', 'Si NON : préciser'],
      ['Format', 'Case à cocher', 'Oui/Non', 'Pièce jointe', 'Texte sur une ligne'],
    ]);
    expect(template.questions.map((question) => question.conditions)).toEqual([
      [],
      [],
      [{ question: 2, equals: 'Oui' }],
      [{ question: 2, equals: 'Non' }],
    ]);
  });

  it('distingue les cases à choix unique des cases à choix multiples', () => {
    expect(['Bouton radio', 'Choix unique', 'Multiple Choice', 'Case à cocher (un seul choix)'].map((text) => [questionType(text), isSingleChoice(text)])).toEqual([
      ['checkbox', true],
      ['checkbox', true],
      ['checkbox', true],
      ['checkbox', true],
    ]);
    expect(isSingleChoice('Case à cocher')).toBe(false);
    expect(isSingleChoice('Cases à cocher, plusieurs réponses')).toBe(false);
    expect(isSingleChoice('Case à cocher', 'Cochez une seule réponse')).toBe(true);
    const template = questions([
      ['Question', 'Type', 'Obligatoire', 'Valeurs'],
      ['Lien entre les sociétés', 'Bouton radio', 'Oui', 'Filiale, Fusion'],
      ['Documents fournis', 'Case à cocher', 'Non', 'Contrat, Facture'],
    ]);
    expect(template.questions.map(({ type, single }) => [type, single])).toEqual([
      ['checkbox', true],
      ['checkbox', undefined],
    ]);
  });

  it('demande de préciser un choix « Autre » qui n’a pas de documents', () => {
    const template = questions([
      ['Question', 'Type', 'Obligatoire', 'Valeurs'],
      ['Canal de contact', 'Menu déroulant', 'Oui', 'Téléphone, Courrier, Autres'],
      ['Commentaire', 'Texte long', 'Non', ''],
    ]);
    expect(template.questions.map(({ n, label, type, mandatory, conditions, partOf }) => ({ n, label, type, mandatory, conditions, partOf }))).toEqual([
      { n: 1, label: 'Canal de contact', type: 'select', mandatory: true, conditions: [], partOf: undefined },
      { n: 2, label: 'Précisez « Autres »', type: 'text', mandatory: true, conditions: [{ question: 1, equals: 'Autres' }], partOf: 1 },
      { n: 3, label: 'Commentaire', type: 'text', mandatory: false, conditions: [], partOf: undefined },
    ]);
  });

  it('lit aussi une question sans titre de colonne, et une ligne par question', () => {
    const colonnes = questions([
      ['', 'Question 1', ''],
      ['Nom de la question', 'Nom', 'Email'],
      ['Format', 'Texte sur une ligne', 'Email'],
    ]);
    expect(colonnes.questions.map((question) => [question.label, question.type])).toEqual([
      ['Nom', 'text'],
      ['Email', 'email'],
    ]);
    const lignes = questions([
      ['Question', 'Type', 'Obligatoire', 'Valeurs', "Texte d'aide"],
      ['Situation', 'Menu déroulant', 'Oui', 'Cas 1, Cas 2', 'Choisissez'],
      ['Description', 'Texte long', 'Non', '', ''],
    ]);
    expect(lignes.questions.map(({ label, type, mandatory, options, help }) => ({ label, type, mandatory, options, help }))).toEqual([
      { label: 'Situation', type: 'select', mandatory: true, options: ['Cas 1', 'Cas 2'], help: 'Choisissez' },
      { label: 'Description', type: 'text', mandatory: false, options: [], help: null },
    ]);
  });

  it('avertit sur un format inconnu, un menu sans choix, une condition non comprise', () => {
    const template = questions([
      ['', 'Question 1', 'Question 2', 'Question 3', 'Question 4'],
      ['Nom de la question', 'Signature', 'Choix', 'MOTIF 9 : détail', 'Précision'],
      ['Format', 'Dessin', 'Menu déroulant', 'Texte sur une ligne', 'Texte sur une ligne'],
      ['Conditions', '', '', '', 'Seulement pour les clients importants'],
    ]);
    expect(template.warnings.map(({ level, message, cell }) => [level, message, cell])).toEqual([
      ['orange', 'Format « Dessin » inconnu : affiché comme un texte.', 'B2'],
      ['orange', 'Menu déroulant « Choix » sans choix.', 'C2'],
      ['orange', 'Condition de l’intitulé sans question correspondante : « MOTIF 9 : détail ».', 'D2'],
      ['orange', 'Condition non comprise : « Seulement pour les clients importants ».', 'E2'],
    ]);
    expect(template.warnings[3].question).toBe('Quand cette question doit-elle s’afficher ?');
  });

  it('dit quand le template est encore vide, et ignore un classeur sans questions', () => {
    const vide = questions([['', 'Instructions', 'Question 1', 'Question 2'], ['Nom de la question', 'Nom du champ']]);
    expect(vide.questions).toEqual([]);
    expect(vide.warnings[0].message).toBe('Aucune question remplie : le template est encore vide.');
    expect(readFormTemplate(workbook(sheet('Feuil1', [['a']])))).toBeNull();
  });

  it('lit « et/ou » comme des champs dont un au moins est à remplir', () => {
    const template = questions([
      ['', 'Question 1', 'Question 2'],
      ['Nom de la question', 'Coordonnées', 'Contrat'],
      ['Format', 'Libellé', 'Libellé'],
      ['Explication', 'Entrer le N° client\net/ou\nEntrer un N° de commande :\n- Fonction :', 'N° de contrat et/ou N° de facture :\nSaisir votre email :'],
    ]);
    const [coordonnees, contrat] = template.questions;
    expect(coordonnees.fields).toEqual(['N° client', 'N° de commande', 'Fonction']);
    expect(coordonnees.atLeastOne).toEqual([['N° client', 'N° de commande']]);
    expect(contrat.fields).toEqual(['N° de contrat', 'N° de facture', 'Email']);
    expect(contrat.atLeastOne).toEqual([['N° de contrat', 'N° de facture']]);
  });

  it('reconnaît les formats en français et en anglais', () => {
    expect(
      ['Menu déroulant', 'Select Box', 'Oui/Non', 'Yes/No', 'Date et heure', 'Liste', 'Libellé au format RTF', 'Contenant Début', 'Échelle numérique', 'Multi Line Text', 'Adresse IP'].map(questionType),
    ).toEqual(['select', 'select', 'yesno', 'yesno', 'datetime', 'list', 'richlabel', 'container', 'scale', 'multiline', 'ip']);
    expect(questionType('')).toBeNull();
  });
});

describe('template en anglais', () => {
  const form = readFormTemplate(
    workbook(
      sheet('3 - Questions', [
        ['', 'Instructions', 'Question 1', 'Question 2', 'Question 3', 'Question 4'],
        ['Question', 'Name of the question', 'Where are you?', 'Which site?', 'Who is affected?', 'Training video'],
        ['Type of Question', 'Check sheet "Values"', 'Select box', 'Single line text', 'Select box', 'Rich Text Label'],
        ['Is Question mandatory?', '', 'yes', 'no', 'yes', 'no'],
        [
          'Values of Question',
          'Options user can select in "Drop down menu" (Select Box)',
          '"On site","Working from home, abroad","Travelling"',
          '',
          'Only me\nSeveral users',
          'Watch the video: https://example.com/video',
        ],
        ['Behaviour of Question', 'Customize your form', '', 'Show if Question 1 is On site', '', ''],
        ['Help Text (optional)', 'Help user', '', 'Building and floor', '', ''],
        ['Example Text (optional)', 'Examples of answers', '', '"Ex: Main office, 2nd floor"', '', ''],
      ]),
    ),
  )!;

  it('lit les choix de « Values of Question », entre guillemets ou un par ligne sans tiret', () => {
    expect(form.questions.map(({ label, options }) => [label, options])).toEqual([
      ['Where are you?', ['On site', 'Working from home, abroad', 'Travelling']],
      ['Which site?', []],
      ['Who is affected?', ['Only me', 'Several users']],
      ['Training video', []],
    ]);
    expect(form.warnings.filter((warning) => warning.level === 'orange')).toEqual([]);
  });

  it('lit la condition de « Behaviour of Question » et le texte d’un libellé RTF', () => {
    expect(form.questions[1]).toMatchObject({ conditions: [{ question: 1, equals: 'On site' }], help: 'Building and floor', example: 'Ex: Main office, 2nd floor', mandatory: false });
    expect(form.questions[3]).toMatchObject({ type: 'richlabel', explanation: 'Watch the video: https://example.com/video' });
  });
});


describe('onglets Location et Access', () => {
  it('lit le catalogue, la catégorie, l’accès et la description longue, même avec les intitulés du template complet', () => {
    const template = readFormTemplate(
      workbook(
        sheet('1 - Basic info', [
          ['', 'Instructions', 'Your Value'],
          ['Description du formulaire', '', 'Courte'],
          ['Item Details (optional)', '', 'Longue'],
        ]),
        sheet('2 - Location', [
          ['', 'Instructions', 'Your Value'],
          ['Catalog - ne pas renseigner', '', 'Catalogue A ; Catalogue B'],
          ['Category\nRegrouper les formulaires', '', 'Rubrique'],
          ['Topic - ne pas renseigner', '', 'Sujet'],
        ]),
        sheet('3 - Questions', [['', 'Question 1'], ['Nom de la question', 'Nom'], ['Format', 'Texte sur une ligne']]),
        sheet('4 - Access', [
          ['', 'Instructions', 'Your Value'],
          ['Propriétaire du Catalogue', '', 'Personne X'],
          ['Disponible pour (ciblage)', '', 'Groupe 1, Groupe 2'],
          ['Not available for', '', 'Groupe 3'],
        ]),
      ),
    )!;
    expect(template.description).toBe('Courte');
    expect(template.details).toBe('Longue');
    expect(template.catalogs).toEqual(['Catalogue A', 'Catalogue B']);
    expect(template.categories).toEqual(['Rubrique']);
    expect(template.availableFor).toEqual(['Groupe 1', 'Groupe 2']);
    expect(template.notAvailableFor).toEqual(['Groupe 3']);
  });

  it('lit la description courte « Short Description » des templates anglais', () => {
    const template = readFormTemplate(
      workbook(
        sheet('1 - Basic info', [
          ['', 'Instructions', 'Your Value'],
          ['Item Name', '', 'Formulaire A'],
          ['Short Description', 'Appears on the item tile while searching items', 'Courte'],
          ['Item Details (optional)', '', ''],
        ]),
        sheet('3 - Questions', [['', 'Question 1'], ['Question', 'Nom'], ['Type of Question', 'Single line text']]),
      ),
    )!;
    expect(template.name).toBe('Formulaire A');
    expect(template.description).toBe('Courte');
    expect(template.details).toBeNull();
  });

  it('laisse ces listes vides sans les onglets', () => {
    const template = readFormTemplate(workbook(sheet('3 - Questions', [['', 'Question 1'], ['Nom de la question', 'Nom'], ['Format', 'Texte']])))!;
    expect([template.details, template.catalogs, template.availableFor]).toEqual([null, [], []]);
  });
});

describe('Fulfillment flow : lignes SLA et OLA', () => {
  it('lit l’OLA de chaque task et le SLA du workflow', () => {
    const template = readFormTemplate(
      workbook(
        sheet('Questions', [
          ['', 'Question 1'],
          ['Intitulé', 'Nom'],
          ['Format', 'Texte'],
        ]),
        sheet('5 - Fulfillment flow', [
          ['', 'Instructions', 'Task 1', 'Task 2'],
          ['Task Short Description', 'Titre', 'Triage', 'Livraison'],
          ['Assignment Group', 'Groupe', 'Groupe A', 'Groupe B'],
          ['Sequence', 'Ordre', '1', '2'],
          ['OLA (jours)', 'Délai de la task', '1', '2,5 JO'],
          ['SLA (jours)', 'Délai promis', '6', ''],
        ]),
      ),
    )!;
    expect(template.tasks.map(({ n, ola }) => [n, ola])).toEqual([
      [1, 1],
      [2, 2.5],
    ]);
    expect(template.sla).toBe(6);
  });
});
