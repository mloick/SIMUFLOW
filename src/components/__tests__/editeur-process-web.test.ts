/**
 * Test : la phrase « En clair » de l'onglet Après de l'éditeur de process web.
 */

import { describe, expect, it } from '@jest/globals';

import { afterSentence } from '@/components/web/ocean-process-editor';
import type { Process } from '@/domain';
import { getT } from '@/i18n';

const process: Process = {
  id: 'p',
  name: 'Incident',
  steps: [
    { id: 'a', kind: 'task', title: 'Analyser' },
    { id: 'b', kind: 'decision', title: 'Résolu ?' },
    { id: 'c', kind: 'end', title: 'Clore' },
    { id: 'd', kind: 'task', title: 'Escalader au N3' },
  ],
  links: [
    { id: 'l1', from: 'a', to: 'b' },
    { id: 'l2', from: 'b', to: 'c', label: 'Oui' },
    { id: 'l3', from: 'b', to: 'd', label: 'Non' },
  ],
};

describe('Éditeur de process, version web', () => {
  const w = getT().webProcessEditor;

  it('dit la suite d’une étape simple', () => {
    expect(afterSentence(process, process.steps[0], w)).toBe('Après « Analyser », on passe à « Résolu ? ».');
  });

  it('dit chaque cas d’une décision', () => {
    expect(afterSentence(process, process.steps[1], w)).toBe(
      '« Résolu ? » est une question : si « Oui », on passe à « Clore », si « Non », on passe à « Escalader au N3 ».',
    );
  });

  it('dit quand le parcours s’arrête', () => {
    expect(afterSentence(process, process.steps[2], w)).toBe('Après « Clore », le parcours s’arrête.');
  });
});
