// File Excel scritti da programmi diversi da Excel: gestionali (prefissi «x:», «d3p1:id», percorsi assoluti,
// righe vuote <row/>) e script (formule senza risultato salvato).
import { readFileSync } from 'node:fs';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readXlsx } from '../src/shared/extract.ts';

const SRC = 'sorgenti-esempio/statistiche/dati-provinciali-2023-2025.xlsx';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

function comeGestionale(): Uint8Array {
  const files = unzipSync(new Uint8Array(readFileSync(SRC)));
  const prefissa = (xml: string) => xml
    .replace(/<(\/?)(?![?!])([A-Za-z]\w*)(?=[\s>/])/g, '<$1x:$2')
    .replace(`xmlns="${MAIN}"`, `xmlns:x="${MAIN}"`);
  for (const n of Object.keys(files)) {
    if (/^xl\/(workbook|sharedStrings|styles)\.xml$|^xl\/worksheets\/sheet\d+\.xml$/.test(n)) files[n] = strToU8(prefissa(strFromU8(files[n])));
  }
  files['xl/workbook.xml'] = strToU8(strFromU8(files['xl/workbook.xml']).replace(/xmlns:r=/, 'xmlns:d3p1=').replace(/r:id=/g, 'd3p1:id='));
  files['xl/worksheets/sheet1.xml'] = strToU8(strFromU8(files['xl/worksheets/sheet1.xml']).replace('<x:sheetData>', '<x:sheetData><x:row r="1" spans="1:4"/>'));
  files['xl/_rels/workbook.xml.rels'] = strToU8(strFromU8(files['xl/_rels/workbook.xml.rels']).replace(/Target="worksheets\//g, 'Target="/xl/worksheets/'));
  return zipSync(files);
}

describe('Excel esportati da altri programmi', () => {
  it('gestionale con prefissi e percorsi assoluti: fogli, righe e grafici letti', () => {
    const sheets = readXlsx(comeGestionale());
    expect(sheets.map((s) => s.name)).toEqual(['Lavoratori irregolari', 'Personale', 'Trimestri 2025']);
    expect(sheets[0].rows[0]).toEqual(['Provincia', '2023', '2024', '2025']);
    expect(sheets[0].rows[1]).toEqual(['Agrigento', '140', '151', '162']);
    expect(sheets[0].grafici?.[0].titolo).toBe('Lavoratori irregolari per provincia');
  });

  it('solo formule senza risultato salvato: avviso con la soluzione', () => {
    const files = unzipSync(new Uint8Array(readFileSync(SRC)));
    files['xl/worksheets/sheet1.xml'] = strToU8(strFromU8(files['xl/worksheets/sheet1.xml'])
      .replace(/<c r="([A-Z]+\d+)"([^>]*)>[\s\S]*?<\/c>/g, '<c r="$1"><f>ROW()*10</f><v></v></c>'));
    const avvisi: string[] = [];
    readXlsx(zipSync(files), (m) => avvisi.push(m));
    expect(avvisi.join()).toMatch(/formule non hanno il risultato salvato.*salvalo e caricalo di nuovo/);
  });
});
