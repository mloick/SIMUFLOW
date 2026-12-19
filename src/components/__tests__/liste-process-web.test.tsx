/**
 * Test : les filtres de la liste des process de la version web.
 */

import { describe, expect, it } from '@jest/globals';

import { filterItems } from '@/components/web/ocean-process-list';
import type { Process } from '@/domain';

const item = (id: string, issues = 0, sharedBy?: string) => ({ process: { id } as Process, issues, sharedBy });

describe('Liste des process, version web', () => {
  const groups = {
    own: [item('a'), item('b', 2)],
    shared: [item('c', 1, 'Camille')],
    examples: [item('d')],
  };
  const ids = (filter: Parameters<typeof filterItems>[1]) => filterItems(groups, filter).map((it) => it.process.id);

  it('range les process selon le filtre', () => {
    expect(ids('all')).toEqual(['a', 'b', 'c', 'd']);
    expect(ids('fix')).toEqual(['b', 'c']);
    expect(ids('shared')).toEqual(['c']);
    expect(ids('examples')).toEqual(['d']);
  });
});
