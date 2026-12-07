import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import {EXCEL_COLUMNS, exportAssignments, importAssignments, validateExcelItems, compareAssignmentImport, checkWorkbookArchive} from '../r4-excel.mjs';
const require = createRequire(import.meta.url);
const ExcelJS = require('../vendor/exceljs/exceljs-4.4.0.min.js');
const item = {title: 'Zombie Siege — 防守', lead: 'Sämanta', backup: '', cadence: 'Every event', duties: 'Prepare defences.\n\nCoordinate reinforcements.'};
async function workbook() {
  const book = new ExcelJS.Workbook(); await book.xlsx.load(await exportAssignments(ExcelJS, [item], 7)); return book;
}
test('XLSX round trip preserves full text, Unicode, blanks and export revision', async () => {
  const bytes = await exportAssignments(ExcelJS, [item], 7);
  const result = await importAssignments(ExcelJS, bytes);
  assert.deepEqual(result, {items: [item], revision: 7});
  const book = await workbook();
  assert.equal(book.getWorksheet('Assignments').views[0].state, 'frozen');
  assert.equal(book.getWorksheet('Assignments').getCell('B2').numFmt, '@');
});
test('user text beginning with equals stays text, never a workbook formula', async () => {
  const literal = {...item, lead: '=1+2', duties: '@SUM(A1:A2)\n+literal text'};
  const bytes = await exportAssignments(ExcelJS, [literal], 0), book = new ExcelJS.Workbook(); await book.xlsx.load(bytes);
  assert.equal(typeof book.getWorksheet('Assignments').getCell('B2').value, 'string');
  assert.deepEqual((await importAssignments(ExcelJS, bytes)).items, [literal]);
});
test('expanded board survives Excel export and import with all assignments', async () => {
  const rows = Array.from({length:50}, (_,index)=>({...item,title:`Responsibility ${index+1}`,lead:index===0?'Existing lead':''}));
  const bytes = await exportAssignments(ExcelJS, rows, 12);
  assert.deepEqual(await importAssignments(ExcelJS, bytes), {items:rows,revision:12});
});
test('import supports reordered columns and edited names', async () => {
  const book = new ExcelJS.Workbook(), sheet = book.addWorksheet('Assignments');
  const columns = [...EXCEL_COLUMNS].reverse();
  sheet.addRow(columns.map(([, label]) => label)); sheet.addRow(columns.map(([key]) => ({...item, lead: 'Example Lead'})[key]));
  assert.equal((await importAssignments(ExcelJS, await book.xlsx.writeBuffer())).items[0].lead, 'Example Lead');
});
test('blank files, missing headings, formulas and wrong alliances are rejected', async () => {
  const cases = [
    [book => book.getWorksheet('Assignments').spliceRows(2, 1), /no responsibilities/],
    [book => {book.getWorksheet('Assignments').getCell('A1').value = 'Name';}, /Unrecognised column/],
    [book => {book.getWorksheet('Assignments').getCell('B2').value = {formula: '1+2', result: 3};}, /contains a formula/],
    [book => {book.getWorksheet('Read me').getCell('B2').value = 'Other';}, /another alliance/],
    [book => {book.getWorksheet('Assignments').getCell('B2').value = 123;}, /must be text/],
    [book => {book.getWorksheet('Assignments').getCell('E2').value = 'x'.repeat(3001);}, /exceeds 3000/]
  ];
  for (const [change, error] of cases) {const book = await workbook(); change(book); await assert.rejects(importAssignments(ExcelJS, await book.xlsx.writeBuffer()), error);}
});
test('duplicates, missing names, overlong fields and too many rows are rejected', () => {
  assert.throws(() => validateExcelItems([item, {...item, title: item.title.toUpperCase()}]), /Duplicate/);
  assert.throws(() => validateExcelItems([{...item, title: ''}]), /responsibility name/);
  assert.throws(() => validateExcelItems([{...item, lead: 'x'.repeat(121)}]), /exceeds 120/);
  assert.throws(() => validateExcelItems(Array(51).fill(item)), /at most 50/);
  assert.throws(() => checkWorkbookArchive(new Uint8Array([1, 2, 3])), /not a readable/);
});
test('review identifies removals and edits before replacing the draft', () => {
  const result = compareAssignmentImport([item, {...item, title: 'Trains'}], [{...item, lead: 'Example'}, {...item, title: 'Morale'}]);
  assert.deepEqual(result, {added: ['Morale'], removed: ['Trains'], changed: 1});
});
test('full proposed workbook and browser test files', async () => {
  if (!process.env.R4_EXCEL_FIXTURES) return;
  const directory = process.env.R4_EXCEL_FIXTURES;
  const draft = JSON.parse(await fs.readFile(new URL('../../output/alliance-hub/r4-draft.json', import.meta.url), 'utf8'));
  const items = draft.items.map(row => ({...row, lead: '', backup: ''}));
  const bytes = await exportAssignments(ExcelJS, items, 0);
  assert.deepEqual((await importAssignments(ExcelJS, bytes)).items, items);
  await fs.writeFile(`${directory}/nvsp-roundtrip.xlsx`, bytes);
  await fs.writeFile(`${directory}/nvsp-import-test.xlsx`, await exportAssignments(ExcelJS, items.map((row, index) => index ? row : {...row, lead: 'Example Lead'}), 0));
  const blank = new ExcelJS.Workbook(); blank.addWorksheet('Assignments').addRow(EXCEL_COLUMNS.map(([, label]) => label));
  await fs.writeFile(`${directory}/nvsp-invalid-test.xlsx`, await blank.xlsx.writeBuffer());
});

test('categories round trip and legacy five-column workbooks still import',async()=>{
 const categorized={...item,category:'Member support'};
 assert.deepEqual((await importAssignments(ExcelJS,await exportAssignments(ExcelJS,[categorized],8))).items,[categorized]);
 const book=await workbook();book.getWorksheet('Assignments').spliceColumns(6,1);
 assert.deepEqual((await importAssignments(ExcelJS,await book.xlsx.writeBuffer())).items,[item]);
});
