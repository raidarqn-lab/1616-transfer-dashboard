import {createPrivatePager, pageSize} from './hub-versions.mjs?v=7';

export function createUpdates(root,call) {
const list = root.querySelector('ol');
const loading = root.querySelector('[data-loading]');
const failure = root.querySelector('[data-failure]');
const topNav = root.querySelector('nav');
const bottomNav = topNav.cloneNode(true);
list.after(bottomNav);
const controls = [topNav, bottomNav];
let generation=0, readPage;
let current = 0, requested = 1, busy = false, rows = [], hasNext = false;

function render() {
  const format = new Intl.DateTimeFormat(document.documentElement.lang || 'en', {
    timeZone:'UTC', year:'numeric', month:'short', day:'numeric',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  });
  list.start = (current - 1) * pageSize + 1;
  list.replaceChildren();
  for (const row of rows) {
    const item = document.createElement('li');
    const version = document.createElement('code');
    version.textContent = 'v' + row.version;
    version.dir = 'ltr';
    const title = document.createElement('strong');
    title.textContent = row.title;
    const summary = document.createElement('p');
    summary.textContent = row.summary;
    summary.lang = 'en';
    summary.dir = 'ltr';
    summary.translate = false;
    const actor = document.createElement('bdi');
    actor.translate = false;
    actor.textContent = row.account || '—';
    const date = document.createElement('time');
    date.dateTime = row.date;
    date.translate = false;
    date.textContent = format.format(new Date(row.date)) + ' UTC';
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.append(date, actor);
    item.append(version, title, summary, meta);
    list.append(item);
  }
}

function updateControls() {
  for (const nav of controls) {
    nav.hidden = current <= 1 && !hasNext;
    nav.querySelector('[data-previous]').disabled = busy || current <= 1;
    nav.querySelector('[data-next]').disabled = busy || !hasNext;
    nav.querySelector('[data-page]').textContent = 'Page ' + current;
  }
}

async function show(page) {
  if (busy) return;
  const session=generation;
  busy = true;
  requested = page;
  loading.hidden = false;
  failure.hidden = true;
  const navigating = current > 0;
  updateControls();
  if (navigating) {
    root.querySelector('h2').focus({preventScroll:true});
    root.scrollIntoView({block:'start'});
  }
  try {
    const result = await readPage(page);
    if(session!==generation)return;
    rows = result.rows;
    hasNext = result.hasNext;
    current = page;
    render();
  } catch {
    if(session!==generation)return;
    rows=[];
    list.replaceChildren();
    current=0;
    hasNext=false;
    failure.hidden = false;
  } finally {
    if(session===generation){
      loading.hidden = true;
      busy = false;
      updateControls();
    }
  }
}

for (const nav of controls) {
  nav.querySelector('[data-previous]').onclick = () => show(current - 1);
  nav.querySelector('[data-next]').onclick = () => show(current + 1);
}
root.querySelector('[data-retry]').onclick = () => show(requested);
window.addEventListener('nova-language-change', () => { if (current) render(); });
function close(){
  generation++;
  readPage=null;
  rows=[];
  current=0;
  busy=hasNext=false;
  list.replaceChildren();
  updateControls();
}
return {close,open(){
  close();
  readPage=createPrivatePager(call);
  return show(1);
}};
}
