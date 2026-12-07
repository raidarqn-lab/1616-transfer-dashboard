export const EXCEL_COLUMNS = [
  ['title', 'Responsibility', 120, 52], ['lead', 'Lead', 120, 23],
  ['backup', 'Backup', 120, 23], ['cadence', 'When / cadence', 200, 40],
  ['duties', 'Duties & handoff notes', 3000, 100], ['category','Category',120,32]
];
export const MAX_EXCEL_BYTES = 2 * 1024 * 1024;
const normal = value => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

export function validateExcelItems(items) {
  if (!items.length) throw Error('The workbook has no responsibilities. Your current draft has not changed.');
  if (items.length > 50) throw Error('Use at most 50 responsibilities.');
  const seen = new Set();
  return items.map((item, index) => {
    const clean = {};
    for (const [key, label, limit] of EXCEL_COLUMNS) {
      if(key==='category' && !item[key])continue;
      if (typeof item[key] !== 'string') throw Error(`Row ${index + 2}: ${label} must be text.`);
      clean[key] = item[key].trim();
      if (clean[key].length > limit) throw Error(`Row ${index + 2}: ${label} exceeds ${limit} characters.`);
    }
    if (!clean.title) throw Error(`Row ${index + 2}: add a responsibility name.`);
    const id = normal(clean.title);
    if (seen.has(id)) throw Error(`Duplicate responsibility: ${clean.title}. Use distinct names.`);
    seen.add(id); return clean;
  });
}

// Bound ZIP expansion before passing untrusted XLSX data to the workbook parser.
export function checkWorkbookArchive(buffer) {
  const bytes = new Uint8Array(buffer), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length > MAX_EXCEL_BYTES) throw Error('Choose an Excel workbook smaller than 2 MB.');
  let end = -1;
  for (let p = bytes.length - 22; p >= Math.max(0, bytes.length - 65557); p--) {
    if (view.getUint32(p, true) === 0x06054b50 && p + 22 + view.getUint16(p + 20, true) === bytes.length) {end = p; break;}
  }
  if (end < 0) throw Error('This is not a readable .xlsx workbook. Save it as Excel Workbook (.xlsx).');
  const count = view.getUint16(end + 10, true), offset = view.getUint32(end + 16, true);
  if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true) || !count || count > 300 || offset >= end) throw Error('This workbook is too complex. Use the exported template.');
  let p = offset, expanded = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > end || view.getUint32(p, true) !== 0x02014b50) throw Error('The workbook archive is damaged.');
    const size = view.getUint32(p + 24, true), nameLength = view.getUint16(p + 28, true);
    const next = p + 46 + nameLength + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
    if (next > end) throw Error('The workbook archive is damaged.');
    const path = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLength));
    if (view.getUint16(p + 8, true) & 1) throw Error('Remove workbook encryption before importing.');
    if (/vbaProject|externalLinks/i.test(path)) throw Error('Use a workbook without macros or external workbook links.');
    expanded += size;
    if (size > 4 * 1024 * 1024 || expanded > 8 * 1024 * 1024) throw Error('The workbook contains too much data. Use the exported template.');
    p = next;
  }
}

function cellText(cell, row, label) {
  const value = cell.value;
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && ('formula' in value || 'sharedFormula' in value)) throw Error(`Row ${row}: ${label} contains a formula. Paste its value as text before importing.`);
  if (typeof value === 'object' && Array.isArray(value.richText)) return value.richText.map(part => part.text).join('');
  if (typeof value === 'object' && typeof value.text === 'string') return value.text;
  throw Error(`Row ${row}: ${label} must be text. Format the cell as Text and re-enter the value.`);
}

export async function exportAssignments(ExcelJS, items, revision) {
  const clean = validateExcelItems(items), book = new ExcelJS.Workbook();
  book.creator = 'NvSP Alliance Hub';
  const sheet = book.addWorksheet('Assignments', {views: [{state: 'frozen', xSplit: 1, ySplit: 1, activeCell: 'B2'}]});
  sheet.columns = EXCEL_COLUMNS.map(([key, header, , width]) => ({key, header, width}));
  clean.forEach(item => sheet.addRow(item));
  sheet.autoFilter = `A1:F${clean.length + 1}`;
  sheet.eachRow((row, number) => {
    row.height = number === 1 ? 26 : 72;
    row.eachCell({includeEmpty: true}, cell => {
      cell.numFmt = '@'; cell.font = {name: 'Helvetica Neue', size: 10, color: {argb: number === 1 ? 'FFFFF8E8' : 'FF392C23'}, bold: number === 1};
      cell.alignment = {vertical: 'top', wrapText: true};
      cell.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: number === 1 ? 'FF07565B' : number % 2 ? 'FFFFF8E8' : 'FFFFF5DF'}};
    });
  });
  const guide = book.addWorksheet('Read me');
  guide.columns = [{width: 24}, {width: 105}];
  guide.addRows([
    ['NvSP assignments', 'Edit the Assignments sheet, then import it in the Alliance Hub.'],
    ['Alliance', 'NvSP'], ['Board revision', String(revision)],
    ['Exported', new Date().toISOString()],
    ['Columns', 'Keep the six column headings. You may reorder rows and columns.'],
    ['Categories', 'Category is optional when importing an older workbook. Existing categories are retained for matching responsibility names.'],
    ['People', 'Use exact player names. Leave Lead or Backup blank when unassigned.'],
    ['Format', 'Use text values, not formulas. Maximum 50 responsibilities.'],
    ['Notes', 'Full descriptions are in column E. Increase row height or use the formula bar to read longer notes.'],
    ['Import', 'Import replaces the editor draft after your review. It does not immediately change the shared board.'],
    ['Save', 'Review the imported rows, then select Save shared board.'],
    ['Workbook', 'Keep the Assignments and Read me sheet names. The board status is managed in the portal.']
  ]);
  guide.eachRow((row, number) => {row.height = 32; row.eachCell(cell => {cell.font = {name: 'Helvetica Neue', size: 10, color: {argb: 'FF392C23'}, bold: number === 1}; cell.alignment = {wrapText: true, vertical: 'top'}; cell.numFmt = '@';});});
  return book.xlsx.writeBuffer();
}

export async function importAssignments(ExcelJS, buffer) {
  checkWorkbookArchive(buffer);
  const book = new ExcelJS.Workbook();
  try {await book.xlsx.load(buffer, {ignoreNodes: ['drawing', 'picture', 'conditionalFormatting']});}
  catch {throw Error('Excel could not be read. Save a fresh copy as Excel Workbook (.xlsx) and try again.');}
  const sheet = book.getWorksheet('Assignments');
  if (!sheet) throw Error('The workbook needs an Assignments sheet. Start with Export Excel.');
  if (sheet.rowCount > 1000 || sheet.columnCount > 50) throw Error('Use the exported six-column template with at most 50 responsibilities.');
  if (sheet.model.merges?.length) throw Error('Unmerge cells on the Assignments sheet before importing.');
  const positions = new Map();
  sheet.getRow(1).eachCell((cell, col) => {
    const header = normal(cellText(cell, 1, 'Column heading'));
    if (!header) return;
    if (!EXCEL_COLUMNS.some(([, label]) => normal(label) === header)) throw Error(`Unrecognised column: ${cell.text}. Keep the six exported column headings.`);
    if (positions.has(header)) throw Error(`Duplicate column: ${cell.text}.`);
    positions.set(header, col);
  });
  for (const [key, label] of EXCEL_COLUMNS) if (key!=='category' && !positions.has(normal(label))) throw Error(`Missing column: ${label}. Keep all required columns, including blank Lead and Backup fields.`);
  const items = [];
  for (let row = 2; row <= sheet.rowCount; row++) {
    const values = sheet.getRow(row), item = {};
    values.eachCell((cell, col) => {if (![...positions.values()].includes(col) && cell.value !== null && cell.value !== '') throw Error(`Row ${row} has data outside the named columns.`);});
    for (const [key, label, limit] of EXCEL_COLUMNS) {
      if(key==='category'&&!positions.has(normal(label)))continue;
      item[key] = cellText(values.getCell(positions.get(normal(label))), row, label).trim();
      if (item[key].length > limit) throw Error(`Row ${row}: ${label} exceeds ${limit} characters.`);
    }
    if (!Object.values(item).some(Boolean)) continue;
    if (!item.title) throw Error(`Row ${row}: add a responsibility name.`);
    items.push(item);
  }
  const guide = book.getWorksheet('Read me');
  if (guide && guide.getCell('A2').text === 'Alliance' && guide.getCell('B2').text !== 'NvSP') throw Error('This workbook belongs to another alliance. Export the NvSP template.');
  const revision = guide?.getCell('A3').text === 'Board revision' && /^\d+$/.test(guide.getCell('B3').text) ? Number(guide.getCell('B3').text) : null;
  return {items: validateExcelItems(items), revision};
}

export function compareAssignmentImport(before, after) {
  const old = new Map(before.map(item => [normal(item.title), item]));
  const names = new Set(after.map(item => normal(item.title)));
  return {
    added: after.filter(item => !old.has(normal(item.title))).map(item => item.title),
    removed: before.filter(item => !names.has(normal(item.title))).map(item => item.title),
    changed: after.filter(item => {const prior = old.get(normal(item.title)); return prior && EXCEL_COLUMNS.some(([key]) => (key!=='category'||item[key]!==undefined) && prior[key] !== item[key]);}).length
  };
}
