import {renderResponsibilityLinks} from './r4-role-links.mjs?v=1';
import {renderResponsibilityDuties} from './r4-duty-format.mjs?v=1';
import {loadR3Plus, isR3Plus, r3PlusBadge, populateAssignmentSelect} from './r3-plus.mjs?v=r3-pill-20261206';
import {renderResponsibilityDesk} from './r4-side-desk.mjs?v=point-form-1';
import {compareAssignmentImport, MAX_EXCEL_BYTES} from './r4-excel.mjs?v=categories-20261206';
import {memberIdentity} from './alliance-members.mjs?v=r3-pill-20261206';

export function groupResponsibilities(items) {
  const people = new Map(), unassigned = [];
  const key = value => (value || '').trim().toLocaleLowerCase();
  for (const item of items) {
    if (!key(item.lead)) unassigned.push(item);
    for (const role of ['lead', 'backup']) {
      const name = (item[role] || '').trim(), id = key(name);
      if (!id || (role === 'backup' && id === key(item.lead))) continue;
      if (!people.has(id)) people.set(id, {name, lead: [], backup: []});
      people.get(id)[role].push(item);
    }
  }
  return {people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name)), unassigned};
}

// Explicit categories take priority; older boards retain their inferred grouping.
export function categorizeResponsibilities(items) {
  const groups = [
    {name: 'Leadership & diplomacy', match: /officer team|diplomacy|conduct|conflict|reward policy|alliance direction/i},
    {name: 'Recruitment & transfers', match: /recruit|transfer|onboarding|roster capacity/i},
    {name: 'Member experience & development', match: /morale|community|activities|mentoring|player development|member support|research.*donations/i},
    {name: 'Communications & administration', match: /reminder|announcements|guides.*graphics|translation|administration|calendar.*scheduling/i},
    {name: 'Season planning & operations', match: /season|map planning|hive positioning|alliance movement/i},
    {name: 'PvP & competitive events', match: /canyon|desert|meteorite|scouting|battle command|\bpvp\b|\bsvs\b|warzone|\bwar\b|\bvs\b/i},
    {name: 'Trains & cooperative events', match: /trains?|\bmg\b|marshal|exercise|zombie|cooperative.*pve/i},
    {name: 'Performance & accountability', match: /performance|rank|cut communications|departures|attendance|absences/i},
    {name: 'Other responsibilities', match: /./}
  ].map(group => ({...group, items: []}));
  for (const item of items) {
    const explicit=typeof item.category==='string'?item.category.trim():'';
    let group=explicit?groups.find(group=>group.name.toLocaleLowerCase()===explicit.toLocaleLowerCase()):groups.find(group=>group.match?.test(item.title||''));
    if(!group){group=explicit?{name:explicit,items:[]}:groups.find(g=>g.name==='Other responsibilities');if(explicit)groups.push(group);}
    group.items.push(item);
  }
  return groups.filter(group => group.items.length).map(({name, items}) => ({name, items}));
}

export function setupResponsibilities({call,openArea}) {
  const nav = document.createElement('button'); nav.type = 'button'; nav.dataset.hubView = 'responsibilities'; nav.title = 'R4 responsibilities'; nav.setAttribute('aria-label', 'R4 responsibilities');
  nav.innerHTML = '<svg aria-hidden="true"><use href="#shield"></use></svg><span>R4 responsibilities</span>';
  document.querySelector('[data-hub-view="roster"]').after(nav);
  const section = document.createElement('section'); section.className = 'hub-section responsibilities'; section.dataset.section = 'responsibilities'; section.hidden = true;
  section.innerHTML = '<section class="panel responsibilities-panel"><div class="responsibilities-heading"><div class="eyebrow">NvSP LEADERSHIP</div><h2>R4 responsibilities</h2><p>Roles, coverage and handoff notes.</p></div><div class="responsibility-toolbar"><button type="button" data-reload>Reload saved board</button></div><p class="responsibility-status" role="status" aria-live="polite"></p><form hidden><div class="responsibility-board-bar"><label class="board-state">Board status <select name="state"><option value="draft">Draft for leadership review</option><option value="agreed">Agreed responsibilities</option></select></label><div class="hub-actions"><button type="button" data-add>Add responsibility</button><button type="submit" class="primary">Save shared board</button></div></div><div data-duties></div><p class="responsibility-footnote">Assignments do not change portal permissions.</p></form></section>';
  document.querySelector('.hub-section').after(section);
  const form = section.querySelector('form'), feedback = section.querySelector('[role=status]'), list = section.querySelector('[data-duties]');
  const sheet = document.createElement('div'); sheet.className = 'responsibility-sheet-scroll';
  sheet.innerHTML = '<table class="responsibility-sheet"><caption class="responsibility-legend">Edit NvSP responsibilities</caption><colgroup><col class="sheet-number"><col class="sheet-title"><col class="sheet-category"><col class="sheet-person"><col class="sheet-person"><col class="sheet-cadence"><col class="sheet-notes"><col class="sheet-remove"></colgroup><thead><tr><th scope="col">#</th><th scope="col">Responsibility</th><th scope="col">Category</th><th scope="col">Lead</th><th scope="col">Backup</th><th scope="col">When / cadence</th><th scope="col">Duties</th><th scope="col"><span class="responsibility-legend">Remove row</span></th></tr></thead></table>';
  list.replaceWith(sheet);
  const rows = document.createElement('tbody'); rows.dataset.duties = ''; sheet.querySelector('table').append(rows);
  const sheetHint = document.createElement('p'); sheetHint.className = 'responsibility-sheet-hint'; sheetHint.textContent = 'Tab across cells · Use Category to add or rename a group · Open Notes for full duties'; sheet.after(sheetHint);
  const notesDialog = document.createElement('dialog'); notesDialog.className = 'responsibility-notes-dialog';
  notesDialog.innerHTML = '<h3></h3><label>Duties & handoff notes<textarea maxlength="3000" rows="10"></textarea></label><p>Use one action per line starting with “- ”. Add “Details:” on its own line before longer notes. Notes are included when you save assignments.</p><button type="button" class="primary">Done</button>';
  section.append(notesDialog);
  let notesRow = null;
  notesDialog.querySelector('button').onclick = () => notesDialog.close();
  notesDialog.querySelector('textarea').oninput = event => {if (notesRow) {notesRow.querySelector('[name="duties"]').value = event.target.value; changed();}};
  notesDialog.addEventListener('close', () => {notesRow?.querySelector('[data-notes]')?.focus(); notesRow = null;});
  const controls = document.createElement('div'); controls.className = 'responsibility-directory-controls'; controls.hidden = true;
  controls.innerHTML = '<div class="responsibility-view-switch" role="group" aria-label="View responsibilities"><button type="button" data-view="responsibility" aria-pressed="true">By responsibility</button><button type="button" data-view="person" aria-pressed="false">By person</button></div><button type="button" data-edit>Edit assignments</button>';
  form.before(controls);
  const directory = document.createElement('div'); directory.className = 'responsibility-directory'; directory.hidden = true; form.before(directory);
  const directoryShell = document.createElement('div'); directoryShell.className = 'responsibility-directory-shell'; form.before(directoryShell); directoryShell.append(controls, directory);
  const search = document.createElement('input'); search.type = 'search'; search.placeholder = 'Search roles or people'; search.setAttribute('aria-label', 'Search responsibilities'); controls.prepend(search);
  section.querySelector('.responsibilities-heading').append(section.querySelector('.responsibility-toolbar'));
  const footnote = section.querySelector('.responsibility-footnote'); form.after(footnote);
  const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancel editing'; form.querySelector('.hub-actions').prepend(cancel);
  const fileTools = document.createElement('div'); fileTools.className = 'responsibility-file-tools';
  fileTools.innerHTML = '<button type="button" data-export>Export Excel</button><button type="button" data-import>Import Excel</button><span>Edit the workbook, then import it here to review before saving.</span>';
  sheet.before(fileTools);
  const fileInput = document.createElement('input'); fileInput.type = 'file'; fileInput.accept = '.xlsx'; fileInput.hidden = true; fileInput.setAttribute('aria-label', 'Import assignment workbook'); section.append(fileInput);
  const importDialog = document.createElement('dialog'); importDialog.className = 'responsibility-import-dialog';
  importDialog.innerHTML = '<h3>Review Excel import</h3><p data-import-summary></p><p data-import-warning></p><div data-import-removed></div><div class="responsibility-import-preview"></div><p>This replaces the rows in your editor, including unsaved edits. The shared board changes only when you select Save shared board.</p><div class="hub-actions"><button type="button" data-import-cancel>Cancel import</button><button type="button" data-import-apply class="primary">Apply to editor</button></div>';
  section.append(importDialog);
  let pendingImport = null, assignmentPlayers = [], categoryNames = [];
  const pickerStatus=document.createElement('p');pickerStatus.className='responsibility-picker-status';pickerStatus.setAttribute('role','status');fileTools.before(pickerStatus);
  async function refreshCandidates(){
    try {assignmentPlayers=await loadR3Plus(call);rows.querySelectorAll('select[name=lead],select[name=backup]').forEach(select=>populateAssignmentSelect(select,assignmentPlayers,select.value));pickerStatus.textContent='Choose an R4, R5 or R3+ member. Manage R3+ in NvSP Roster → Members.';}
    catch(error){pickerStatus.textContent='Assignment choices unavailable. Existing assignments are preserved. '+error.message;}
  }
  function assignmentIdentity(name){const identity=memberIdentity(name);if(assignmentPlayers.some(p=>p.name===name&&isR3Plus(p)))identity.append(r3PlusBadge());return identity;}

  let current = null, dirty = false, busy = false, editing = false, view = 'responsibility', selectedItem = null, selectedCategory = null;
  const message = text => {feedback.textContent = text;};
  const element = (tag, text, className) => {const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node;};
  const collectItems = () => [...rows.children].map(row => Object.fromEntries([...row.querySelectorAll('input,select')].map(input => [input.name, input.value.trim()])));
  function excelTask(payload) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL('./r4-excel-worker.js?v=categories-20261206', import.meta.url));
      const stop = () => {clearTimeout(timer); worker.terminate();};
      const timer = setTimeout(() => {stop(); reject(Error('Excel processing timed out. Try a fresh exported workbook. Your draft has not changed.'));}, 20000);
      worker.onmessage = ({data}) => {stop(); data.error ? reject(Error(data.error)) : resolve(data);};
      worker.onerror = () => {stop(); reject(Error('Excel tools could not load. Refresh the page after saving your work, then try again.'));};
      worker.postMessage(payload, payload.buffer ? [payload.buffer] : []);
    });
  }
  fileTools.querySelector('[data-export]').onclick = async () => {
    if (busy || !current) return;
    setBusy(true); message('Preparing Excel workbook…');
    try {
      const {buffer} = await excelTask({operation: 'export', items: collectItems(), revision: current.revision});
      const url = URL.createObjectURL(new Blob([buffer], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const link = element('a'); link.href = url; link.download = `NvSP-responsibilities-${new Date().toISOString().slice(0, 10)}.xlsx`; section.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      message('Excel exported with the current editor rows. The shared board has not changed.');
    } catch (error) {message(`Export failed. ${error.message}`);} finally {setBusy(false);}
  };
  fileTools.querySelector('[data-import]').onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files[0]; fileInput.value = ''; if (!file || busy || !current) return;
    setBusy(true); message('Checking Excel workbook…');
    try {
      if (!/\.xlsx$/i.test(file.name)) throw Error('Choose an Excel Workbook (.xlsx).');
      if (file.size > MAX_EXCEL_BYTES) throw Error('Choose a workbook smaller than 2 MB.');
      const result = await excelTask({operation: 'import', buffer: await file.arrayBuffer()});
      const comparison = compareAssignmentImport(collectItems(), result.items);
      pendingImport = result.items;
      importDialog.querySelector('[data-import-summary]').textContent = `${result.items.length} responsibilities · ${comparison.added.length} added · ${comparison.changed} changed · ${comparison.removed.length} removed`;
      importDialog.querySelector('[data-import-warning]').textContent = result.revision === null ? 'This workbook has no export revision. Check it against the current assignments before applying.' : result.revision !== current.revision ? 'This workbook came from an older or different board revision. Review it carefully against the current assignments.' : '';
      const removed = importDialog.querySelector('[data-import-removed]'); removed.replaceChildren();
      if (comparison.removed.length) {removed.append(element('strong', 'Responsibilities being removed:')); const ul = element('ul'); comparison.removed.forEach(title => ul.append(element('li', title))); removed.append(ul);}
      const table = element('table', undefined, 'responsibility-directory-table'), head = element('thead'), headings = element('tr');
      for (const title of ['Responsibility', 'Lead', 'Backup']) {const th = element('th', title); th.scope = 'col'; headings.append(th);} head.append(headings); table.append(head);
      const body = element('tbody'); result.items.forEach(item => {const row = element('tr'); row.append(element('td', item.title), element('td', item.lead || 'Unassigned'), element('td', item.backup || 'Unassigned')); body.append(row);}); table.append(body);
      importDialog.querySelector('.responsibility-import-preview').replaceChildren(table);
      message('Workbook checked. Review the import before applying it to your editor.'); importDialog.showModal();
    } catch (error) {pendingImport = null; message(`Import not applied. ${error.message} Your current editor rows are unchanged.`);} finally {setBusy(false);}
  };
  importDialog.querySelector('[data-import-cancel]').onclick = () => importDialog.close();
  importDialog.querySelector('[data-import-apply]').onclick = () => {
    if (!pendingImport) return;
    const priorCategories=new Map(collectItems().map(item=>[item.title.trim().toLocaleLowerCase(),item.category]));rows.replaceChildren(); pendingImport.forEach(item=>addRow({...item,category:item.category||priorCategories.get(item.title.trim().toLocaleLowerCase())})); pendingImport = null; dirty = true;
    message('Excel imported into your draft. Review the rows, then Save shared board to publish the assignments.'); importDialog.close();
  };
  importDialog.addEventListener('close', () => {if (pendingImport) message('Import cancelled. Your current editor rows are unchanged.'); pendingImport = null; fileTools.querySelector('[data-import]').focus();});
  function roleDetails(item) {
    const details = element('details', undefined, 'responsibility-read-notes');
    details.append(element('summary', item.title));
    if (item.cadence) details.append(element('p', `When: ${item.cadence}`, 'responsibility-cadence'));
    details.append(renderResponsibilityDuties(item.duties));
    const related=renderResponsibilityLinks(item.title,{openArea});if(related)details.append(related);
    return details;
  }
  function drawDirectory() {
    directory.replaceChildren();
    const query = search.value.trim().toLocaleLowerCase();
    const items = current.items.filter(item => [item.title, item.lead, item.backup, item.cadence, item.duties, categorizeResponsibilities([item])[0]?.name].some(value => String(value || '').toLocaleLowerCase().includes(query)));
    section.querySelector('.responsibilities-heading p').textContent = `${current.items.length} responsibilities · ${current.items.filter(item => item.lead?.trim()).length} with a primary contact`;
    if (!current.items.length) {directory.append(element('p', 'No responsibilities added yet. Use Edit assignments to create the directory.')); return;}
    if (!items.length) {directory.append(element('p', 'No responsibilities match. Try a player name or another role.', 'responsibility-empty')); return;}
    if (view === 'responsibility') {
      renderResponsibilityDesk({
        directory, groups: categorizeResponsibilities(items), selectedCategory,
        selectedTitle: selectedItem?.title, memberIdentity: assignmentIdentity, openArea,
        onSelect: (category, item) => {selectedCategory = category; selectedItem = item;}
      });
    } else {
      const {people, unassigned} = groupResponsibilities(items);
      for (const person of people) {
        const row = element('section', undefined, 'responsibility-person'); row.setAttribute('aria-label', `${person.name} responsibilities`);
        const identity = element('h3'); identity.append(assignmentIdentity(person.name)); row.append(identity);
        const duties = element('div');
        if (person.lead.length) {
          duties.append(element('p', 'Primary contact', 'responsibility-person-label'));
          person.lead.forEach(item => duties.append(roleDetails(item)));
        } else duties.append(element('p', 'No primary responsibilities assigned.', 'responsibility-backup'));
        if (person.backup.length) {
          duties.append(element('p', 'Backup for', 'responsibility-person-label'));
          const backups = element('ul', undefined, 'responsibility-backup-list');
          for (const item of person.backup) backups.append(element('li', `${item.title} · Primary: ${item.lead || 'Unassigned'}`));
          duties.append(backups);
        }
        row.append(duties); directory.append(row);
      }
      if (unassigned.length) {
        const group = element('section', undefined, 'responsibility-unassigned-group');
        group.append(element('h3', `Needs a primary contact (${unassigned.length})`));
        const note = people.length ? 'These responsibilities still need an owner.' : 'No primary contacts assigned yet. Assign leads in Edit assignments to build the people directory.';
        group.append(element('p', note, 'responsibility-backup'));
        for (const item of unassigned) {
          const row = element('div', undefined, 'responsibility-unassigned-row'); row.append(roleDetails(item));
          if (item.backup) row.append(element('span', `Backup: ${item.backup}`, 'responsibility-backup'));
          group.append(row);
        }
        directory.append(group);
      }
    }
  }
  function setEditing(value) {
    editing = value; form.hidden = !value; directory.hidden = value || !current;
    directoryShell.hidden = value || !current;
    controls.hidden = !current; controls.querySelector('[data-edit]').hidden = value;
    controls.querySelector('.responsibility-view-switch').hidden = value;
  }
  search.oninput = drawDirectory;
  controls.querySelectorAll('[data-view]').forEach(button => button.onclick = () => {
    view = button.dataset.view;
    controls.querySelectorAll('[data-view]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
    drawDirectory();
  });
  controls.querySelector('[data-edit]').onclick = () => {refreshCandidates();setEditing(true); message('Editing assignments. Changes appear in both views after saving.'); rows.querySelector('input')?.focus();};
  cancel.onclick = () => {if (dirty && !confirm('Discard unsaved assignment changes?')) return; render(current); controls.querySelector('[data-edit]').focus();};
  const categoryFor=item=>item.category?.trim()||categorizeResponsibilities([item])[0]?.name||'Other responsibilities';
  function fillCategory(select,value){
    select.replaceChildren();
    for(const name of categoryNames){const option=element('option',name);option.value=name;select.append(option);}
    for(const [value,label] of [['__add__','＋ Add category…'],['__rename__','✎ Rename this category…']]){const option=element('option',label);option.value=value;select.append(option);}
    select.value=value;select.dataset.current=value;
  }
  function editCategory(select,rename=false){
    const original=select.dataset.current;select.value=original;
    const dialog=element('dialog');dialog.className='member-nickname-dialog';dialog.setAttribute('aria-label',rename?'Rename category':'Add category');
    const categoryForm=element('form'),heading=element('h2',rename?'Rename category':'Add category'),label=element('label','Category name'),input=element('input');input.type='text';input.required=true;input.maxLength=120;input.value=rename?original:'';input.setAttribute('aria-label','Category name');label.append(input);
    const help=element('p',rename?'Updates every responsibility in this category. Save the shared board to keep the change.':'The new category will be selected for this responsibility. Save the shared board when ready.'),status=element('p');status.setAttribute('role','status');
    const actions=element('footer'),cancel=element('button','Cancel'),save=element('button',rename?'Rename category':'Add category');cancel.type='button';cancel.onclick=()=>dialog.close();actions.append(cancel,save);categoryForm.append(heading,help,label,status,actions);dialog.append(categoryForm);
    categoryForm.onsubmit=event=>{event.preventDefault();const name=input.value.trim();if(!name){status.textContent='Enter a category name.';return;}if(categoryNames.some(n=>n.toLocaleLowerCase()===name.toLocaleLowerCase()&&(!rename||n!==original))){status.textContent='This category already exists. Select it from the dropdown.';return;}
      if(rename)categoryNames=categoryNames.map(n=>n===original?name:n);else categoryNames.push(name);
      rows.querySelectorAll('select[name=category]').forEach(other=>{const value=other===select||rename&&other.value===original?name:other.value;fillCategory(other,value);});changed();dialog.close();
    };
    dialog.onclose=()=>{dialog.remove();select.focus();};section.append(dialog);dialog.showModal();input.focus();input.select();
  }
  function addRow(item = {}) {
    const row = element('tr'); row.append(element('th'));
    for (const [key, label, max] of [['title', 'Responsibility', 120], ['category','Category',120], ['lead', 'Lead', 120], ['backup', 'Backup', 120], ['cadence', 'When / cadence', 200]]) {
      const cell = element('td'), input = element(['category','lead','backup'].includes(key) ? 'select' : 'input'); input.name = key; input.maxLength = max; input.value = item[key] || ''; input.required = key === 'title'; input.dataset.label = label;
      if (key === 'lead' || key === 'backup') populateAssignmentSelect(input,assignmentPlayers,item[key] || '');
      if(key==='category') {const value=categoryFor(item);if(!categoryNames.includes(value))categoryNames.push(value);fillCategory(input,value);input.onchange=()=>{if(input.value==='__add__'||input.value==='__rename__')editCategory(input,input.value==='__rename__');else{input.dataset.current=input.value;changed();}};}
      input.addEventListener('keydown', event => {
        if (input.tagName === 'SELECT') return;
        if (!['Enter', 'ArrowUp', 'ArrowDown'].includes(event.key) || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        const previous = event.key === 'ArrowUp' || (event.key === 'Enter' && event.shiftKey);
        const next = previous ? row.previousElementSibling : row.nextElementSibling;
        next?.querySelector(`[name="${key}"]`)?.focus();
      });
      cell.append(input); row.append(cell);
    }
    const notesCell = element('td'), notes = element('button', 'Notes'), duties = element('input');
    duties.type = 'hidden'; duties.name = 'duties'; duties.value = item.duties || ''; notes.type = 'button'; notes.dataset.notes = '';
    notes.onclick = () => {notesRow = row; notesDialog.querySelector('h3').textContent = row.querySelector('[name="title"]').value || 'New responsibility'; notesDialog.querySelector('textarea').value = duties.value; notesDialog.showModal();};
    notesCell.append(notes, duties); row.append(notesCell);
    const removeCell = element('td'), remove = element('button', '×'); remove.type = 'button'; remove.dataset.remove = '';
    remove.onclick = () => {if (confirm('Remove this responsibility from your draft? Save the board to keep this change.')) {const next = row.nextElementSibling || row.previousElementSibling; row.remove(); numberRows(); changed(); (next?.querySelector('input') || form.querySelector('[data-add]')).focus();}};
    removeCell.append(remove); row.append(removeCell); rows.append(row); numberRows();
  }
  function numberRows() {
    [...rows.children].forEach((row, index) => {
      row.querySelector('th').textContent = index + 1; row.querySelector('th').scope = 'row';
      row.querySelectorAll('[data-label]').forEach(input => input.setAttribute('aria-label', `Row ${index + 1}: ${input.dataset.label}`));
      row.querySelector('[data-notes]').setAttribute('aria-label', `Edit notes for row ${index + 1}`);
      row.querySelector('[data-remove]').setAttribute('aria-label', `Remove row ${index + 1}`);
    });
  }
  function changed() {dirty = true; message('Unsaved changes. Save the shared board when ready.');}
  function render(board) {
    current = board; categoryNames=[...new Set(board.items.map(categoryFor))]; form.elements.state.value = board.state; rows.replaceChildren(); board.items.forEach(addRow); dirty = false; drawDirectory(); setEditing(false);
    message(board.revision ? `Saved shared board · ${board.state === 'agreed' ? 'Agreed' : 'Draft'} · ${new Date(board.updatedAt).toLocaleString()}` : board.items.length ? 'Draft responsibilities · Review duties and assign leads before saving.' : 'No shared responsibilities saved yet. Add the roles and people agreed by your leadership team.');
  }
  function setBusy(value) {busy = value; section.querySelectorAll('button,input,textarea,select').forEach(control => {control.disabled = value;});}
  async function load() {
    if (busy) return; if (dirty && !confirm('Discard unsaved changes and reload the shared board?')) return;
    setBusy(true); message('Loading shared responsibilities…');
    try {
      const result = await call({action: 'hub-content-list', kind: 'r4-responsibilities'});
      if (!result || result.kind !== 'r4-responsibilities' || !Array.isArray(result.boards)) throw Error('Shared responsibilities are not available yet. The portal update must be installed first.');
      const board = result.boards.find(board => board.alliance === 'NvSP');
      if (board) {await refreshCandidates();render(board);}
      else {current = null; setEditing(false); message('NvSP responsibilities are not available for your leadership account.');}
    } catch (error) {message(`Could not load responsibilities. ${error.message}`);} finally {setBusy(false);}
  }
  section.querySelector('[data-reload]').onclick = load;
  form.oninput = changed;
  form.querySelector('[data-add]').textContent = '+ Add row';
  form.querySelector('[data-add]').onclick = () => {if (rows.children.length >= 50) {message('Use at most 50 responsibilities.'); return;} addRow(); changed(); rows.lastElementChild.querySelector('input').focus();};
  form.onsubmit = async event => {
    event.preventDefault(); if (busy || !current || !form.reportValidity()) return;
    const items = collectItems();
    setBusy(true); message('Saving shared responsibilities…');
    try {
      const result = await call({action: 'hub-content-save', kind: 'r4-responsibilities', alliance: 'NvSP', revision: current.revision, state: form.elements.state.value, items});
      if (result.error) throw Error(result.error);
      if (!result.board) throw Error('No saved board was returned. Reload to check before trying again.');
      Object.assign(current, result.board); render(current);
    } catch (error) {message(`Not saved. ${error.message} Your draft is still here.`);} finally {setBusy(false);}
  };
  window.addEventListener('nova-responsibilities-open', () => {if (!dirty && !editing) load();});
  window.addEventListener('beforeunload', event => {if (dirty || busy) {event.preventDefault(); event.returnValue = '';}});
}
