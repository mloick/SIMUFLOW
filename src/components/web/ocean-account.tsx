import { router } from 'expo-router';
import { useState } from 'react';

import { deleteAccount, requestPasswordReset, signOut, useSession } from '@/backend/auth';
import { recoveryUrl } from '@/components/reset-password-form';
import { useSavedForms } from '@/data/form-store';
import { useImportedProcesses } from '@/data/process-store';
import { updateMyProfile, useMyProfile } from '@/data/profile-store';
import { useAllProjects } from '@/data/project-view';
import { displayName, profileProblem, type Profile, type ProfileRole } from '@/domain';
import { useT } from '@/i18n';
import { initials } from '@/utils/initials';

/**
 * Le compte, version web dans le cadre Océan (page « Compte » de la
 * maquette) : l'avatar, les chiffres, « Se déconnecter » ; le profil que voit
 * l'équipe ; le mot de passe ; la suppression du compte, confirmée deux fois.
 * Importé seulement par `src/app/profil.web.tsx`, avec un compte connecté.
 */

const ROLES: ProfileRole[] = ['chef_de_projet', 'collaborateur'];

export function OceanAccount({ email }: { email: string }) {
  const t = useT();
  const w = t.webAccount;
  const state = useMyProfile();
  const profile = state.status === 'ready' ? state.profile : null;
  const processes = useImportedProcesses().length;
  const projects = useAllProjects().length;
  const forms = useSavedForms().length;
  const name = accountName(profile, email);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<{ ok: boolean; message?: string }>, done?: string) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    const result = await action();
    setBusy(false);
    if (!result.ok) setError(result.message ?? t.profil.deleteFailed);
    else if (done) setMessage(done);
  };

  return (
    <div className="view stag account-grid">
      <div className="card glass refl" style={{ alignItems: 'center', textAlign: 'center', padding: 28, gap: 12 }}>
        <div className="avatar-3d">{initials(name)}</div>
        <p className="h2">{name}</p>
        {profile?.role && <p className="p">{t.roles[profile.role]}</p>}
        <span className="chip o">{w.verified}</span>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 8,
            width: '100%',
            marginTop: 6,
          }}>
          {[
            [processes, w.processes],
            [projects, w.projects],
            [forms, w.forms],
          ].map(([count, label]) => (
            <div key={label} className="card stat-card">
              <span style={{ font: '400 22px PlusJakartaSans_800ExtraBold,var(--f)' }}>{count}</span>
              <span className="p" style={{ fontSize: 12.5 }}>
                {label}
              </span>
            </div>
          ))}
        </div>
        <button type="button" className="btn gh" style={{ width: '100%' }} disabled={busy} onClick={() => run(signOut)}>
          {t.profil.signOut}
        </button>
        <button
          type="button"
          className="btn gh sm"
          onClick={() => router.push({ pathname: '/profil', params: { tous: '1' } })}>
          {w.more}
        </button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {state.status === 'ready' && <ProfileCard key={profile?.username ?? 'new'} profile={profile} email={email} />}
        {state.status === 'error' && (
          <div className="card glass" style={{ gap: 10 }}>
            <p className="k">{w.profile}</p>
            <p className="p" role="alert">
              {state.message}
            </p>
            <button type="button" className="btn gh sm" style={{ alignSelf: 'flex-start' }} onClick={state.reload}>
              {t.common.retry}
            </button>
          </div>
        )}
        <div className="card glass" style={{ gap: 10 }}>
          <p className="k">{w.security}</p>
          <div className="row-between">
            <span className="h3">{w.password}</span>
            <button
              type="button"
              className="btn gh sm"
              disabled={busy}
              onClick={() => run(() => requestPasswordReset(email, recoveryUrl()), w.resetSent(email))}>
              {w.change}
            </button>
          </div>
          <div className="row-between">
            <span className="h3">{w.sync}</span>
            <span className="chip o">{w.synced}</span>
          </div>
          {message && <p className="p">{message}</p>}
          {error && (
            <p className="p" role="alert" style={{ color: 'var(--warn)' }}>
              {error}
            </p>
          )}
        </div>
        <div className="card glass danger-card">
          <p className="k" style={{ color: 'var(--warn)' }}>
            {w.danger}
          </p>
          {confirm ? (
            <>
              <p className="h3">{t.profil.deleteConfirmTitle}</p>
              <p className="p">{t.profil.deleteConfirmText}</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn gh sm" onClick={() => setConfirm(false)}>
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  className="btn gh sm"
                  style={{ color: 'var(--warn)' }}
                  disabled={busy}
                  onClick={() => run(deleteAccount)}>
                  {t.profil.deleteConfirmLabel}
                </button>
              </div>
            </>
          ) : (
            <div className="row-between">
              <span className="p">{w.deleteText}</span>
              <button
                type="button"
                className="btn gh sm"
                style={{ color: 'var(--warn)' }}
                onClick={() => setConfirm(true)}>
                {t.profil.deleteAccount}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Le profil que voit l'équipe : prénom, nom, poste ; l'e-mail est celui du compte. */
function ProfileCard({ profile, email }: { profile: Profile | null; email: string }) {
  const t = useT();
  const w = t.webAccount;
  const reload = useMyProfile().reload;
  const [firstName, setFirstName] = useState(profile?.firstName ?? '');
  const [lastName, setLastName] = useState(profile?.lastName ?? '');
  const [role, setRole] = useState<ProfileRole | ''>(profile?.role ?? '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  const save = async () => {
    const next: Profile = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      username: profile?.username ?? '',
      ...(role ? { role } : {}),
    };
    const problem = profileProblem(next);
    if (problem) return setNote({ text: problem, error: true });
    setBusy(true);
    try {
      await updateMyProfile(next);
      reload();
      setNote({ text: w.saved, error: false });
    } catch (cause) {
      setNote({ text: cause instanceof Error ? cause.message : t.profileForm.failed, error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card glass" style={{ gap: 12 }}>
      <p className="k">{w.profile}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        <div className="fld">
          <label htmlFor="pf-first">{w.firstName}</label>
          <input id="pf-first" value={firstName} onChange={(event) => setFirstName(event.currentTarget.value)} />
        </div>
        <div className="fld">
          <label htmlFor="pf-last">{w.lastName}</label>
          <input id="pf-last" value={lastName} onChange={(event) => setLastName(event.currentTarget.value)} />
        </div>
        <div className="fld">
          <label htmlFor="pf-role">{w.role}</label>
          <select
            id="pf-role"
            value={role}
            onChange={(event) => setRole(event.currentTarget.value as ProfileRole | '')}>
            <option value="">{w.noRole}</option>
            {ROLES.map((item) => (
              <option key={item} value={item}>
                {t.roles[item]}
              </option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label htmlFor="pf-email">{w.email}</label>
          <input id="pf-email" value={email} readOnly />
        </div>
      </div>
      <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={save}>
        {w.save}
      </button>
      {note && (
        <p
          className="p"
          role={note.error ? 'alert' : undefined}
          style={note.error ? { color: 'var(--warn)' } : undefined}>
          {note.text}
        </p>
      )}
    </div>
  );
}

/** Le compte de la session, pour la page web ; `null` sans compte. */
/** Le nom affiché : prénom et nom du profil, sinon l'e-mail du compte. */
export function accountName(profile: Profile | null, email: string): string {
  return (profile && displayName(profile).trim()) || email;
}

export function useAccountEmail(): string | null {
  const session = useSession();
  return session ? (session.user.email ?? '') : null;
}
