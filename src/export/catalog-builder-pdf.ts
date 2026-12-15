/**
 * Fiche Catalog Builder en PDF : la même fiche que le Markdown
 * (`formToBuilderSheet`), mise en page en HTML pour expo-print.
 *
 * Le Markdown est écrit par SimuFlow lui-même : on ne lit donc que ce qu'il
 * produit (titres #, ##, ###, listes « - » et « - [ ] », sous-listes, **gras**,
 * `code`). Pour copier-coller vers le Builder, chaque valeur d'une ligne
 * « **Libellé** : valeur » et chaque choix est seul dans un encadré : un double
 * ou triple clic le sélectionne sans déborder sur la ligne suivante.
 */

import type { FormTemplate } from '@/import/tableau';

import { formToBuilderSheet, type BuilderSheetOptions } from './catalog-builder-sheet';

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Gras et code en ligne, sur un texte déjà échappé. */
function inline(text: string): string {
  return escape(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

/** La valeur à copier : sans les marques de code, telle qu'elle se saisit. */
const plain = (text: string) => escape(text.replace(/^`(.+)`$/, '$1'));

/** « **Libellé** : valeur » → le libellé, puis la valeur seule dans son encadré. */
const FIELD = /^\*\*(.+?)\*\* : (.+)$/;

/** Libellés dont la valeur se recopie telle quelle dans le Builder. */
const NOT_A_VALUE = /^(à renseigner|à rédiger|\(à rédiger\)|à choisir|à décider|à relever)/;

export function builderSheetMarkdownToHtml(markdown: string): string {
  const body: string[] = [];
  let list: 'ul' | 'checks' | null = null;
  let subList = false;
  const closeSub = () => {
    if (subList) body.push('</div>');
    subList = false;
  };
  const closeList = () => {
    closeSub();
    if (list) body.push('</ul>');
    list = null;
  };
  let title = '';

  for (const raw of markdown.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    if (line.startsWith('# ')) {
      closeList();
      title = line.slice(2);
      body.push(`<h1>${inline(title)}</h1>`);
    } else if (line.startsWith('## ')) {
      closeList();
      body.push(`<h2>${inline(line.slice(3))}</h2>`);
    } else if (line.startsWith('### ')) {
      closeList();
      body.push(`<h3>${inline(line.slice(4))}</h3>`);
    } else if (line.startsWith('  - ')) {
      // Sous-liste : choix, conditions, actions. Chaque élément se copie seul.
      if (!subList) body.push('<div class="values">');
      subList = true;
      body.push(`<div class="value">${plain(line.slice(4))}</div>`);
    } else if (line.startsWith('- [ ] ')) {
      if (list !== 'checks') {
        closeList();
        body.push('<ul class="checks">');
        list = 'checks';
      }
      body.push(`<li><span class="box"></span>${inline(line.slice(6))}</li>`);
    } else if (line.startsWith('- ')) {
      closeSub();
      if (list !== 'ul') {
        closeList();
        body.push('<ul>');
        list = 'ul';
      }
      const item = line.slice(2);
      const field = FIELD.exec(item);
      if (field && !NOT_A_VALUE.test(field[2])) {
        body.push(
          `<li class="field"><span class="label">${escape(field[1])}</span><div class="value">${plain(field[2])}</div></li>`,
        );
      } else body.push(`<li>${inline(item)}</li>`);
    } else {
      closeList();
      body.push(`<p>${inline(line)}</p>`);
    }
  }
  closeList();

  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>${escape(title || 'Fiche Catalog Builder')}</title>
<style>
  @page { margin: 16mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Inter, -apple-system, Helvetica, Arial, sans-serif; color: #0b2540; font-size: 12px; line-height: 1.45; }
  h1 { font-size: 20px; margin: 0 0 6px; }
  h2 { font-size: 15px; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 2px solid #0078bd; page-break-after: avoid; }
  h3 { font-size: 13px; margin: 14px 0 6px; page-break-after: avoid; }
  p { margin: 4px 0; color: #4a5b70; }
  ul { margin: 4px 0; padding-left: 18px; }
  li { margin: 3px 0; }
  li.field { list-style: none; margin-left: -18px; page-break-inside: avoid; }
  .label { display: block; font-size: 10px; font-weight: 600; color: #4a5b70; text-transform: uppercase; letter-spacing: .03em; }
  .value { display: block; background: #eef3f8; border: 1px solid #dde5ee; border-radius: 6px; padding: 4px 8px; margin: 2px 0 4px; font-family: Menlo, Consolas, monospace; font-size: 11.5px; white-space: pre-wrap; word-break: break-word; }
  .values { margin: 2px 0 6px 0; }
  code { font-family: Menlo, Consolas, monospace; background: #eef3f8; border-radius: 4px; padding: 0 3px; }
  ul.checks { list-style: none; padding-left: 0; }
  .box { display: inline-block; width: 11px; height: 11px; border: 1.5px solid #4a5b70; border-radius: 2px; margin-right: 8px; vertical-align: -1px; }
</style></head>
<body>
${body.join('\n')}
</body></html>`;
}

/** La fiche Catalog Builder d'un formulaire, en HTML à imprimer en PDF. */
export function formToBuilderSheetHtml(form: FormTemplate, options: BuilderSheetOptions = {}): string {
  return builderSheetMarkdownToHtml(formToBuilderSheet(form, options));
}
