import { describe, expect, it } from '@jest/globals';

import { builderSheetMarkdownToHtml, formToBuilderSheetHtml } from '@/export/catalog-builder-pdf';
import { builderSheetFileName } from '@/export/catalog-builder-sheet';
import { readFormTemplate, readTableFile } from '@/import/tableau';

import { lireExemple } from '../../../jest/lire-exemple';

const exemple = () => readFormTemplate(readTableFile('template-formulaire.xlsx', lireExemple('template-formulaire.xlsx')))!;

describe('builderSheetMarkdownToHtml', () => {
  it('met chaque valeur à copier seule dans un encadré, sans les marques de code', () => {
    const html = builderSheetMarkdownToHtml(
      ['# Fiche', '## 2. Details', '- **Item name** : Demande', '- **Name** : `nom_du_client`', '- Remplacer le texte par défaut.'].join('\n'),
    );
    expect(html).toContain('<h1>Fiche</h1>');
    expect(html).toContain('<h2>2. Details</h2>');
    expect(html).toContain('<span class="label">Item name</span><div class="value">Demande</div>');
    expect(html).toContain('<div class="value">nom_du_client</div>');
    expect(html).toContain('<li>Remplacer le texte par défaut.</li>');
  });

  it('écrit les choix un par encadré, et les points à vérifier avec une case', () => {
    const html = builderSheetMarkdownToHtml(['- **Choices**, un par ligne :', '  - Cas 1', '  - Cas 2', '- [ ] Relever le type.'].join('\n'));
    expect(html).toContain('<li><strong>Choices</strong>, un par ligne :</li>');
    expect(html).toContain('<div class="values">\n<div class="value">Cas 1</div>\n<div class="value">Cas 2</div>\n</div>');
    expect(html).toContain('<ul class="checks">\n<li><span class="box"></span>Relever le type.</li>\n</ul>');
  });

  it('n’encadre pas ce qui reste à faire, et échappe le HTML', () => {
    const html = builderSheetMarkdownToHtml(['- **Catalog** : à renseigner', '- **Item name** : A <b> & B'].join('\n'));
    expect(html).toContain('<li><strong>Catalog</strong> : à renseigner</li>');
    expect(html).toContain('<div class="value">A &lt;b&gt; &amp; B</div>');
    expect(html).not.toContain('<b>');
  });
});

describe('formToBuilderSheetHtml', () => {
  it('reprend toute la fiche du formulaire d’exemple', () => {
    const html = formToBuilderSheetHtml(exemple(), { date: '2026-12-15' });
    expect(html).toContain('<title>Fiche Catalog Builder : Demande sur un dossier</title>');
    expect(html.match(/<h2>/g)).toHaveLength(11);
    expect(html.match(/<h3>/g)!.length).toBe(21 + 7);
    expect(html).toContain('<div class="value">Catalogue des services</div>');
    expect(html).toContain('<div class="value">Cas 3</div>');
    expect(html).not.toMatch(/\*\*|`/);
  });

  it('nomme le fichier en .pdf', () => {
    expect(builderSheetFileName(exemple(), 'pdf')).toBe('fiche-catalog-builder-demande-sur-un-dossier.pdf');
  });
});
