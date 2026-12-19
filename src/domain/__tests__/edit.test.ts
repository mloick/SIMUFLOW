import { describe, expect, it } from '@jest/globals';

import { createSimulation } from '@/simulation/engine';

import { diagnose } from '../diagnostic';
import {
  actorsOf,
  addBranch,
  addParallelBranch,
  addStepAfter,
  addYesNoDecision,
  makeDecision,
  makeParallel,
  removeLink,
  removeStep,
  renameLink,
  retargetLink,
  updateStep,
} from '../edit';
import type { Process } from '../types';

const process: Process = {
  id: 'p',
  name: 'Facture',
  steps: [
    { id: 'a', kind: 'start', title: 'Recevoir', actor: 'Comptabilité' },
    { id: 'b', kind: 'task', title: 'Vérifier', duration: 2 },
    { id: 'c', kind: 'end', title: 'Payer' },
    { id: 'd', kind: 'end', title: 'Refuser', actor: 'Direction' },
  ],
  links: [
    { id: 'l1', from: 'a', to: 'b' },
    { id: 'l2', from: 'b', to: 'c', label: 'ok' },
    { id: 'l3', from: 'b', to: 'd' },
  ],
};

describe('éditeur de process', () => {
  it('modifie une étape sans toucher au process d’origine', () => {
    const next = updateStep(process, 'b', { title: ' Contrôler ', actor: 'Achats', duration: 3, kind: 'decision' });
    expect(next.steps[1]).toEqual({ id: 'b', kind: 'decision', title: 'Contrôler', actor: 'Achats', duration: 3 });
    expect(process.steps[1]).toEqual({ id: 'b', kind: 'task', title: 'Vérifier', duration: 2 });
  });

  it('retire l’acteur ou le délai, et garde le titre s’il est vidé', () => {
    const next = updateStep(process, 'a', { title: '  ', actor: '', duration: null });
    expect(next.steps[0]).toEqual({ id: 'a', kind: 'start', title: 'Recevoir' });
  });

  it('renomme une branche, ou lui retire son nom', () => {
    expect(renameLink(process, 'l3', ' non ').links[2].label).toBe('non');
    expect(renameLink(process, 'l2', '').links[1]).toEqual({ id: 'l2', from: 'b', to: 'c' });
  });

  it('fait d’une étape une décision et nomme ses branches d’après leur arrivée', () => {
    const next = makeDecision(process, 'b');
    expect(next.steps[1].kind).toBe('decision');
    expect(next.links.map((link) => link.label)).toEqual([undefined, 'ok', 'Refuser']);
  });

  it('liste les acteurs une seule fois', () => {
    expect(actorsOf(updateStep(process, 'b', { actor: 'Comptabilité' }))).toEqual(['Comptabilité', 'Direction']);
  });
});

describe('ajouter et retirer', () => {
  it('insère une étape entre une étape et son unique suite', () => {
    const { process: next, stepId } = addStepAfter(process, 'a', 'Enregistrer');
    expect(next.steps.map((step) => step.id)).toEqual(['a', stepId, 'b', 'c', 'd']);
    expect(next.links.find((link) => link.id === 'l1')).toMatchObject({ from: 'a', to: stepId });
    expect(next.links.find((link) => link.from === stepId)).toMatchObject({ to: 'b' });
  });

  it('ajoute une suite de plus après une étape qui en a déjà plusieurs', () => {
    const { process: next, stepId } = addStepAfter(process, 'b', '');
    expect(next.steps.find((step) => step.id === stepId)).toMatchObject({ kind: 'task', title: 'Nouvelle étape' });
    expect(next.links.filter((link) => link.from === 'b')).toHaveLength(3);
  });

  it('ajoute un cas vers une nouvelle étape, ou vers une étape existante', () => {
    const versNouvelle = addBranch(process, 'b', 'à compléter');
    const cas = versNouvelle.links.at(-1);
    expect(cas).toMatchObject({ from: 'b', label: 'à compléter' });
    expect(versNouvelle.steps.find((step) => step.id === cas?.to)?.title).toBe('à compléter');
    const versExistante = addBranch(process, 'b', 'retour', 'a');
    expect(versExistante.steps).toHaveLength(4);
    expect(versExistante.links.at(-1)).toMatchObject({ from: 'b', to: 'a', label: 'retour' });
  });

  it('supprime une étape de passage en reliant l’avant et l’après', () => {
    const chain: Process = {
      ...process,
      links: [
        { id: 'l1', from: 'a', to: 'b', label: 'go' },
        { id: 'l2', from: 'b', to: 'c' },
      ],
    };
    const next = removeStep(chain, 'b');
    expect(next.steps.map((step) => step.id)).toEqual(['a', 'c', 'd']);
    expect(next.links).toEqual([{ id: 'l1', from: 'a', to: 'c', label: 'go' }]);
  });

  it('supprime une décision et toutes ses branches', () => {
    const next = removeStep(process, 'b');
    expect(next.links).toEqual([]);
    expect(removeLink(process, 'l3').links.map((link) => link.id)).toEqual(['l1', 'l2']);
  });
});

describe('tâches en parallèle dans l’éditeur', () => {
  // Commande validée a deux suites sans nom, qui se retrouvent sur « Expédier ».
  const commande: Process = {
    id: 'commande',
    name: 'Commande',
    steps: [
      { id: 'debut', kind: 'start', title: 'Commande validée' },
      { id: 'facture', kind: 'task', title: 'Préparer la facture', duration: 1 },
      { id: 'colis', kind: 'task', title: 'Préparer le colis', duration: 2 },
      { id: 'controle', kind: 'task', title: 'Contrôler le colis', duration: 1 },
      { id: 'expedier', kind: 'task', title: 'Expédier' },
      { id: 'fin', kind: 'end', title: 'Expédiée' },
    ],
    links: [
      { id: 'l1', from: 'debut', to: 'facture' },
      { id: 'l2', from: 'debut', to: 'colis' },
      { id: 'l3', from: 'facture', to: 'expedier' },
      { id: 'l4', from: 'colis', to: 'controle' },
      { id: 'l5', from: 'controle', to: 'expedier' },
      { id: 'l6', from: 'expedier', to: 'fin' },
    ],
  };

  it('insère le partage, et la jonction là où les branches se retrouvent', () => {
    const next = makeParallel(commande, 'debut');
    expect(next.steps.map((step) => step.id)).toEqual([
      'debut',
      'parallele-1',
      'facture',
      'colis',
      'controle',
      'parallele-2',
      'expedier',
      'fin',
    ]);
    const kind = (id: string) => next.steps.find((step) => step.id === id)?.kind;
    expect(kind('parallele-1')).toBe('parallel');
    expect(kind('parallele-2')).toBe('parallel');
    const to = (from: string) => next.links.filter((link) => link.from === from).map((link) => link.to);
    expect(to('debut')).toEqual(['parallele-1']);
    expect(to('parallele-1')).toEqual(['facture', 'colis']);
    expect(to('facture')).toEqual(['parallele-2']);
    expect(to('controle')).toEqual(['parallele-2']);
    expect(to('parallele-2')).toEqual(['expedier']);
    expect(diagnose(next)).toEqual([]);
    expect(commande.steps).toHaveLength(6);
  });

  it('se simule en parallèle : le délai est celui de la plus longue branche', () => {
    const s = createSimulation(makeParallel(commande, 'debut'));
    let state = s.start();
    while (state.status === 'running') state = s.step(state, s.choices(state)[0].id);
    expect(state.status).toBe('finished');
    expect(state.days).toBe(3); // max(1, 2 + 1)
  });

  it('sans étape commune, ne met pas de jonction ; avec une seule sortie, ne change rien', () => {
    const deuxFins: Process = {
      ...commande,
      links: commande.links.filter((link) => link.id !== 'l3'),
      steps: [...commande.steps],
    };
    deuxFins.links = [...deuxFins.links, { id: 'l7', from: 'facture', to: 'fin' }];
    // facture → fin et colis → … → fin se retrouvent sur la fin : jonction avant la fin.
    expect(makeParallel(deuxFins, 'debut').steps.filter((step) => step.kind === 'parallel')).toHaveLength(2);

    const separees: Process = {
      ...commande,
      steps: [...commande.steps, { id: 'fin2', kind: 'end', title: 'Facturée' }],
      links: [...commande.links.filter((link) => link.id !== 'l3'), { id: 'l7', from: 'facture', to: 'fin2' }],
    };
    expect(makeParallel(separees, 'debut').steps.filter((step) => step.kind === 'parallel')).toHaveLength(1);
    expect(makeParallel(commande, 'facture')).toBe(commande);
  });

  it('ajoute une branche à une étape « En parallèle »', () => {
    const parallel = makeParallel(commande, 'debut');
    const { process: next, stepId } = addParallelBranch(parallel, 'parallele-1');
    expect(next.links.filter((link) => link.from === 'parallele-1').map((link) => link.to)).toEqual([
      'facture',
      'colis',
      stepId,
    ]);
    expect(next.steps.find((step) => step.id === stepId)).toMatchObject({ kind: 'task', title: 'Nouvelle branche' });
  });

  it('fait mener une branche à une autre étape, si elle existe', () => {
    expect(retargetLink(process, 'l3', 'c').links[2]).toEqual({ id: 'l3', from: 'b', to: 'c' });
    expect(retargetLink(process, 'l3', 'zz')).toBe(process);
  });

  it('ajoute une décision Oui / Non après une étape : Non garde la suite, Oui mène à une nouvelle étape', () => {
    const line: Process = { ...process, steps: process.steps.slice(0, 3), links: [process.links[0], process.links[1]] };
    const names = { question: 'Escalader ?', yes: 'Oui', no: 'Non', yesStep: 'Escalader au N3' };
    const { process: next, stepId } = addYesNoDecision(line, 'a', names);
    expect(next.steps.find((step) => step.id === stepId)).toMatchObject({ kind: 'decision', title: 'Escalader ?' });
    const exits = next.links.filter((link) => link.from === stepId);
    expect(exits.find((link) => link.label === 'Non')?.to).toBe('b');
    const yes = exits.find((link) => link.label === 'Oui')!;
    expect(next.steps.find((step) => step.id === yes.to)?.title).toBe('Escalader au N3');
    expect(next.links.find((link) => link.from === 'a')?.to).toBe(stepId);
  });
});
