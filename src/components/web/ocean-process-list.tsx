import { router } from 'expo-router';
import { useMemo, useState } from 'react';

import type { SharedProcess } from '@/backend/shared';
import { splitExamples } from '@/data/examples';
import { useProcessList } from '@/data/process-list';
import { isImported, isInCloud, removeImportedProcess } from '@/data/process-store';
import { useSharedProcesses } from '@/data/shared-store';
import { summarize, type Process } from '@/domain';
import { useT } from '@/i18n';
import { confirmAction } from '@/utils/confirm';

/**
 * Rubrique « Process » de la version web dans le cadre Océan, reprise de la
 * maquette : les filtres en onglets, puis une grille de cartes (mini-schéma
 * animé, nom, source · étapes · acteurs, Simuler, Partager, pastille d'état).
 * Importé seulement par `src/app/process/index.web.tsx`.
 */

const NO_PROCESSES: Process[] = [];
const NO_SHARED: SharedProcess[] = [];
const FILTERS = ['all', 'fix', 'shared', 'examples'] as const;
/** Largeur d'un onglet : celle de `.tb` dans ocean.css. */
const TAB_WIDTH = 132;

type Filter = (typeof FILTERS)[number];
type Item = { process: Process; sharedBy?: string; issues: number };

/** Les cartes d'un filtre : tous (les miens, les partagés, les exemples), à corriger, partagés, exemples. */
export function filterItems(groups: { own: Item[]; shared: Item[]; examples: Item[] }, filter: Filter): Item[] {
  if (filter === 'fix') return [...groups.own, ...groups.shared].filter((item) => item.issues > 0);
  if (filter === 'shared') return groups.shared;
  if (filter === 'examples') return groups.examples;
  return [...groups.own, ...groups.shared, ...groups.examples];
}

export function OceanProcessList() {
  const t = useT();
  const w = t.webProcessList;
  const list = useProcessList();
  const sharedList = useSharedProcesses();
  const [filter, setFilter] = useState<Filter>('all');
  const processes = list.status === 'ready' ? list.processes : NO_PROCESSES;
  const shared = list.status === 'ready' ? sharedList : NO_SHARED;

  const groups = useMemo(() => {
    const { own, examples } = splitExamples(processes);
    const item = (process: Process, sharedBy?: string): Item => {
      const summary = summarize(process);
      return { process, sharedBy, issues: summary.errorCount + summary.warningCount };
    };
    return {
      own: own.map((process) => item(process)),
      shared: shared.map((entry) => item(entry.process, entry.ownerName)),
      examples: examples.map((process) => item(process)),
    };
  }, [processes, shared]);
  const items = filterItems(groups, filter);
  const total = groups.own.length + groups.shared.length;
  // Sélection : seulement mes process importés (ni les exemples, ni ceux partagés avec moi).
  const [selecting, setSelecting] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const deletable = items
    .filter((item) => !item.sharedBy && isImported(item.process.id))
    .map((item) => item.process.id);
  const picked = chosen.filter((id) => deletable.includes(id));
  const toggle = (id: string) =>
    setChosen(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]);
  const stopSelecting = () => {
    setSelecting(false);
    setChosen([]);
  };
  const deletePicked = () =>
    confirmAction(
      w.deleteManyTitle(picked.length),
      w.deleteManyText(picked.length, picked.filter((id) => isInCloud(id)).length),
      w.deleteSelected,
      () => {
        for (const id of picked) removeImportedProcess(id);
        stopSelecting();
      },
      w.cancel,
    );

  return (
    <div className="view stag" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div
        style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <p className="k">{w.count(total, groups.shared.length)}</p>
          <h1 className="h1" style={{ marginTop: 6 }}>
            {w.title}
          </h1>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {groups.own.length > 0 && (
            <button
              type="button"
              className={selecting ? 'btn gh on' : 'btn gh'}
              aria-pressed={selecting}
              onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
              {selecting ? w.cancel : w.select}
            </button>
          )}
          <button type="button" className="btn" onClick={() => router.push('/import')}>
            {w.add}
          </button>
        </div>
      </div>
      <div className="tabs" role="tablist">
        <div className="tind" style={{ transform: `translateX(${FILTERS.indexOf(filter) * TAB_WIDTH}px)` }} />
        {FILTERS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            className={filter === id ? 'tb on' : 'tb'}
            onClick={() => setFilter(id)}>
            {`${t.list.filter[id]} · ${filterItems(groups, id).length}`}
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <div className="card glass" style={{ maxWidth: 560 }}>
          <p className="p">{w.empty}</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
          {items.map((item) => (
            <ProcessCard
              key={item.process.id}
              item={item}
              select={
                selecting && deletable.includes(item.process.id)
                  ? { on: picked.includes(item.process.id), toggle: () => toggle(item.process.id) }
                  : undefined
              }
            />
          ))}
        </div>
      )}
      {selecting && (
        <div className="sel-bar" role="toolbar" aria-label={w.selected(picked.length)}>
          <span>{w.selected(picked.length)}</span>
          <button
            type="button"
            className="btn gh sm"
            disabled={picked.length === deletable.length}
            onClick={() => setChosen(deletable)}>
            {w.selectAll}
          </button>
          <button type="button" className="btn sm danger" disabled={picked.length === 0} onClick={deletePicked}>
            {w.deleteSelected}
          </button>
          <button type="button" className="btn gh sm" onClick={stopSelecting}>
            {w.cancel}
          </button>
        </div>
      )}
    </div>
  );
}

function ProcessCard({ item, select }: { item: Item; select?: { on: boolean; toggle: () => void } }) {
  const t = useT();
  const d = t.webDashboard;
  const { process, sharedBy, issues } = item;
  const summary = summarize(process);
  const source = process.source ? t.sources[process.source] : '';
  const id = process.id;
  const chip = issues > 0 ? 'chip w' : sharedBy ? 'chip n' : 'chip o';
  const label = issues > 0 ? d.issues(issues) : sharedBy ? t.webProcessList.sharedChip : d.noIssue;

  return (
    <div
      className={select?.on ? 'card glass tilt picked' : 'card glass tilt'}
      style={{ cursor: 'default', minHeight: 210, position: 'relative' }}>
      {select && (
        <button
          type="button"
          role="checkbox"
          aria-checked={select.on}
          aria-label={t.webProcessList.selectOne(process.name, select.on)}
          className={select.on ? 'pick on' : 'pick'}
          onClick={select.toggle}
        />
      )}
      <div
        aria-hidden
        style={{
          height: 70,
          borderRadius: 16,
          background: 'linear-gradient(135deg,rgba(0,119,187,.08),rgba(20,168,140,.1))',
          position: 'relative',
          overflow: 'hidden',
        }}>
        <svg width="100%" height="70" viewBox="0 0 300 70" preserveAspectRatio="none">
          <path
            className="mini-flow"
            d="M20 35 H110 V20 H190 V50 H280"
            fill="none"
            stroke="#0077bb"
            strokeWidth="2"
            strokeDasharray="6 6"
            vectorEffect="non-scaling-stroke"
          />
          <rect x="8" y="27" width="24" height="16" rx="5" fill="#0077bb" />
          <rect x="98" y="12" width="24" height="16" rx="5" fill="#fff" stroke="#0077bb" />
          <rect x="178" y="42" width="24" height="16" rx="5" fill="#fff" stroke="#0077bb" />
          <rect x="268" y="27" width="24" height="16" rx="8" fill="#14a88c" />
        </svg>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <button
          type="button"
          className="plain"
          style={{ flex: 1 }}
          onClick={() => router.push({ pathname: '/process/[id]', params: { id } })}>
          <span className="h3" style={{ display: 'block', fontSize: 17 }}>
            {process.name}
          </span>
          <span className="p">
            {sharedBy ? t.card.sharedBy(sharedBy) : d.meta(source, summary.stepCount, summary.actors.length)}
          </span>
        </button>
        <button
          type="button"
          className="ib play"
          aria-label={`${d.simulate} : ${process.name}`}
          onClick={() => router.push({ pathname: '/process/[id]', params: { id, tab: 'simuler' } })}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 5v14l11-7z" fill="currentColor" />
          </svg>
        </button>
        <button
          type="button"
          className="ib small"
          aria-label={`${d.share} : ${process.name}`}
          onClick={() => router.push({ pathname: '/partage/[id]', params: { id } })}>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true">
            <path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6" />
          </svg>
        </button>
      </div>
      <span className={chip} style={{ alignSelf: 'flex-start' }}>
        {label}
      </span>
    </div>
  );
}
