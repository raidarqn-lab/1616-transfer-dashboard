import {showManifest} from './train-passenger-history.mjs?v=history-3';
import {departureDay,departureSlot} from './train-departures.mjs?v=swaps-1';
import {appendAbsenceFlag} from './member-absence-flags.mjs?v=20261206';
import {trainLabel} from './train-schedule.mjs?v=rotation-vip-1';

const stylesheet = new URL('./train-history.css?v=vs-notes-1', import.meta.url).href;
if (!document.querySelector('link[data-train-history]')) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = stylesheet;
  link.dataset.trainHistory = '';
  document.head.append(link);
}

let nextView = 0;
const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = String(text);
  if (className) node.className = className;
  return node;
};
const text = value => String(value ?? '').trim();
const dateOf = value => {
  const input = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) return null;
  const date = new Date(`${input}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === input ? date : null;
};
const format = (date, options) => date.toLocaleDateString('en-US', {timeZone: 'UTC', ...options});
const currentName = row => text(row.currentName) || text(row.name) || text(row.originalName) || text(row.source_name) || text(row.sourceName) || 'Unassigned';
const hasConductor = row => !!text(row.playerKey) || !/^(unassigned|not assigned|choose conductor|select conductor|none|n\/a|[-—–])$/i.test(currentName(row));
const originalName = row => {
  const original = text(row.originalName) || text(row.source_name) || text(row.sourceName) || (text(row.currentName) ? text(row.name) : '');
  return original && original !== currentName(row) ? original : '';
};
const trainType = row => text(row.trainType).toLowerCase() === 'purchased' || Number(row.slot) === 3
  ? 'purchased' : Number(row.slot ?? 1) === 2 ? 'rotation' : 'awards';
const typeLabel = row => trainType(row) === 'purchased' ? 'Purchased' : trainLabel({...row, slot: Number(row.slot ?? 1)});
const statusLabel = row => ({recorded: 'Recorded', completed: 'Completed', scheduled: 'Scheduled', excused: 'Excused', 'no-show': 'No-show'})[row.status] || 'Not recorded';
const assumed = row => text(row.attendanceSource).toLowerCase() === 'week-end assumption';

function weekOf(value) {
  const date = dateOf(value);
  if (!date) return '';
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
}

function chevron() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', 'm3.5 5.5 4.5 4.5 4.5-4.5');
  svg.append(path);
  return svg;
}

function recordDetails(row) {
  const metadata = [];
  if (text(row.vipName)) metadata.push(['VIP', text(row.vipName)]);
  if (text(row.author)) metadata.push(['Recorded by', text(row.author)]);
  if (text(row.source)) metadata.push(['Source', row.source === 'spreadsheet' ? 'Spreadsheet' : text(row.source)]);
  if (assumed(row)) metadata.push(['Attendance', 'Assumed at week end; not a confirmed attendance report.']);
  else if (row.status === 'recorded') metadata.push(['Attendance', 'Historical assignment recorded; no attendance result supplied.']);
  else if (text(row.attendanceSource)) metadata.push(['Attendance source', text(row.attendanceSource)]);
  return metadata;
}

function entry(row, onPlayer, id, passenger=false, expanded=new Set()) {
  const article = el('article', null, 'th-entry');
  article.dataset.trainType = passenger ? 'passenger' : trainType(row);
  const line = el('div', null, 'th-row');
  const date = dateOf(row.date);
  const dateCell = el(date ? 'time' : 'div', null, 'th-date');
  if (date) {
    dateCell.dateTime = row.date;
    dateCell.setAttribute('aria-label', format(date, {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'}));
    dateCell.append(el('strong', format(date, {day: 'numeric'})), el('span', format(date, {weekday: 'short'})));
  } else dateCell.append(el('strong', '—'), el('span', 'Undated'));
  line.append(dateCell);
  if(passenger){
    // A ride has no award, attendance status, rotation slot or seat action.
    const person=el('div',null,'th-person'),name=el('bdi',row.conductor,'th-name');
    name.translate=false;
    person.append(name,el('span','Conductor','th-original-name'));
    const when=el('div',null,'th-award'),clock=el('time',row.time,'th-award-title');
    clock.dateTime=row.date+'T'+row.time+':00-02:00';
    when.append(clock,el('span','Server time','th-original-name'));
    const car=el('div',null,'th-state'),badge=el('span',null,'th-carriage');
    badge.append(el('span','Carriage'),' ',String(row.carriage));car.append(badge);
    line.append(person,when,car);article.append(line);return article;
  }

  const person = el('div', null, 'th-person');
  const name = row.giftName || currentName(row);
  if (row.playerKey && typeof onPlayer === 'function') {
    const button = el('button', name, 'th-player-link');
    button.type = 'button';
    button.setAttribute('aria-label', `Open ${name} profile`);
    button.addEventListener('click', () => onPlayer({key: row.giftPlayerKey || row.playerKey, name}));
    person.append(button);
  } else person.append(el('strong', name, 'th-name'));
  if(row.giftPlayerKey){
    const owner=el('span',null,'th-original-name'),nameLabel=el('bdi',currentName(row));
    nameLabel.translate=false;owner.append(el('span','Gift from'),' · ',nameLabel);person.append(owner);
  }
  const original = row.giftPlayerKey ? '' : originalName(row);
  if (original) person.append(el('span', `Previously ${original}`, 'th-original-name'));
  if (text(row.vipName)) person.append(el('span', `VIP · ${text(row.vipName)}`, 'th-original-name'));
  if (date) appendAbsenceFlag(person, row.giftPlayerKey || row.playerKey, row.date);
  line.append(person);

  const award = el('div', null, 'th-award');
  award.append(el('span', text(row.award) || 'No award recorded', 'th-award-title'), el('span', typeLabel(row), 'th-kind'));
  line.append(award);
  const state = el('div', null, 'th-state');
  const status = el('span', statusLabel(row), 'th-status');
  status.dataset.status = text(row.status);
  state.append(status);
  if (assumed(row)) state.append(el('span', 'Assumed at week end', 'th-assumption'));
  line.append(state);

  const metadata = recordDetails(row);
  const reason = text(row.reason);
  const loggedReason=reason||'No reason recorded';
  award.append(el('span',loggedReason,'th-why'));
  const hasDetails = !!reason || metadata.length > 0;
  if (hasDetails) {
    const button = el('button', null, 'th-expand');
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', id);
    button.setAttribute('aria-label', `Show details for ${name}${date ? ` on ${format(date, {month: 'short', day: 'numeric'})}` : ''}`);
    button.append(chevron());
    line.append(button);
    const detail = el('div', null, 'th-detail');
    detail.id = id;
    detail.hidden = true;
    if (reason) {
      const note = el('div', null, 'th-note');
      note.append(el('h4', 'Recognition & Notes'), el('p', reason));
      detail.append(note);
    }
    if (metadata.length) {
      const list = el('dl', null, 'th-metadata');
      for (const [label, value] of metadata) {
        const item = el('div');
        item.append(el('dt', label), el('dd', value));
        list.append(item);
      }
      detail.append(list);
    }
    button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', `${open ? 'Hide' : 'Show'} details for ${name}${date ? ` on ${format(date, {month: 'short', day: 'numeric'})}` : ''}`);
      if(open)expanded.add(id);else expanded.delete(id);
      detail.hidden = !open;
      article.classList.toggle('is-open', open);
    });
    line.classList.add('th-interactive');
    line.addEventListener('click',event=>{
      if(event.target.closest('button,a,input,select,textarea,[role="button"]')||window.getSelection()?.toString())return;
      button.click();
      button.focus({preventScroll:true});
    });
    article.append(line, detail);
    if(expanded.has(id))button.click();
  } else article.append(line);
  return article;
}

export function renderTrainHistory(root, rows, onPlayer, rides, loadManifest, onCargo) {
  const source = Array.isArray(rows) ? rows.filter(row => row && hasConductor(row)) : [];
  for(const [i,row] of source.entries()){
    if(row.week&&row.departureIndex!=null)source[i]={...row,date:new Date(Date.parse(row.week)+departureDay(row)*86400000).toISOString().slice(0,10)};
  }
  const ordered = source.map((row, index) => ({row, index})).sort((a, b) => {
    const aDate = dateOf(a.row.date) ? a.row.date : '';
    const bDate = dateOf(b.row.date) ? b.row.date : '';
    return bDate.localeCompare(aDate) || departureSlot(a.row) - departureSlot(b.row) || a.index - b.index;
  });
  const expanded=new Set();
  const viewId = `train-history-${++nextView}`;
  const view = el('div', null, 'train-history');
  root.append(view);
  const toolbar = el('div', null, 'th-toolbar');
  const searchLabel = el('label', null, 'th-search-wrap');
  searchLabel.append(el('span', 'Search train history', 'th-sr'));
  const search = el('input', null, 'th-search');
  search.type = 'search';
  search.placeholder = 'Search conductor, VIP, award or notes…';
  search.autocomplete = 'off';
  searchLabel.append(search);
  const filterLabel = el('label', null, 'th-filter-wrap');
  filterLabel.append(el('span', 'Train type', 'th-sr'));
  const filter = el('select', null, 'th-filter');
  for (const [value, label] of [['all', 'All train types'], ['awards', 'Awards Train'], ['rotation', 'Alliance Rotation Train'], ...(rides!==undefined||loadManifest?[['passenger','Passenger rides']]:[]), ...(source.some(row => trainType(row) === 'purchased') ? [['purchased', 'Purchased Train']] : [])]) {
    const option = el('option', label);
    option.value = value;
    filter.append(option);
  }
  filterLabel.append(filter);
  const statusWrap=el('label',null,'th-filter-wrap'),statusFilter=el('select',null,'th-filter');
  statusWrap.append(el('span','Attendance','th-sr'));
  for(const [value,label] of [['all','All attendance'],['scheduled','Scheduled'],['completed','Completed'],['recorded','Recorded'],['excused','Excused'],['no-show','No-show']]){const option=el('option',label);option.value=value;statusFilter.append(option);}
  statusWrap.append(statusFilter);
  const dateInputs=['From','Through'].map(label=>{const wrap=el('label',null,'th-date-filter');const input=el('input',null,'th-filter');input.type='date';input.setAttribute('aria-label',label+' train date');wrap.append(el('span',label),input);return {wrap,input};});
  toolbar.append(searchLabel,statusWrap,...dateInputs.map(x=>x.wrap));
  const typeTabs=el('nav',null,'th-type-tabs');typeTabs.setAttribute('aria-label','Filter train history by type');
  for(const option of filter.options){const button=el('button',option.textContent);button.type='button';button.dataset.value=option.value;button.onclick=()=>{filter.value=option.value;render();};typeTabs.append(button);}
  const summary = el('div', null, 'th-summary');
  const count = el('p', '', 'th-count');
  count.setAttribute('role', 'status');
  count.setAttribute('aria-live', 'polite');
  const clear=el('button','Clear filters','th-reset'),sort=el('button','Latest first','th-reset');
  clear.type=sort.type='button';
  let latest=true;
  sort.onclick=()=>{latest=!latest;sort.textContent=latest?'Latest first':'Earliest first';render();};
  clear.onclick=()=>{
    search.value='';statusFilter.value='all';
    if(filter.value!=='passenger')filter.value='all';
    dateInputs.forEach(({input})=>input.value='');render();search.focus();
  };
  summary.append(count,clear,sort);
  const results = el('div', null, 'th-results');
  const note=el('p','Passenger rides have no effect on train rules or rotations.','th-ride-note');
  const manifest = el('div');
  manifest.hidden = true;
  view.append(typeTabs,toolbar,note,summary,results,manifest);
  // Fetch only when the leadership tab is opened. Keep its controls and results
  // separate so switching tabs preserves both sets of filters, even mid-request.
  async function fetchManifest() {
    const pending = el('p', 'Loading train history…');
    pending.setAttribute('role', 'status');
    manifest.replaceChildren(pending);
    try {
      const report = await loadManifest();
      if (!Array.isArray(report?.trips)) throw Error('Missing passenger manifest');
      if (view.isConnected) showManifest(manifest, report.trips, onPlayer, el, onCargo);
    } catch {
      const retry = el('button', 'Retry loading', 'th-reset');
      retry.type = 'button';
      retry.onclick = fetchManifest;
      manifest.replaceChildren(el('p', 'Could not load the report.'), retry);
    }
  }
  // Keep a separate index. The existing All, Awards and Rotation totals stay unchanged.
  const riding=(rides||[]).map((row,index)=>({row,index,
    search:[row.conductor,row.date,row.time,row.carriage].map(text).join(' ').toLocaleLowerCase()
  })).sort((a,b)=>b.row.date.localeCompare(a.row.date)||b.row.time.localeCompare(a.row.time));

  const indexed = ordered.map(item => ({...item, search: [item.row.giftName, currentName(item.row), originalName(item.row), item.row.name, item.row.vipName, item.row.award, item.row.reason, item.row.author, item.row.sourceName, item.row.date, typeLabel(item.row)].map(text).join(' ').toLocaleLowerCase()}));
  function render() {
    const query = search.value.trim().toLocaleLowerCase();
    for(const button of typeTabs.children)button.setAttribute('aria-pressed',String(button.dataset.value===filter.value));
    const passenger=filter.value==='passenger';
    note.hidden=!passenger;
    if (loadManifest) {
      manifest.hidden = !passenger;
      toolbar.hidden = summary.hidden = results.hidden = passenger;
      if (passenger) {
        if (!manifest.firstChild) fetchManifest();
        return;
      }
    }
    statusWrap.hidden=passenger;
    statusFilter.disabled=passenger;
    search.placeholder=passenger?'Search train history':'Search conductor, VIP, award or notes…';
    const pool=passenger?riding:indexed;
    const selected=pool.filter(item=>{
      if(!passenger&&filter.value!=='all'&&trainType(item.row)!==filter.value)return false;
      if(!passenger&&statusFilter.value!=='all'&&item.row.status!==statusFilter.value)return false;
      if(dateInputs[0].input.value&&item.row.date<dateInputs[0].input.value)return false;
      if(dateInputs[1].input.value&&item.row.date>dateInputs[1].input.value)return false;
      return !query||item.search.includes(query);
    });
    clear.hidden=!query&&(passenger||(filter.value==='all'&&statusFilter.value==='all'))&&!dateInputs.some(({input})=>input.value);
    if(!latest)selected.sort((a,b)=>(a.row.date||'9999').localeCompare(b.row.date||'9999')||(passenger?a.row.time.localeCompare(b.row.time):departureSlot(a.row)-departureSlot(b.row)));
    count.textContent=selected.length!==pool.length ? `${selected.length} of ${pool.length} entries` : `${pool.length} ${pool.length===1?'entry':'entries'}`;
    results.replaceChildren();
    if(passenger&&!Array.isArray(rides)){
      count.textContent='';results.append(el('p','Could not load the report.'));return;
    }
    if(passenger&&!pool.length){results.append(el('p','No results yet.'));return;}
    if (!selected.length) {
      const empty = el('div', null, 'th-empty');
      empty.append(el('h3', pool.length ? 'No matching train records' : 'No train history yet'), el('p', pool.length ? 'Try another name, award or train type.' : 'Published assignments and historical train records will appear here.'));

      results.append(empty);
      return;
    }
    const months = new Map();
    for (const item of selected) {
      const key = dateOf(item.row.date) ? item.row.date.slice(0, 7) : '';
      if (!months.has(key)) months.set(key, []);
      months.get(key).push(item);
    }
    for (const [month, entries] of months) {
      const section = el('section', null, 'th-month');
      const heading = el('div', null, 'th-month-heading');
      const title = el('h3', month ? format(dateOf(`${month}-01`), {month: 'long', year: 'numeric'}) : 'Date Not Recorded');
      title.id = `${viewId}-month-${month || 'undated'}`;
      section.setAttribute('aria-labelledby', title.id);
      heading.append(title, el('span', `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`));
      section.append(heading);
      let previousWeek;
      for (const {row, index} of entries) {
        const week = weekOf(row.date);
        if (week && week !== previousWeek) {
          section.append(el('div', `Week of ${format(dateOf(week), {month: 'short', day: 'numeric'})}`, 'th-week-label'));
        }
        previousWeek = week;
        section.append(entry(row, onPlayer, `${viewId}-detail-${index}`,passenger,expanded));
      }
      results.append(section);
    }
  }
  search.addEventListener('input', render);
  filter.addEventListener('change', render);
  statusFilter.addEventListener('change',render);
  dateInputs.forEach(x=>x.input.addEventListener('change',render));
  render();
}

// Request private actions only in the player's Trains tab. The server returns
// no notes to anyone outside NvSP leadership. Never cache them in a profile.
async function loadProtectionNotes(slot,call,playerKey){
  try {
    const result=await call({action:'hub-content-list',kind:'vs-train-protection',report:'player-notes',playerKey});
    if(!slot.isConnected)return;
    if(result?.playerKey!==String(playerKey)||!Array.isArray(result.notes)||!result.notes.length){
      slot.remove();
      return;
    }
    const panel=el('details',null,'th-private-notes');
    panel.open=true;
    const title=el('summary');
    title.append(el('strong','VS protection history'),el('small','Leadership only'));
    panel.append(title);
    const list=el('ol');
    for(const note of result.notes){
      const row=el('li'),action=el('div'),day=el('bdi','VS · '+note.date);
      if(note.score!=null)day.append(' · '+Number(note.score).toLocaleString());
      day.translate=false;
      const leader=el('bdi',note.leader);
      leader.translate=false;
      action.append(el('span',note.protected?'Excused by':'Protection removed by'),' ',leader);
      const stamp=el('time',new Date(note.at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}));
      stamp.dateTime=note.at;
      row.append(day,action,stamp);
      list.append(row);
    }
    panel.append(list);
    slot.replaceChildren(panel);
  } catch {
    if(!slot.isConnected)return;
    const retry=el('button','Retry');
    retry.type='button';
    retry.onclick=()=>{retry.disabled=true;void loadProtectionNotes(slot,call,playerKey);};
    slot.replaceChildren(el('span','Notes could not be opened.'),retry);
  }
}

export async function loadTrainHistory(root, call, playerKey) {
  const marker = el('p', 'Loading train history…');
  const notes=el('div');
  root.append(notes,marker);
  void loadProtectionNotes(notes,call,playerKey);
  try {
    const [regular,passengers] = await Promise.allSettled([
      call({action:'train-history',playerKey}),
      call({action:'train-history',playerKey,report:'passenger-rides'})
    ]);
    if (!root.isConnected || marker.parentNode !== root) return;
    root.prepend(el('h2', 'Trains'));
    marker.remove();
    const rides=Array.isArray(passengers.value?.rides)?passengers.value.rides:null;
    const assignments=Array.isArray(regular.value)?regular.value.filter(row=>
      [row.playerKey,row.giftPlayerKey].some(k=>k!=null&&String(k)===String(playerKey))):[];
    if(!Array.isArray(regular.value))root.append(el('p','Could not load the report.'));
    renderTrainHistory(root,assignments,undefined,rides);
  } catch (error) {
    if (marker.parentNode !== root) return;
    root.replaceChildren(el('p', error.message));
  }
}
