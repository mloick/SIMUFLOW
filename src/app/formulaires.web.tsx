import { Redirect, router } from 'expo-router';

import { useOceanFrame } from '@/components/web-shell';

import { showSavedForm, useSavedForms, type SavedForm } from '@/data/form-store';
import { getLocale, useT } from '@/i18n';

/**
 * Rubrique « Formulaires » de la version web : les formulaires gardés, en
 * cartes de verre comme dans la maquette Océan. Une carte ouvre le
 * formulaire. Le navigateur d'un téléphone et l'app sur téléphone renvoient au Profil ; l'app utilise `formulaires.tsx` (renvoie au Profil).
 */
export default function FormsScreen() {
  const t = useT();
  const forms = useSavedForms();
  const frame = useOceanFrame();
  const open = (saved: SavedForm) => {
    showSavedForm(saved);
    router.push('/formulaire');
  };
  // Navigateur d'un téléphone : pas de cadre Océan, les formulaires restent dans le Profil.
  if (!frame) return <Redirect href="/profil" />;
  return (
    <div className="scrollv">
      <div className="view" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <p className="k">{t.webForms.kicker}</p>
          <h1 className="h1" style={{ marginTop: 6 }}>
            {t.webForms.title}
          </h1>
        </div>
        {forms.length === 0 && (
          <p className="p" style={{ maxWidth: 560 }}>
            {t.webForms.empty}
          </p>
        )}
        <div className="grid-cards">
          {forms.map((saved) => (
            <button
              key={saved.id}
              type="button"
              className="card glass tilt"
              style={{ border: '1px solid rgba(255,255,255,.8)' }}
              onClick={() => open(saved)}>
              <span className="h3">{saved.form.name ?? saved.source}</span>
              <span className="p" style={{ fontSize: 13 }}>
                {t.webForms.saved(sourceLabel(saved.source), shortDate(saved.savedAt))}
              </span>
              <span className={saved.workflow ? 'chip o' : 'chip n'} style={{ alignSelf: 'flex-start' }}>
                {saved.workflow ? t.webForms.linked : t.webForms.noWorkflow}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn gh"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => router.push('/import')}>
          {t.webForms.import}
        </button>
      </div>
    </div>
  );
}

/** « Excel » pour un .xlsx, « CSV » pour un .csv ; sinon le nom du fichier. */
function sourceLabel(source: string): string {
  const extension = source.split('.').pop()?.toLowerCase();
  if (extension === 'xlsx' || extension === 'xls') return 'Excel';
  if (extension === 'csv') return 'CSV';
  return source;
}

/** « 15/12 » en français, « 12/15 » en anglais. */
function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(getLocale(), { day: 'numeric', month: 'numeric' });
}
