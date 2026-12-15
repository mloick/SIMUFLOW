import { describe, expect, it } from '@jest/globals';

import { builderSheetFileName, builderTemplate, formToBuilderSheet, uiPolicies, variableName } from '@/export/catalog-builder-sheet';
import { readFormTemplate, readTableFile, type FormQuestion, type FormTemplate } from '@/import/tableau';

import { lireExemple } from '../../../jest/lire-exemple';

const exemple = () => readFormTemplate(readTableFile('template-formulaire.xlsx', lireExemple('template-formulaire.xlsx')))!;

const question = (n: number, partial: Partial<FormQuestion>): FormQuestion => ({
  n,
  label: `Question ${n}`,
  type: 'text',
  typeText: 'Texte',
  mandatory: false,
  explanation: null,
  options: [],
  fields: [],
  documents: [],
  help: null,
  example: null,
  conditions: [],
  conditionText: null,
  cell: `B${n}`,
  ...partial,
});

const form = (questions: FormQuestion[], partial: Partial<FormTemplate> = {}): FormTemplate => ({
  name: 'Demande de matériel',
  description: 'Commander un équipement',
  ticketType: 'Request',
  keywords: [],
  questions,
  tasks: [],
  assignmentGroup: null,
  summary: null,
  warnings: [],
  ...partial,
});

describe('formToBuilderSheet', () => {
  const sheet = formToBuilderSheet(exemple(), { date: '2026-12-15' });

  it('suit les écrans du Builder dans l’ordre', () => {
    const titles = sheet.split('\n').filter((line) => line.startsWith('## '));
    expect(titles).toEqual([
      '## 0. Avant de commencer',
      '## 1. Template',
      '## 2. Details',
      '## 3. Destination',
      '## 4. Location',
      '## 5. Questions',
      '## 6. UI Policy',
      '## 7. Settings',
      '## 8. Access',
      '## Avant de soumettre',
      '## Points à vérifier',
    ]);
    expect(sheet).toContain('# Fiche Catalog Builder : Demande sur un dossier');
    expect(sheet).toContain('le 2026-12-15');
    expect(sheet).toContain("Créer l'update set **Demande sur un dossier**");
    expect(sheet).toContain('Modèle : **Standard Catalog Item**');
    expect(sheet).toContain('Table attendue : **sc_req_item**');
  });

  it('reprend la description longue, le catalogue, la catégorie et l’accès du template', () => {
    expect(sheet).toContain('- **Short description** : Signaler un problème sur un dossier');
    expect(sheet).toContain('- **Description** : Utilisez ce formulaire pour signaler une erreur ou un changement sur un dossier.');
    expect(sheet).toContain('- **Catalog** : Catalogue des services');
    expect(sheet).toContain('- **Category** : Dossiers');
    expect(sheet).toContain('- **Available for** : Tous les clients');
    expect(sheet).toContain('- **Not available for** : Comptes de test');
    expect(sheet).toContain('**Hide attachment button** : à décider');
  });

  it('écrit une fiche par question, avec les libellés du Builder', () => {
    const form = exemple();
    form.questions.forEach((q) => expect(sheet).toContain(`### ${q.n}. `));
    expect(sheet).toContain('- **Question type** : Choice > Dropdown (fixed values)');
    expect(sheet).toContain('- **Question type** : Text > Multi-line text');
    expect(sheet).toContain('- **Question type** : Attachment');
    expect(sheet).toContain('- **Annotation** : Choisissez la situation qui correspond à votre demande');
    expect(sheet).toContain('- **Example text** : 12 rue des Lilas, 75000 Ville');
    expect(sheet).toContain('  - Cas 3');
    expect(sheet).toContain('Cocher **Include none**');
  });

  it('marque à relever les types que le Builder n’a pas encore montrés', () => {
    expect(sheet).toMatch(/Question type\*\* : à relever sur le Builder \(format du template : « .+ »\)/);
    expect(sheet).toContain('- [ ] Relever le type du Builder pour « Oui/Non » (question 3).');
    expect(sheet).toMatch(/- \[ \] Relever le type du Builder pour « Case à cocher » \(questions 5, 14/);
    expect(sheet).toMatch(/- \[ \] Vérifier comment le Builder écrit une condition sur « Case à cocher » \(règles 2, 3, 5, 6, 7\)\./);
  });

  it('regroupe les questions qui ont les mêmes conditions dans une seule UI policy', () => {
    const policies = uiPolicies(exemple());
    // Dans l'exemple : Q4 ; Q6 ; Q7 et Q14 ; Q13 ; Q15 à Q17 ; Q18 et Q19 ; Q20 et Q21.
    expect(policies.map((policy) => policy.questions.map((q) => q.n))).toEqual([
      [4],
      [6],
      [7, 14],
      [13],
      [15, 16, 17],
      [18, 19],
      [20, 21],
    ]);
    expect(sheet).toContain('### Règle 1 : afficher « Si NON : indiquer le signataire »');
    expect(sheet).toContain('### Règle 5 : afficher 3 questions');
    expect(sheet).toContain('7 UI policies');
    expect(sheet).toContain('Ne **pas** cocher Hidden');
  });

  it('écrit les conditions et les actions avec le nom technique des questions', () => {
    expect(sheet).toContain('  - situation (question 2) · is · Cas 3');
    expect(sheet).toContain('- **Short description** : Show when situation = Cas 3');
    expect(sheet).toContain('  - numero_de_commande');
  });
});

describe('cas particuliers', () => {
  it('donne un nom unique à deux questions de même intitulé', () => {
    const sheet = formToBuilderSheet(form([question(1, { label: 'Nom' }), question(2, { label: 'Nom' })]), { date: 'x' });
    expect(sheet).toContain('- **Name** : `nom`');
    expect(sheet).toContain('- **Name** : `nom_2`');
  });

  it('traite un texte d’information comme un libellé mis en forme, sans Question label', () => {
    const sheet = formToBuilderSheet(
      form([question(1, { type: 'info', label: 'À lire', explanation: 'Consultez le guide avant de commencer.' })], {
        catalogs: ['Catalogue A'],
        categories: ['Rubrique B'],
        availableFor: ['Tout le monde'],
      }),
      { date: 'x' },
    );
    expect(sheet).toContain('## Points à vérifier\n\nAucun.');
    expect(sheet).toContain('- **Question type** : Display label > Rich text');
    expect(sheet).toContain("- Texte, saisi dans l'éditeur : Consultez le guide avant de commencer.");
    expect(sheet).not.toContain('Question label** :');
    expect(sheet).toContain('Aucune : toutes les questions sont toujours affichées.');
  });

  it('demande de choisir le modèle quand le type de ticket est inconnu', () => {
    const sheet = formToBuilderSheet(form([], { ticketType: null, name: null, description: null }), { date: 'x' });
    expect(sheet).toContain('# Fiche Catalog Builder : Formulaire sans nom');
    expect(sheet).toContain('Modèle : **à choisir**');
    expect(sheet).toContain('- [ ] Choisir le modèle du Builder');
    expect(sheet).toContain('**Short description** : (à rédiger)');
  });

  it('signale le catalogue et l’accès manquants', () => {
    const sheet = formToBuilderSheet(form([]), { date: 'x' });
    expect(sheet).toContain('- **Catalog** : à renseigner');
    expect(sheet).toContain('- **Available for** : à renseigner');
    expect(sheet).not.toContain('Not available for** :');
    expect(sheet).toContain('- [ ] Renseigner le catalogue (onglet Location du template).');
    expect(sheet).toContain('- [ ] Renseigner « Available for » (onglet Access du template).');
  });

  it('écrit les retours à la ligne sur une seule ligne', () => {
    const sheet = formToBuilderSheet(form([question(1, { label: 'Adresse\nde livraison', help: 'Rue,\nville' })]), { date: 'x' });
    expect(sheet).toContain('### 1. Adresse de livraison');
    expect(sheet).toContain('- **Annotation** : Rue, ville');
  });
});

describe('builderTemplate et variableName', () => {
  it('déduit le modèle du type de ticket', () => {
    expect(builderTemplate('Request')?.template).toBe('Standard Catalog Item');
    expect(builderTemplate('Incident')?.template).toBe('Incident Record Producer');
    expect(builderTemplate('Case')?.template).toBe('Case Record Producer');
    expect(builderTemplate('Autre')).toBeNull();
  });

  it('écrit un nom technique sans accents ni ponctuation', () => {
    expect(variableName('Êtes-vous le signataire du dossier ?')).toBe('etes_vous_le_signataire_du_dossier');
    expect(variableName("Pièce d'identité")).toBe('piece_d_identite');
    expect(variableName('???')).toBe('question');
    expect(variableName('MOTIF 2 : Quel est le lien avec l’ancien contact ?')).toBe('motif_2_quel_est_le_lien_avec_l_ancien');
  });

  it('tire le nom du fichier du nom du formulaire', () => {
    expect(builderSheetFileName(form([]))).toBe('fiche-catalog-builder-demande-de-materiel.md');
    expect(builderSheetFileName(form([], { name: null }))).toBe('fiche-catalog-builder.md');
  });
});
