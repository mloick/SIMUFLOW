import { router } from 'expo-router';
import { useState } from 'react';

import { SITE_URL } from '@/constants/links';
import { setCalmMode, useCalmMode } from '@/data/calm-setting';
import { setExamplesShown, useExamplesShown } from '@/data/examples-setting';
import { setThemeMode, useThemeMode, type ThemeMode } from '@/data/theme-setting';
import { LANGUAGE_SETTINGS, setLanguageSetting, useLanguage, useLanguageSetting, useT } from '@/i18n';

/**
 * Réglages, version web dans le cadre Océan (refonte web, étape 7), repris de
 * la maquette : Apparence (Clair / Sombre / Comme le système, animations),
 * Process (exemples, langue), Compte et Aide. « Tous les réglages » ouvre
 * l'écran complet du téléphone. Importé seulement par `(tabs)/reglages.web.tsx`.
 */

const THEMES: ThemeMode[] = ['light', 'dark', 'auto'];

/** L'adresse du manuel dans la langue de l'app. */
export function manualUrl(language: 'fr' | 'en'): string {
  return language === 'en' ? `${SITE_URL}en/manual/` : `${SITE_URL}manuel/`;
}

export function OceanSettings() {
  const t = useT();
  const w = t.webSettings;
  const mode = useThemeMode();
  const calm = useCalmMode();
  const examples = useExamplesShown();
  const languageSetting = useLanguageSetting();
  const language = useLanguage();
  const [open, setOpen] = useState<'shortcuts' | 'install' | null>(null);
  const toggle = (id: 'shortcuts' | 'install') => setOpen(open === id ? null : id);

  return (
    <div className="view stag" style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 980 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
        <h1 className="h1">{w.title}</h1>
        <button
          type="button"
          className="btn gh sm"
          onClick={() => router.push({ pathname: '/reglages', params: { tous: '1' } })}>
          {w.all}
        </button>
      </div>
      <div className="card glass" style={{ gap: 14 }}>
        <p className="k">{w.appearance}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }} role="radiogroup">
          {THEMES.map((theme) => (
            <button
              key={theme}
              type="button"
              role="radio"
              aria-checked={mode === theme}
              className={mode === theme ? 'tile on' : 'tile'}
              style={
                theme === 'dark' ? { background: 'linear-gradient(160deg,#0f2c42,#0b1a2a)', color: '#fff' } : undefined
              }
              onClick={() => setThemeMode(theme)}>
              {w.themes[theme]}
            </button>
          ))}
        </div>
        <Row title={w.animations} text={w.animationsText}>
          <button type="button" className="btn gh" aria-pressed={calm} onClick={() => setCalmMode(!calm)}>
            {calm ? w.calmOn : w.calmOff}
          </button>
        </Row>
        <Row title={w.textSize} text={w.textSizeText}>
          <span className="chip n">100 %</span>
        </Row>
      </div>
      <div className="card glass" style={{ gap: 12 }}>
        <p className="k">{w.process}</p>
        <Row title={w.examples}>
          <button
            type="button"
            className={examples ? 'chip o' : 'chip n'}
            aria-pressed={examples}
            style={{ border: 0, cursor: 'pointer' }}
            onClick={() => setExamplesShown(!examples)}>
            {examples ? w.yes : w.no}
          </button>
        </Row>
        <Row title={w.language}>
          <div style={{ display: 'flex', gap: 6 }} role="radiogroup">
            {LANGUAGE_SETTINGS.map((setting) => (
              <button
                key={setting}
                type="button"
                role="radio"
                aria-checked={languageSetting === setting}
                className={languageSetting === setting ? 'chip o' : 'chip n'}
                style={{ border: 0, cursor: 'pointer' }}
                onClick={() => setLanguageSetting(setting)}>
                {t.language.options[setting]}
              </button>
            ))}
          </div>
        </Row>
      </div>
      <div className="card glass" style={{ gap: 8 }}>
        <p className="k">{w.account}</p>
        <button type="button" className="cr" onClick={() => router.push('/profil')}>
          <span className="h3">{w.accountOpen}</span>
        </button>
      </div>
      <div className="card glass" style={{ gap: 8 }}>
        <p className="k">{w.help}</p>
        <a
          className="cr"
          href={manualUrl(language)}
          target="_blank"
          rel="noreferrer"
          style={{ textDecoration: 'none' }}>
          <span className="h3">{w.manual}</span>
        </a>
        <button type="button" className="cr" aria-expanded={open === 'shortcuts'} onClick={() => toggle('shortcuts')}>
          <span className="h3">{w.shortcuts}</span>
        </button>
        {open === 'shortcuts' && (
          <p className="p" style={{ padding: '0 14px' }}>
            {w.shortcutsText}
          </p>
        )}
        <button type="button" className="cr" aria-expanded={open === 'install'} onClick={() => toggle('install')}>
          <span className="h3">{w.install}</span>
        </button>
        {open === 'install' && (
          <p className="p" style={{ padding: '0 14px' }}>
            {w.installText}
          </p>
        )}
      </div>
    </div>
  );
}

function Row({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div>
        <p className="h3">{title}</p>
        {text && <p className="p">{text}</p>}
      </div>
      {children}
    </div>
  );
}
