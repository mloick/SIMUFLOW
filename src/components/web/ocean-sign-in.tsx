import { useState } from 'react';

import { signIn, signUp } from '@/backend/auth';
import { checkCredentials } from '@/backend/auth-messages';
import { ResetPasswordForm } from '@/components/reset-password-form';
import { OceanLogoTile } from '@/components/web/ocean-icons';
import { useCalmMode } from '@/data/calm-setting';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useT } from '@/i18n';

/**
 * Connexion, version web sur grand écran (refonte web, étape 8), reprise de
 * la maquette : à gauche, le chemin en S du logo en 3D légère (il se trace,
 * un jeton le parcourt, la souris l'incline) et la phrase qui dit à quoi sert
 * SimuFlow ; à droite, une carte de verre avec « Se connecter » / « Créer un
 * compte ». La connexion est la vraie (`signIn`, `signUp`). Importé seulement
 * par `src/app/connexion.web.tsx`.
 */

/** Le chemin en S, dans le repère 600 × 420 de la maquette. */
const S_PATH = 'M60 60 H420 A75 75 0 0 1 420 210 H180 A75 75 0 0 0 180 360 H520';

type Mode = 'connexion' | 'creation' | 'oubli';

export function OceanSignIn({ onDone }: { onDone: () => void }) {
  const t = useT();
  const w = t.webSignIn;
  const dark = useColorScheme() === 'dark';
  const calm = useCalmMode();
  const [mode, setMode] = useState<Mode>('connexion');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkMail, setCheckMail] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const creating = mode === 'creation';
  const [c1, c2, c3, c4, c5] = w.chips;

  const submit = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    const problem = checkCredentials({ email, password }, creating ? 'creation' : 'connexion');
    setError(problem);
    if (problem) return;
    setBusy(true);
    const result = await (creating ? signUp : signIn)({ email, password });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    if (result.needsConfirmation) return setCheckMail(true);
    onDone();
  };
  const choose = (next: Mode) => {
    setMode(next);
    setError(null);
    setCheckMail(false);
  };

  let form;
  if (mode === 'oubli') {
    form = (
      <div className="ocean-rn">
        <ResetPasswordForm initialEmail={email} onCancel={() => choose('connexion')} />
      </div>
    );
  } else if (checkMail) {
    form = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }} className="stag">
        <h2 className="h2">{t.signIn.checkMail}</h2>
        <p className="p">{t.signIn.confirmSent(email.trim())}</p>
        <button type="button" className="btn" onClick={() => choose('connexion')}>
          {t.common.signIn}
        </button>
      </div>
    );
  } else {
    form = (
      <form key={mode} style={{ display: 'flex', flexDirection: 'column', gap: 14 }} className="stag" onSubmit={submit}>
        <h2 className="h2">{creating ? w.createTitle : w.welcome}</h2>
        <div className="fld">
          <label htmlFor="sf-email">{w.email}</label>
          <input
            id="sf-email"
            type="email"
            autoComplete="email"
            placeholder={t.common.emailPlaceholder}
            value={email}
            onChange={(event) => setEmail(event.currentTarget.value)}
          />
        </div>
        <div className="fld">
          <label htmlFor="sf-password">{creating ? w.passwordCreate : w.password}</label>
          <input
            id="sf-password"
            type="password"
            autoComplete={creating ? 'new-password' : 'current-password'}
            value={password}
            onChange={(event) => setPassword(event.currentTarget.value)}
          />
        </div>
        {error && (
          <p className="p" role="alert" style={{ color: 'var(--warn)' }}>
            {error}
          </p>
        )}
        <button type="submit" className="btn" disabled={busy}>
          {creating ? t.signIn.createAccount : t.common.signIn}
        </button>
        {creating ? (
          <p className="p" style={{ fontSize: 13 }}>
            {w.createNote}
          </p>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="btn gh sm" onClick={() => choose('oubli')}>
              {w.forgot}
            </button>
            <button type="button" className="btn gh sm" onClick={onDone}>
              {t.signIn.continueWithout}
            </button>
          </div>
        )}
      </form>
    );
  }

  return (
    <div className={`sfw${dark ? ' dark' : ''}${calm ? ' calme' : ''}`}>
      <div className="sea" />
      <div className="blob b1" />
      <div className="blob b2" />
      <div className="grain" />
      <div className="view" style={{ position: 'relative', zIndex: 1, flex: 1, display: 'flex', flexWrap: 'wrap' }}>
        <div
          onMouseMove={(event) => {
            if (calm) return;
            const box = event.currentTarget.getBoundingClientRect();
            setTilt({
              ry: ((event.clientX - box.left) / box.width - 0.5) * 14,
              rx: -((event.clientY - box.top) / box.height - 0.5) * 10,
            });
          }}
          onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
          style={{
            flex: '1 1 560px',
            minWidth: 0,
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '48px 56px',
            boxSizing: 'border-box',
            overflow: 'hidden',
          }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, position: 'relative', zIndex: 2 }}>
            <OceanLogoTile />
            <span style={{ font: '400 19px PlusJakartaSans_800ExtraBold,var(--f)', letterSpacing: '-.02em' }}>
              SimuFlow
            </span>
          </div>
          <div style={{ position: 'relative', flex: 1, minHeight: 480, margin: '8px 0 20px', perspective: 1600 }}>
            <div className="hstack" style={{ transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)` }}>
              <div
                aria-hidden
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: 600,
                  height: 600,
                  margin: '-300px 0 0 -300px',
                  borderRadius: '50%',
                  border: '1.5px dashed rgba(0,119,187,.35)',
                  animation: 'orbit 40s linear infinite',
                }}
              />
              <div className="sbox" aria-hidden>
                <svg
                  className="slay"
                  width="600"
                  height="420"
                  viewBox="0 0 600 420"
                  style={{ transform: 'translateZ(-50px) translateY(18px)', filter: 'blur(10px)', opacity: 0.35 }}>
                  <path d={S_PATH} fill="none" stroke="#0b2540" strokeWidth="26" strokeLinecap="round" />
                </svg>
                <svg
                  className="slay"
                  width="600"
                  height="420"
                  viewBox="0 0 600 420"
                  style={{ transform: 'translateZ(0)' }}>
                  <defs>
                    <linearGradient id="sg" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0" stopColor="#0b2540" />
                      <stop offset=".45" stopColor="#0077bb" />
                      <stop offset="1" stopColor="#14a88c" />
                    </linearGradient>
                  </defs>
                  <path
                    d={S_PATH}
                    fill="none"
                    stroke="rgba(255,255,255,.75)"
                    strokeWidth="38"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    className="spath"
                    d={S_PATH}
                    fill="none"
                    stroke="url(#sg)"
                    strokeWidth="16"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <div className="stoken" style={{ offsetPath: `path('${S_PATH}')` }} />
                <div className="schip dk" style={{ left: 60, top: 60, animationDelay: '.3s' }}>
                  {c1}
                </div>
                <div className="schip" style={{ left: 270, top: 60, animationDelay: '.7s' }}>
                  <i style={{ background: '#0077bb' }} />
                  {c2}
                </div>
                <div className="sdia" style={{ left: 495, top: 135, animationDelay: '1s' }}>
                  <span>{c3}</span>
                </div>
                <div className="schip" style={{ left: 300, top: 210, animationDelay: '1.3s' }}>
                  <i style={{ background: '#14a88c' }} />
                  {c4}
                </div>
                <div className="schip ok" style={{ left: 520, top: 360, animationDelay: '1.8s' }}>
                  {c5}
                </div>
                <div className="schip live2" style={{ left: 450, top: 8, animationDelay: '2.1s' }}>
                  <i className="bl" />
                  {w.live}
                </div>
              </div>
            </div>
          </div>
          <div style={{ maxWidth: 560 }}>
            <h1 className="h1" style={{ fontSize: 46 }}>
              {w.title}
            </h1>
            <p className="p" style={{ fontSize: 17, marginTop: 12 }}>
              {w.text}
            </p>
          </div>
        </div>
        <div
          style={{
            flex: '0 1 520px',
            minWidth: 320,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 32,
            boxSizing: 'border-box',
          }}>
          <div className="card glass refl" style={{ width: '100%', maxWidth: 440, padding: 30, gap: 16 }}>
            {mode !== 'oubli' && (
              <div className="authb" role="tablist">
                <div className="authi" style={{ transform: `translateX(${creating ? 100 : 0}%)` }} />
                <button
                  type="button"
                  role="tab"
                  aria-selected={!creating}
                  className="tb"
                  style={{ width: 'auto' }}
                  onClick={() => choose('connexion')}>
                  {t.common.signIn}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={creating}
                  className="tb"
                  style={{ width: 'auto' }}
                  onClick={() => choose('creation')}>
                  {t.signIn.switchCreate}
                </button>
              </div>
            )}
            {form}
          </div>
        </div>
      </div>
    </div>
  );
}
