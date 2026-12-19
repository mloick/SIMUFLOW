import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { readingText, saveScannedProcess, type Reading } from '@/components/scanner-screen';
import { assetFromFile, dropFiles } from '@/data/dropped-files';
import { useT } from '@/i18n';
import { groupRows } from '@/scan/rows';
import { findTable, type ScannedTable } from '@/scan/table';

import { isTextRecognitionAvailable, recognizeText } from '../../../modules/text-recognition';

/**
 * Importer et Scanner, version web dans le cadre Océan (refonte web,
 * étape 6), repris de la maquette. Importé seulement par `import.web.tsx` et
 * `(tabs)/scanner.web.tsx`.
 */

/** Les fichiers que l'import sait lire. */
const ACCEPT = '.drawio,.xml,.bpmn,.vsdx,.xlsx,.xls,.csv,.json,.txt';

/** Les étapes et les acteurs d'un tableau lu : la colonne « étape », la colonne « acteur ». */
export function tableSummary(table: ScannedTable): { steps: string[]; actors: string[] } {
  const column = (kind: string) => table.columns.findIndex((entry) => entry.kind === kind);
  const step = column('step');
  const actor = column('actor');
  const steps = step < 0 ? [] : table.rows.map((row) => row[step]).filter(Boolean);
  const actors = actor < 0 ? [] : [...new Set(table.rows.map((row) => row[actor]).filter(Boolean))];
  return { steps, actors };
}

export function OceanImport() {
  const t = useT();
  const w = t.webImport;
  const input = useRef<HTMLInputElement>(null);

  const pick = (files: FileList | null) => {
    const list = Array.from(files ?? []).slice(0, 2);
    if (input.current) input.current.value = '';
    if (list.length === 0) return;
    dropFiles(list.map(assetFromFile));
    router.push({ pathname: '/import', params: { source: 'fichier' } });
  };
  const tiles = [
    { id: 'scan', label: w.scan },
    { id: 'form', label: w.form },
    { id: 'text', label: w.text },
    { id: 'all', label: w.all },
  ] as const;
  const open = (id: (typeof tiles)[number]['id']) => {
    if (id === 'scan') router.navigate('/scanner');
    else if (id === 'form') input.current?.click();
    else router.push({ pathname: '/import', params: { source: id === 'text' ? 'texte' : 'choix' } });
  };

  return (
    <div className="view stag" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <p className="k">{w.kicker}</p>
        <h1 className="h1" style={{ marginTop: 6 }}>
          {w.title}
        </h1>
      </div>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(event) => pick(event.currentTarget.files)}
      />
      <button
        type="button"
        className="card glass refl"
        onClick={() => input.current?.click()}
        style={{
          minHeight: 300,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 18,
          border: '2px dashed rgba(0,119,187,.4)',
          cursor: 'pointer',
          color: 'var(--ink)',
        }}>
        <div style={{ display: 'flex', gap: 22, alignItems: 'flex-end' }} aria-hidden>
          <div className="file3d" style={{ animationDelay: '-.6s' }}>
            .drawio
          </div>
          <div className="file3d" style={{ height: 220 }}>
            .bpmn
          </div>
          <div className="file3d" style={{ animationDelay: '-1.2s' }}>
            .xlsx
          </div>
        </div>
        <span className="h2">{w.drop}</span>
        <span className="p">{w.browse}</span>
      </button>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
        {tiles.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className="card glass tilt"
            style={{ textAlign: 'left' }}
            onClick={() => open(id)}>
            <span className="h3">{label[0]}</span>
            <span className="p">{label[1]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function OceanScanner() {
  const t = useT();
  const w = t.webScanner;
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [reading, setReading] = useState<Reading>({ state: 'idle' });
  const done = reading.state === 'done' ? reading : null;
  const table = done?.table && done.table.rows.length > 0 ? done.table : null;
  const summary = table ? tableSummary(table) : null;

  const read = async (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    const uri = URL.createObjectURL(file);
    setPhoto(uri);
    if (!isTextRecognitionAvailable) return setReading({ state: 'unavailable' });
    setReading({ state: 'reading' });
    try {
      const { lines, uri: cropped } = await recognizeText(uri);
      const rows = groupRows(lines);
      setReading({ state: 'done', rows, table: findTable(rows), cropped });
    } catch {
      setReading({ state: 'error' });
    }
  };
  const create = (correct: boolean) => {
    if (!table) return;
    const process = saveScannedProcess(table, t);
    router.push({ pathname: '/process/[id]', params: { id: process.id } });
    if (correct) router.push({ pathname: '/process/modifier/[id]', params: { id: process.id } });
  };
  const image = done?.cropped ?? photo;

  return (
    <div className="view stag scan-grid">
      <div className="card glass" style={{ padding: 18 }}>
        <div
          style={{
            position: 'relative',
            height: 480,
            borderRadius: 20,
            background: 'linear-gradient(160deg,#1b2a3d,#0e1724)',
            overflow: 'hidden',
          }}>
          {image ? (
            <img
              src={image}
              alt=""
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}
            />
          ) : (
            <div
              aria-hidden
              style={{
                position: 'absolute',
                left: '12%',
                right: '12%',
                top: '12%',
                bottom: '12%',
                background: '#f4f6f8',
                borderRadius: 6,
                transform: 'perspective(900px) rotateX(14deg) rotateZ(-2deg)',
                boxShadow: '0 30px 50px rgba(0,0,0,.5)',
                padding: 20,
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: 10,
                alignContent: 'start',
                opacity: 0.85,
              }}>
              {w.sample.flatMap((row, index) =>
                row.map((cell, column) => (
                  <span
                    key={`${index}-${column}`}
                    className={index === 0 ? 'k' : 'p'}
                    style={{ color: index === 0 ? '#333' : '#222' }}>
                    {cell}
                  </span>
                )),
              )}
            </div>
          )}
          {(!image || reading.state === 'reading') && <div className="scanl" />}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <p className="k">{w.kicker}</p>
          <h1 className="h1" style={{ marginTop: 6 }}>
            {w.title}
          </h1>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => read(event.currentTarget.files?.[0])}
        />
        {table && summary ? (
          <div className="card glass">
            <p className="k">{w.found(table.rows.length)}</p>
            <p className="h3">{summary.steps.join(' → ')}</p>
            {summary.actors.length > 0 && <p className="p">{w.actors(summary.actors)}</p>}
          </div>
        ) : (
          <div className="card glass" aria-live="polite">
            <p className="p">{photo ? readingText(reading, t) : w.empty}</p>
          </div>
        )}
        {table && (
          <>
            <button type="button" className="btn" onClick={() => create(false)}>
              {w.create}
            </button>
            <button type="button" className="btn gh" onClick={() => create(true)}>
              {w.createFix}
            </button>
          </>
        )}
        <button type="button" className={table ? 'btn gh' : 'btn'} onClick={() => input.current?.click()}>
          {photo ? w.other : w.pick}
        </button>
        <p className="p" style={{ fontSize: 13 }}>
          {w.hint}
        </p>
      </div>
    </div>
  );
}
