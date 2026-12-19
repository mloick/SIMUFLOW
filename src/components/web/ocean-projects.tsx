import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';

import { listTeam, personName, type TeamMember } from '@/backend/project-team';
import type { SharedProcess } from '@/backend/shared';
import { TeamPanel } from '@/components/team-panel';
import { useCalmMode } from '@/data/calm-setting';
import { useDashboardData } from '@/data/project-dashboard-data';
import { useProcessList } from '@/data/process-list';
import { getCloudId } from '@/data/process-store';
import { projectProcesses, useAllProjects, type ProjectView } from '@/data/project-view';
import { useSharedProcesses } from '@/data/shared-store';
import { projectDashboard, type DashboardProcess, type Process, type ProjectDashboard } from '@/domain';
import { useT } from '@/i18n';
import { initials } from '@/utils/initials';

/**
 * Projets, version web en grand écran (refonte web, étape 4), reprise de la
 * maquette validée : grille de cartes à trois couches, puis la page d'un
 * projet avec trois colonnes (À relire, Correction, Validé) et la matrice
 * process × acteur. Ce fichier n'est importé que par des fichiers `.web.tsx`.
 */

const NO_PROCESSES: Process[] = [];
const NO_SHARED: SharedProcess[] = [];
/** Couleurs des couches du fond vers le haut, comme la maquette. */
const LAYER_COLORS = ['#fbdcc4', '#d4e8f7'];
const TOP_LAYERS = [
  { background: 'linear-gradient(135deg,#0080c8,#005f96)', shadow: 'rgba(0,95,150,.7)' },
  { background: 'linear-gradient(135deg,#14a88c,#0b7d6a)', shadow: 'rgba(11,125,106,.7)' },
];
/** Avatars de l'équipe : le chef en bleu, puis vert, bleu clair, orange. */
const AVATARS = [
  { background: 'linear-gradient(135deg,#0080c8,#005f96)', color: '#fff' },
  { background: '#c8ecdd', color: 'var(--ok)' },
  { background: '#d4e8f7', color: 'var(--link)' },
  { background: '#fbdcc4', color: 'var(--warn)' },
];
const MAX_AVATARS = 4;
const MAX_ACTORS = 6;

type Column = 'relire' | 'correction' | 'valide';
type Cube = 'ok' | 'no' | 'rd' | 'wr';

/** Les process d'un projet et leur identifiant sur le serveur. */
function useProjectSources(projectId: string, own: Process[], shared: SharedProcess[]) {
  return useMemo(
    () =>
      projectProcesses(projectId, own, shared).map((item) => ({
        process: item.process,
        cloudId: item.sharedBy
          ? shared.find((entry) => entry.process.id === item.process.id)?.cloudId
          : getCloudId(item.process.id),
      })),
    [projectId, own, shared],
  );
}

function useLists() {
  const list = useProcessList();
  const shared = useSharedProcesses();
  const ready = list.status === 'ready';
  return { own: ready ? list.processes : NO_PROCESSES, shared: ready ? shared : NO_SHARED };
}

/** La colonne d'un process : à revoir → Correction, validé → Validé, le reste → À relire. */
export function columnOf(status: DashboardProcess['status']): Column {
  if (status === 'a_revoir') return 'correction';
  if (status === 'valide') return 'valide';
  return 'relire';
}

/** Les acteurs du projet, dans l'ordre où ils apparaissent dans ses process. */
export function projectActors(processes: Process[]): string[] {
  const seen: string[] = [];
  for (const process of processes) {
    for (const step of process.steps) {
      if (step.actor && !seen.includes(step.actor)) seen.push(step.actor);
    }
  }
  return seen.slice(0, MAX_ACTORS);
}

/**
 * Une case de la matrice : l'acteur n'a pas d'étape dans ce process (« no »),
 * ou le membre qui joue ce rôle a tout validé (« ok »), a signalé un point
 * (« wr ») ou n'a pas fini (« rd »).
 */
export function cubeOf(item: DashboardProcess, actor: string): Cube {
  if (!item.process.steps.some((step) => step.actor === actor)) return 'no';
  const members = item.overview.members.filter((entry) => entry.member.actor === actor);
  if (members.length === 0) return 'no';
  if (members.some((entry) => entry.toRevise > 0)) return 'wr';
  if (members.every((entry) => entry.state === 'termine')) return 'ok';
  return 'rd';
}

/** Libellé court d'un acteur en tête de colonne : « Préparateur » → « Prépa. ». */
function shortActor(actor: string): string {
  return actor.length > 8 ? `${actor.slice(0, 5)}.` : actor;
}

export function OceanProjects() {
  const t = useT();
  const w = t.webProjects;
  const projects = useAllProjects();
  const { own, shared } = useLists();
  const led = projects.filter((view) => view.role === 'chef');
  const joined = projects.filter((view) => view.role !== 'chef');

  return (
    <div className="view stag" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div
        style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <p className="k">{w.kicker}</p>
          <h1 className="h1" style={{ marginTop: 6 }}>
            {w.title}
          </h1>
        </div>
        <button type="button" className="btn" onClick={() => router.push('/projet/nouveau')}>
          {w.newProject}
        </button>
      </div>
      {projects.length === 0 ? (
        <div className="card glass refl" style={{ padding: 24, maxWidth: 560 }}>
          <p className="p">{w.empty}</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))', gap: 18 }}>
          {[...led, ...joined].map((view, index) => (
            <ProjectCard key={view.project.id} view={view} index={index} own={own} shared={shared} />
          ))}
        </div>
      )}
    </div>
  );
}

function ProjectCard({
  view,
  index,
  own,
  shared,
}: {
  view: ProjectView;
  index: number;
  own: Process[];
  shared: SharedProcess[];
}) {
  const w = useT().webProjects;
  const sources = useProjectSources(view.project.id, own, shared);
  const data = useDashboardData(sources);
  const board = data.status === 'ready' ? projectDashboard(data.inputs) : null;
  const total = sources.length;
  const done = board?.counts.valide ?? 0;
  const layers = Math.max(1, Math.min(3, total));
  const top = TOP_LAYERS[index % TOP_LAYERS.length];
  const role = view.role === 'chef' ? w.chef : w.collaborator(view.chefName);
  const open = () => router.push({ pathname: '/projet/[id]', params: { id: view.project.id } });

  return (
    <button
      type="button"
      className="card glass tilt refl"
      onClick={open}
      style={{ padding: 24, border: '1px solid rgba(255,255,255,.8)', textAlign: 'left' }}>
      <div style={{ height: 120, position: 'relative', perspective: 800 }}>
        {layers >= 3 && <Layer left="10%" right="30%" top={10} z={-40} background={LAYER_COLORS[0]} />}
        {layers >= 2 && <Layer left="15%" right="25%" top={30} z={-10} background={LAYER_COLORS[1]} />}
        <Layer left="20%" right="20%" top={50} z={20} background={top.background} shadow={top.shadow} />
      </div>
      <span className="h2 ellipsis">{view.project.name}</span>
      <span className="p">{w.meta(total, role)}</span>
      <div style={{ height: 8, borderRadius: 4, background: 'rgba(0,119,187,.12)', overflow: 'hidden' }}>
        <div
          style={{
            width: `${total ? Math.round((done / total) * 100) : 0}%`,
            height: '100%',
            background: 'linear-gradient(90deg,#14a88c,#0077bb)',
          }}
        />
      </div>
      <span className="p" style={{ fontSize: 13 }}>
        {board ? w.validated(done, total) : w.loading}
      </span>
    </button>
  );
}

function Layer(props: { left: string; right: string; top: number; z: number; background: string; shadow?: string }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: props.left,
        right: props.right,
        top: props.top,
        height: 70,
        borderRadius: 14,
        background: props.background,
        transform: `rotateX(30deg) translateZ(${props.z}px)`,
        boxShadow: props.shadow ? `0 20px 30px -14px ${props.shadow}` : undefined,
      }}
    />
  );
}

/** L'équipe du projet, lue sur le serveur ; vide tant que rien n'est revenu ou hors ligne. */
function useTeam(projectId: string): TeamMember[] {
  const [team, setTeam] = useState<TeamMember[]>([]);
  useEffect(() => {
    let alive = true;
    listTeam(projectId).then(
      (members) => alive && setTeam(members),
      () => alive && setTeam([]),
    );
    return () => {
      alive = false;
    };
  }, [projectId]);
  return team;
}

export function OceanProject({ view }: { view: ProjectView }) {
  const t = useT();
  const w = t.webProjects;
  const { own, shared } = useLists();
  const sources = useProjectSources(view.project.id, own, shared);
  const data = useDashboardData(sources);
  const board = data.status === 'ready' ? projectDashboard(data.inputs) : null;
  const team = useTeam(view.project.id);
  const teamRef = useRef<HTMLDivElement>(null);
  const chef = team.find((member) => member.role === 'chef');
  const chefName = chef ? personName(chef) : view.role === 'chef' ? w.you : view.chefName;
  const ordered = [...team].sort((a, b) => (a.role === 'chef' ? -1 : b.role === 'chef' ? 1 : 0));
  const extra = ordered.length - MAX_AVATARS;
  const id = view.project.id;

  return (
    <div className="view stag" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 280 }}>
          <button type="button" className="btn gh sm" onClick={() => router.navigate('/projets')}>
            {w.back}
          </button>
          <h1 className="h1" style={{ marginTop: 10 }}>
            {view.project.name}
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10 }}>
            {ordered.slice(0, MAX_AVATARS).map((member, index) => (
              <span
                key={member.id}
                title={personName(member)}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  ...AVATARS[index % AVATARS.length],
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  font: '400 12px PlusJakartaSans_800ExtraBold,var(--f)',
                }}>
                {initials(personName(member))}
              </span>
            ))}
            {chefName && (
              <span className="p" style={{ marginLeft: 6 }}>
                {extra > 0 ? `${w.more(extra)} · ` : ''}
                {w.chefIs(chefName)}
              </span>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn gh"
            onClick={() => router.push({ pathname: '/projet/ajouter/[id]', params: { id } })}>
            {w.add}
          </button>
          {view.role === 'chef' && (
            <button
              type="button"
              className="btn gh"
              onClick={() => router.push({ pathname: '/projet/nouveau', params: { id } })}>
              {w.edit}
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => teamRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            {w.share}
          </button>
        </div>
      </div>
      {sources.length === 0 ? (
        <div className="card glass refl" style={{ padding: 24 }}>
          <p className="p">{w.noProcess}</p>
        </div>
      ) : (
        <div className="proj-grid">
          <Board board={board} />
          <Matrix board={board} />
        </div>
      )}
      <div ref={teamRef} className="card glass" style={{ padding: 20, gap: 10 }}>
        <TeamPanel projectId={id} role={view.role} />
      </div>
    </div>
  );
}

function openProcess(process: Process) {
  router.push({ pathname: '/process/[id]', params: { id: process.id } });
}

/** Les trois colonnes de la maquette ; chaque carte dit ce qui manque. */
function Board({ board }: { board: ProjectDashboard | null }) {
  const w = useT().webProjects;
  const calm = useCalmMode();
  const columns: { id: Column; chip: string }[] = [
    { id: 'relire', chip: 'chip n' },
    { id: 'correction', chip: 'chip w' },
    { id: 'valide', chip: 'chip o' },
  ];
  const detail = (item: DashboardProcess, column: Column): string => {
    if (column === 'correction') {
      const issue = board?.issues.find((entry) => entry.process.id === item.process.id);
      return issue?.comment || issue?.step.title || '';
    }
    if (column === 'valide') return w.reviewed(item.overview.doneCount, item.overview.members.length);
    const waiting = item.overview.members.filter((entry) => entry.state !== 'termine');
    return w.mustReview(waiting.map((entry) => entry.member.name.split(' ')[0]));
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, alignContent: 'start' }}>
      {columns.map(({ id, chip }) => {
        const items = (board?.processes ?? []).filter((item) => columnOf(item.status) === id);
        return (
          <div key={id} className="card glass" style={{ gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <p className="k">{w.columns[id]}</p>
              <span className={chip}>{board ? items.length : '…'}</span>
            </div>
            {items.map((item) => (
              <button
                key={item.process.id}
                type="button"
                className={calm ? 'card' : 'card tilt'}
                onClick={() => openProcess(item.process)}
                style={{ background: '#fff', padding: 14, border: 0, textAlign: 'left' }}>
                <span className="h3">{item.process.name}</span>
                <span className="p" style={{ fontSize: 13 }}>
                  {detail(item, id)}
                </span>
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** La matrice process × acteur, avec la prochaine action. */
function Matrix({ board }: { board: ProjectDashboard | null }) {
  const w = useT().webProjects;
  const processes = board?.processes ?? [];
  const actors = projectActors(processes.map((item) => item.process));
  const waiting = processes
    .flatMap((item) =>
      item.overview.members.filter((entry) => entry.state !== 'termine').map((entry) => ({ item, entry })),
    )
    .at(0);
  const labels: Record<Cube, string> = { ok: w.ok, no: '', rd: w.toReview, wr: '!' };

  return (
    <div className="card glass refl" style={{ gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <p className="k">{w.matrix}</p>
        {board && <span className="chip o">{board.percent} %</span>}
      </div>
      {!board ? (
        <p className="p">{w.loading}</p>
      ) : actors.length === 0 ? (
        <p className="p" style={{ fontSize: 13 }}>
          {w.noMembers}
        </p>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `120px repeat(${actors.length}, minmax(0, 1fr))`,
            gap: 10,
            alignItems: 'center',
            perspective: 600,
          }}>
          <span />
          {actors.map((actor) => (
            <span key={actor} className="k ellipsis" title={actor} style={{ textAlign: 'center' }}>
              {shortActor(actor)}
            </span>
          ))}
          {processes.map((item) => (
            <MatrixRow key={item.process.id} item={item} actors={actors} labels={labels} />
          ))}
        </div>
      )}
      {board && actors.length > 0 && (
        <p className="p" style={{ fontSize: 13 }}>
          {board.expected === 0
            ? w.noMembers
            : waiting
              ? w.next(waiting.entry.member.name.split(' ')[0], waiting.item.process.name)
              : w.allDone}
        </p>
      )}
    </div>
  );
}

function MatrixRow({
  item,
  actors,
  labels,
}: {
  item: DashboardProcess;
  actors: string[];
  labels: Record<Cube, string>;
}) {
  return (
    <>
      <span className="p ellipsis" title={item.process.name} style={{ fontSize: 13 }}>
        {item.process.name}
      </span>
      {actors.map((actor) => {
        const cube = cubeOf(item, actor);
        return (
          <span key={actor} className={`cube ${cube}`}>
            {labels[cube]}
          </span>
        );
      })}
    </>
  );
}
