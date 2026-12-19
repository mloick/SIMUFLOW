import { router } from 'expo-router';
import { useMemo, useState } from 'react';

import { useSession } from '@/backend/auth';
import type { SharedProcess } from '@/backend/shared';
import { useCalmMode } from '@/data/calm-setting';
import { splitExamples } from '@/data/examples';
import { useSavedForms } from '@/data/form-store';
import { usePendingParts, type PendingPart } from '@/data/pending-parts';
import { useDashboardData } from '@/data/project-dashboard-data';
import { useProcessList } from '@/data/process-list';
import { getCloudId } from '@/data/process-store';
import { projectProcesses, useAllProjects, type ProjectView } from '@/data/project-view';
import { useMyProfile } from '@/data/profile-store';
import { useSharedProcesses } from '@/data/shared-store';
import { useTrackings } from '@/data/tracking-store';
import { projectDashboard, summarize, type DashboardProcess, type Process } from '@/domain';
import { getLocale, useT } from '@/i18n';
import { workingDaysBetween } from '@/tracking/calendar';
import { slaClock } from '@/tracking/delays';
import { formatMoment } from '@/tracking/format';
import { currentStep, type Tracking } from '@/tracking/tracking';

/**
 * Tableau de bord de la version web, à l'identique de la maquette Océan :
 * bonjour, la partie à valider, quatre chiffres, la demande à reprendre, le
 * projet en couches 3D et les process récents. Tout vient des vraies
 * données ; rien n'est écrit. Éléments du navigateur, sous le cadre `.sfw`.
 */

const NO_PROCESSES: Process[] = [];
const NO_SHARED: SharedProcess[] = [];
/** Process montrés dans « Vos process récents ». */
const RECENT_SHOWN = 4;
/** Couches du projet : quatre process au plus, comme la maquette. */
const LAYERS = 4;

export function OceanDashboard() {
  const t = useT();
  const d = t.webDashboard;
  const session = useSession();
  const profile = useMyProfile();
  const list = useProcessList();
  const sharedAll = useSharedProcesses();
  const projects = useAllProjects();
  const forms = useSavedForms();
  const trackings = useTrackings();

  const processes = list.status === 'ready' ? list.processes : NO_PROCESSES;
  const shared = list.status === 'ready' ? sharedAll : NO_SHARED;
  const { own, examples } = splitExamples(processes);
  const mine = [...own, ...shared.map((entry) => entry.process)];
  const toFix = mine.filter((process) => {
    const summary = summarize(process);
    return summary.errorCount + summary.warningCount > 0;
  }).length;
  const parts = usePendingParts(session ? shared : NO_SHARED);
  const pending = parts ?? [];

  const allProcesses = [...processes, ...shared.map((entry) => entry.process)];
  const resume = trackings
    .filter((tracking) => !tracking.finishedAt)
    .map((tracking) => ({ tracking, process: allProcesses.find((item) => item.id === tracking.processId) }))
    .find((entry): entry is { tracking: Tracking; process: Process } => !!entry.process);

  const firstName = profile.status === 'ready' && profile.profile ? profile.profile.firstName.trim() : '';
  const today = new Date().toLocaleDateString(getLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
  const recent = [...own, ...shared.map((entry) => entry.process), ...examples].slice(0, RECENT_SHOWN);
  const sharedBy = new Map(shared.map((entry) => [entry.process.id, entry.ownerName]));
  const project = projects.find((view) => own.some((p) => p.projectId === view.project.id)) ?? projects[0];

  return (
    <div className="scrollv">
      <div className="view stag" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
          }}>
          <div>
            <p className="k">{today}</p>
            <h1 className="h1" style={{ marginTop: 6 }}>
              {d.hello(firstName)}
            </h1>
          </div>
          <p className="p">{d.waiting(pending.length + toFix)}</p>
        </div>

        <div className="dash-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <ValidateCard part={pending[0]} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
              <Tile value={mine.length} label={d.processes} onPress={() => router.navigate('/process')} />
              <Tile value={projects.length} label={d.projects} onPress={() => router.navigate('/projets')} />
              <Tile value={toFix} label={d.toFix(toFix)} warm={toFix > 0} onPress={() => router.navigate('/process')} />
              <Tile value={forms.length} label={d.forms} onPress={() => router.navigate('/formulaires')} />
            </div>
            <ResumeCard entry={resume} />
          </div>
          {project ? <ProjectLayers view={project} own={own} shared={shared} /> : <NoProject />}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="h2">{d.recent}</h2>
          <button type="button" className="btn gh sm" onClick={() => router.navigate('/process')}>
            {d.seeAll}
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
          {recent.map((process) => (
            <RecentCard key={process.id} process={process} sharedBy={sharedBy.get(process.id)} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Tile({ value, label, warm, onPress }: { value: number; label: string; warm?: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      className="card glass tilt"
      onClick={onPress}
      style={{ padding: 16, gap: 2, background: warm ? 'rgba(253,238,223,.8)' : undefined }}>
      <span className="num" style={{ color: warm ? 'var(--warn)' : undefined }}>
        {value}
      </span>
      <span className="p" style={{ color: warm ? 'var(--warn)' : undefined }}>
        {label}
      </span>
    </button>
  );
}

/** La carte sombre « À valider pour vous » : ma première partie pas encore relue, ou rien à valider. */
function ValidateCard({ part }: { part: PendingPart | undefined }) {
  const t = useT();
  const d = t.webDashboard;
  const glow = (
    <div
      style={{
        position: 'absolute',
        right: -60,
        top: -80,
        width: 260,
        height: 260,
        borderRadius: '50%',
        background: 'radial-gradient(circle,rgba(92,184,238,.45),transparent 70%)',
      }}
    />
  );
  if (!part) {
    return (
      <div className="card deep">
        {glow}
        <p className="k" style={{ color: '#a9cde8' }}>
          {d.toValidate}
        </p>
        <p className="h2" style={{ color: '#fff' }}>
          {d.nothingTitle}
        </p>
        <p className="p" style={{ color: '#c9dcec' }}>
          {d.nothingText}
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
          <button type="button" className="btn" onClick={() => router.navigate('/import')}>
            {d.importProcess}
          </button>
          <button type="button" className="btn gh" onClick={() => router.navigate('/projets')}>
            {d.seeProjects}
          </button>
        </div>
      </div>
    );
  }
  const { shared, steps } = part;
  const id = shared.process.id;
  const openPart = () => router.push({ pathname: '/ma-partie/[id]', params: { id } });
  return (
    <div className="card deep">
      {glow}
      <p className="k" style={{ color: '#a9cde8' }}>
        {d.toValidate}
      </p>
      <p className="h2" style={{ color: '#fff' }}>
        {d.yourPart(shared.process.name, shared.actor)}
      </p>
      <p className="p" style={{ color: '#c9dcec' }}>
        {d.partSteps(
          steps.map((step) => step.title || t.untitled),
          shared.ownerName,
          formatMoment(shared.updatedAt, t),
        )}
      </p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
        <button type="button" className="btn" onClick={openPart}>
          {d.validate}
        </button>
        <button
          type="button"
          className="btn gh"
          onClick={() => router.push({ pathname: '/process/[id]', params: { id } })}>
          {d.reread}
        </button>
        <button type="button" className="btn gh" onClick={openPart}>
          {d.askFix}
        </button>
      </div>
    </div>
  );
}

/** « Reprendre le suivi » : la dernière demande suivie pas terminée, avec l'anneau des jours écoulés. */
function ResumeCard({ entry }: { entry: { tracking: Tracking; process: Process } | undefined }) {
  const t = useT();
  const d = t.webDashboard;
  if (!entry) {
    return (
      <div className="card glass" style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
        <Ring label="J+0" ratio={0} />
        <div style={{ flex: 1 }}>
          <p className="k">{d.resume}</p>
          <p className="h2">{d.noResume}</p>
          <p className="p">{d.noResumeText}</p>
        </div>
      </div>
    );
  }
  const { tracking, process } = entry;
  const now = new Date();
  const step = currentStep(tracking);
  const title = process.steps.find((item) => item.id === step?.stepId)?.title ?? t.untitled;
  const clock = slaClock(tracking, now);
  const elapsed = Math.floor(workingDaysBetween(new Date(tracking.startedAt), now));
  const ratio = clock ? clock.ratio : tracking.steps.length / Math.max(process.steps.length, 1);
  const detail = [t.list.resumeStep(tracking.steps.length, title), clock && d.slaLeft(Math.ceil(clock.remaining))]
    .filter(Boolean)
    .join(' · ');
  const open = () => router.push({ pathname: '/suivi/[id]', params: { id: tracking.id } });
  return (
    <div className="card glass" style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
      <Ring label={`J+${elapsed}`} ratio={ratio} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p className="k">{d.resume}</p>
        <p className="h2">{process.name}</p>
        <p className="p">{detail}</p>
      </div>
      <button type="button" className="btn" onClick={open}>
        {d.resumeButton}
      </button>
    </div>
  );
}

/** Périmètre du cercle de rayon 38 de l'anneau. */
const RING_LENGTH = 239;

function Ring({ label, ratio }: { label: string; ratio: number }) {
  const filled = Math.min(Math.max(ratio, 0), 1);
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true" style={{ flex: 'none' }}>
      <circle cx="48" cy="48" r="38" fill="none" stroke="rgba(0,119,187,.12)" strokeWidth="11" />
      <circle
        className="ring"
        cx="48"
        cy="48"
        r="38"
        fill="none"
        stroke="url(#sfw-gr1)"
        strokeWidth="11"
        strokeLinecap="round"
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - filled)}
        transform="rotate(-90 48 48)"
      />
      <defs>
        <linearGradient id="sfw-gr1">
          <stop offset="0" stopColor="#14a88c" />
          <stop offset="1" stopColor="#0077bb" />
        </linearGradient>
      </defs>
      <text x="48" y="54" textAnchor="middle" className="ring-text">
        {label}
      </text>
    </svg>
  );
}

/** Pastille de l'état d'un process dans le projet, aux couleurs de la maquette. */
export function statusChip(status: DashboardProcess['status']): string {
  if (status === 'a_revoir') return 'chip w';
  if (status === 'valide') return 'chip o';
  return 'chip n';
}

/** Le projet en couches : un process par couche, la dernière en bleu ; la souris incline la pile. */
function ProjectLayers({ view, own, shared }: { view: ProjectView; own: Process[]; shared: SharedProcess[] }) {
  const t = useT();
  const d = t.webDashboard;
  const calm = useCalmMode();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const items = useMemo(
    () =>
      projectProcesses(view.project.id, own, shared).map((item) => ({
        process: item.process,
        cloudId: item.sharedBy
          ? shared.find((entry) => entry.process.id === item.process.id)?.cloudId
          : getCloudId(item.process.id),
      })),
    [view.project.id, own, shared],
  );
  const data = useDashboardData(items);
  const board = data.status === 'ready' ? projectDashboard(data.inputs) : null;
  const byId = new Map((board?.processes ?? []).map((item) => [item.process.id, item]));
  const layers = items.slice(0, LAYERS);
  const open = () => router.push({ pathname: '/projet/[id]', params: { id: view.project.id } });

  return (
    <div
      className="card glass refl"
      style={{ padding: 22, overflow: 'hidden' }}
      onMouseMove={(event) => {
        if (calm) return;
        const box = event.currentTarget.getBoundingClientRect();
        setTilt({
          ry: ((event.clientX - box.left) / box.width - 0.5) * 16,
          rx: -((event.clientY - box.top) / box.height - 0.5) * 12,
        });
      }}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <p className="k ellipsis">{d.project(view.project.name)}</p>
        {board && <span className="chip n">{d.validatedOf(board.counts.valide, items.length)}</span>}
      </div>
      <div className="hero">
        <div className="hstack" style={{ transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)` }}>
          {layers.map((item, index) => {
            const z = -60 + (index * 120) / Math.max(LAYERS - 1, 1);
            const last = index === layers.length - 1;
            const state = byId.get(item.process.id);
            const label = state ? d.status[state.status] : d.loading;
            const style = {
              top: index * 70,
              height: 100,
              transform: `translateZ(${z}px) rotateX(14deg)`,
              cursor: 'pointer',
              textAlign: 'left' as const,
            };
            if (last) {
              const members = state?.overview.members.length ?? 0;
              return (
                <button key={item.process.id} type="button" className="hl layer-top" style={style} onClick={open}>
                  <p className="k ellipsis" style={{ color: '#e3f1fb' }}>
                    {item.process.name}
                  </p>
                  <p className="h3" style={{ color: '#fff', marginTop: 6 }}>
                    {state && members > 0 ? d.actorsDone(state.overview.doneCount, members) : label}
                  </p>
                </button>
              );
            }
            return (
              <button
                key={item.process.id}
                type="button"
                className="hl layer"
                style={{ ...style, background: `rgba(255,255,255,${0.92 + index * 0.02})` }}
                onClick={open}>
                <p className="k ellipsis">{item.process.name}</p>
                <span className={state ? statusChip(state.status) : 'chip n'} style={{ marginTop: 8 }}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="p" style={{ fontSize: 13 }}>
        {d.layersHint}
      </p>
    </div>
  );
}

function NoProject() {
  const d = useT().webDashboard;
  return (
    <div className="card glass refl" style={{ padding: 22, justifyContent: 'center' }}>
      <p className="k">{d.noProjectTitle}</p>
      <p className="p">{d.noProject}</p>
      <button
        type="button"
        className="btn"
        style={{ alignSelf: 'flex-start' }}
        onClick={() => router.push('/projet/nouveau')}>
        {d.newProject}
      </button>
    </div>
  );
}

/** Une carte de « Vos process récents » : source, Simuler, Partager, nom, chiffres et diagnostic. */
function RecentCard({ process, sharedBy }: { process: Process; sharedBy?: string }) {
  const t = useT();
  const d = t.webDashboard;
  const summary = summarize(process);
  const issues = summary.errorCount + summary.warningCount;
  const source = process.source ? t.sources[process.source] : '';
  const id = process.id;
  return (
    <div className="card glass tilt" style={{ cursor: 'default' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="chip n">{sharedBy ? t.card.sharedBy(sharedBy) : source || t.sources.texte}</span>
        <div style={{ flex: 1 }} />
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
      <button
        type="button"
        className="plain"
        onClick={() => router.push({ pathname: '/process/[id]', params: { id } })}>
        <span className="h3" style={{ display: 'block', fontSize: 17 }}>
          {process.name}
        </span>
        <span className="p">{d.meta(source, summary.stepCount, summary.actors.length)}</span>
      </button>
      <span className={issues > 0 ? 'chip w' : 'chip o'} style={{ alignSelf: 'flex-start' }}>
        {issues > 0 ? d.issues(issues) : d.noIssue}
      </span>
    </div>
  );
}
