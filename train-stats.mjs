import {cargoReport} from './train-cargo.mjs?v=platform-2';
import {departureDay} from './train-departures.mjs?v=gifts-1';

const iso = date => date.toISOString().slice(0,10);
const move = (date, days) => iso(new Date(Date.parse(date) + days * 86400000));
export function statsDates(period, today) {
  const d = new Date(today + 'T00:00Z');
  const y = d.getUTCFullYear(), m = d.getUTCMonth();
  const month = (offset, day=1) => iso(new Date(Date.UTC(y, m + offset, day)));
  if (period === 'week') {
    const monday = move(today, -(d.getUTCDay()+6)%7);
    return [move(monday,-7), move(monday,-1)];
  }
  if (period === 'month') return [month(-1), month(0,0)];
  if (period === 'year') return [(y-1)+'-01-01', (y-1)+'-12-31'];
  if (period === '7' || period === '30') return [move(today,1-Number(period)), today];
  if (period === '3m' || period === '12m') {
    const offset = period === '3m' ? -3 : -12;
    const lastDay = Number(month(offset+1,0).slice(-2));
    return [move(month(offset, Math.min(lastDay, d.getUTCDate())),1), today];
  }
  return ['', ''];
}

// Keep duty history independent from actual manifests, even on overlapping dates.
export function pastAssignments(history, today) {
  return history.filter(r => ['recorded','completed'].includes(r.status)).map(r => ({
    date: r.week && r.departureIndex != null ? move(r.week, departureDay(r)) : r.date,
    ownerKey: r.giftPlayerKey || r.playerKey,
    ownerName: r.giftName || r.currentName || r.name || r.originalName || r.sourceName || r.source_name,
    vipKey: r.vipPlayerKey, vip: r.vipName
  })).filter(r => r.date && r.date <= today && (r.ownerKey || r.ownerName));
}

export function summarizeTrains(records, roster, from, through, actual=true) {
  const selected = records.filter(t => (!from || t.date >= from) && (!through || t.date <= through));
  const players = new Map(), excluded = [];
  function person(key, uid, name) {
    if (!key && !uid && !name) return;
    const id = key ? 'key:'+key : uid ? 'uid:'+uid : 'label:'+name;
    if (!players.has(id)) players.set(id, {key, name:name || uid || key, uid, passenger:0, conductor:0, vip:0, otherTrains:0, share:0});
    const entry = players.get(id);
    if (uid) entry.uid = uid;
    return entry;
  }
  if (selected.length) for (const p of roster) person(p.key, null, p.name);
  for (const trip of selected) {
    const conductor = person(trip.ownerKey, trip.ownerUid, trip.ownerName || trip.conductor);
    const vip = person(trip.vipKey, trip.vipUid, trip.vip);
    if (conductor) conductor.conductor++;
    if (vip) vip.vip++;
    if (!actual) continue;
    const reserved = new Set([conductor,vip].filter(Boolean));
    const riding = new Set(trip.riders.map(r => person(r.key,r.uid,r.name)).filter(p => p && !reserved.has(p)));
    for (const p of riding) p.passenger++;
    excluded.push({reserved, seats:riding.size});
  }
  // A descriptive, equal-share reference only. Applications and membership
  // at departure are unknown. The comparison pool stays fixed when searching.
  for (const {reserved,seats} of excluded) {
    const pool = players.size - reserved.size;
    for (const p of players.values()) if (!reserved.has(p)) {
      p.otherTrains++;
      p.share += seats / pool;
    }
  }
  return {players:[...players.values()], trains:selected.length};
}

export function rankTrains(players, role, least=false, zeros=true) {
  const rows = players.filter(p => zeros || p[role] > 0).sort((a,b) =>
    (least ? 1 : -1) * (a[role]-b[role]) || a.name.localeCompare(b.name));
  let rank = 0;
  return rows.map((p,i) => {
    if (!i || rows[i-1][role] !== p[role]) rank = i+1;
    return {...p, rank, count:p[role]};
  });
}

const labels = {passenger:'Passenger', conductor:'Conductor', vip:'VIP'};
const periods = [['all','All records'],['week','Last week'],['month','Last month'],['3m','Last 3 months'],
  ['year','Last year'],['7','Last 7 days'],['30','Last 30 days'],['12m','Last 12 months'],['custom','Custom dates']];
const pct = (n,total) => total ? (100*n/total).toFixed(1)+'%' : '—';

export async function renderTrainStats(root, options) {
  const {loadManifest, data, openPlayer, e} = options;
  const today = data.trainToday || iso(new Date(Date.now()-7200000));
  const assignments = pastAssignments(data.history || [], today);
  let actual = true, role = 'passenger', bucket = null;
  const button = (label, action, cls) => {
    const b = e('button', label, cls);
    b.type = 'button';
    b.onclick = action;
    return b;
  };
  const choice = (title, options) => {
    const input = e('select',null,'th-filter');
    input.setAttribute('aria-label',title);
    for (const [key, text] of options) {
      const opt = e('option',text);
      opt.value = key;
      input.append(opt);
    }
    return input;
  };
  const field = (title, input) => {
    const wrap = e('label');
    wrap.append(e('span',title),input);
    return wrap;
  };
  root.replaceChildren(e('p','Loading train history…'));
  let trips;
  try {
    trips = options.target?.trips || (await loadManifest())?.trips;
    if (!Array.isArray(trips)) throw Error('Missing manifest');
  } catch {
    root.replaceChildren(e('p','Could not load the report.'),button('Retry loading',()=>renderTrainStats(root,options),'th-reset'));
    return;
  }
  if (!root.isConnected) return;
  const header = e('div',null,'ts-head'), modes = e('div',null,'th-type-tabs');
  const ridesBtn = button('Recorded rides',()=>switchMode(true)), dutiesBtn = button('Assignments',()=>switchMode(false));
  let cargo=!!options.target || new URLSearchParams(location.search).get('report')==='cargo';
  const cargoBtn=button('Train rewards',()=>{cargo=true;refresh();});
  modes.append(ridesBtn,dutiesBtn,cargoBtn);
  header.append(e('h2','Train stats'),modes);
  const controls = e('div',null,'ts-controls');
  const period = choice('Period',periods);
  const dates = ['From','Through'].map(label => {
    const input = e('input',null,'th-filter');
    input.type = 'date';
    input.onchange = () => {period.value='custom';refresh();};
    return {input,wrap:field(label,input)};
  });
  const [from,through] = dates.map(d=>d.input);
  period.onchange = () => {
    if (period.value === 'custom') {from.focus();return;}
    [from.value,through.value] = statsDates(period.value,today);
    refresh();
  };
  const coverage = e('div',null,'ts-coverage');
  controls.append(field('Period',period),...dates.map(d=>d.wrap),coverage);
  const description = e('p',null,'th-ride-note');
  const roles = e('div',null,'ts-roles'), chart = e('div',null,'ts-charts');
  const listHeader = e('div',null,'ts-list-head');
  const search = e('input',null,'th-search');
  search.type='search';
  search.placeholder='Search players';
  search.setAttribute('aria-label','Search players');
  search.autocomplete='off';
  const order = choice('Sort by',[['most','Most first'],['least','Fewest first']]);
  const zeros = e('input');
  zeros.type='checkbox';
  zeros.checked=true;
  const include = e('label');
  include.append(zeros,e('span','Include zeros'));
  const reset = button('Clear Filters',()=>{bucket=null;order.value='most';search.value='';zeros.checked=true;draw();},'th-reset');
  listHeader.append(search,order,include,reset);
  const summary = e('p',null,'ts-summary'), list = e('div',null,'ts-list');
  summary.setAttribute('role','status');
  const report = e('div',null,'ts-report');
  report.append(roles,chart,listHeader,summary,list);
  const rewards=e('div',null,'train-cargo');
  const updateCargo=cargoReport(rewards,{trips,e,button,choice,field,openPlayer,assignments,target:options.target});
  root.replaceChildren(header,controls,description,report,rewards);
  let stats, rows;
  search.oninput = showList;
  order.onchange = () => {bucket=null;draw();};
  zeros.onchange = () => {bucket=null;draw();};
  function switchMode(rides) {
    if (!cargo && actual === rides) return;
    cargo=false;
    actual=rides;
    role=actual?'passenger':'conductor';
    refresh();
  }
  function refresh() {
    bucket=null;
    ridesBtn.setAttribute('aria-pressed',String(!cargo && actual));
    dutiesBtn.setAttribute('aria-pressed',String(!cargo && !actual));
    cargoBtn.setAttribute('aria-pressed',String(cargo));
    rewards.hidden=!cargo;
    description.hidden=cargo;
    const records = cargo ? trips.filter(t=>t.cargo) : actual ? trips : assignments;
    const days = records.map(t=>t.date).sort();
    coverage.replaceChildren(e('span','Available records'),e('strong',days.length ? days[0]+' – '+days.at(-1) : '—'));
    if (cargo) {
      report.hidden=true;
      updateCargo(from.value,through.value);
      return;
    }
    stats = summarizeTrains(records,data.players||[],from.value,through.value,actual);
    report.hidden = !stats.trains;
    description.textContent = from.value && through.value && from.value > through.value ? 'Check the date range.' :
      !stats.trains ? 'No records in this period.' : actual ?
      'Recorded trains only. The comparison group includes the current roster and everyone recorded in this period.' :
      'Completed and historical assignments only. Attendance may be unconfirmed. Passenger records are separate.';
    if (!report.hidden) draw();
  }
  function draw() {
    roles.replaceChildren();
    for (const key of actual ? ['passenger','conductor','vip'] : ['conductor','vip']) {
      const total = stats.players.reduce((n,p)=>n+p[key],0);
      const distinct = stats.players.filter(p=>p[key]>0).length;
      const b = button(null,()=>{role=key;bucket=null;draw();roles.querySelector('[aria-pressed=true]').focus();});
      b.setAttribute('aria-pressed',String(key===role));
      const meta=e('span');
      meta.append(e('span','Players'),' ',String(distinct));
      b.append(e('span',labels[key]),e('strong',total.toLocaleString()),meta);
      roles.append(b);
    }
    rows=rankTrains(stats.players,role,order.value==='least',zeros.checked);
    chart.replaceChildren();
    if (!stats.players.some(p=>p[role])) {
      chart.append(e('p','No records in this period.'));
      rows=[];
    } else {
      const max = Math.max(...rows.map(p=>p.count));
      const step = Math.max(1,Math.ceil((max+1)/20));
      const bins = Array.from({length:Math.floor(max/step)+1},(_,i)=>({low:i*step,high:Math.min(max,(i+1)*step-1),n:0}));
      for (const row of rows) bins[Math.floor(row.count/step)].n++;
      const peak=Math.max(...bins.map(b=>b.n));
      const plot=e('section',null,'ts-plot'), columns=e('div',null,'ts-columns');
      const heading=e('div',null,'ts-caption');
      heading.append(e('h3','Distribution'),e('span','Players by count'));
      for (const bin of bins) {
        const col=button(null,()=>selectBin(bin));
        const bar=e('span',null,'ts-bar');
        bar.style.height=(100*bin.n/peak)+'%';
        bar.append(e('strong',bin.n || ''));
        const track=e('span',null,'ts-track');
        track.append(bar);
        col.disabled=!bin.n;
        col.dataset.low=bin.low;
        col.append(track,e('span',bin.low===bin.high ? bin.low : bin.low+'–'+bin.high));
        columns.append(col);
      }
      plot.append(heading,columns);
      const side=e('section',null,'ts-extremes');
      for (const [title,value] of [['Most',max],['Fewest',Math.min(...rows.map(p=>p.count))]]) {
        const tied=rows.filter(p=>p.count===value);
        const b=button(null,()=>selectBin({low:value,high:value}));
        const name=e('bdi',tied[0].name+(tied.length>1?'  +'+(tied.length-1):''));
        name.translate=false;
        b.append(e('span',title),e('strong',value),name);
        side.append(b);
      }
      chart.append(plot,side);
      const hint=e('p',null,'ts-hint');
      hint.append(e('span','Trains'),' ',String(stats.trains),' · ',e('span','Average'),' ',
        (rows.reduce((sum,r)=>sum+r.count,0)/rows.length).toFixed(1),' · ',e('span','Select a bar to filter the list.'));
      chart.append(hint);
      if (role==='passenger') {
        const explanation=e('div',null,'ts-reference');
        explanation.append(e('strong','Equal share'),e('span','The marker splits each train’s passenger seats evenly. Both the marker and ride rate exclude trains led by that player or ridden as VIP. We cannot see who applied or qualified, so differences do not prove favoritism.'));
        chart.append(explanation);
      }
    }
    showList();
  }
  function selectBin(bin) {
    bucket=bucket && bucket.low===bin.low && bucket.high===bin.high ? null : bin;
    search.value='';
    showList();
  }
  function showList() {
    for (const b of chart.querySelectorAll('[data-low]')) b.setAttribute('aria-pressed',String(Number(b.dataset.low)===bucket?.low));
    const q=search.value.trim().toLowerCase();
    const filtered=rows.filter(p=>(!bucket || p.count>=bucket.low && p.count<=bucket.high) &&
      (!q || p.name.toLowerCase().includes(q) || p.uid?.includes(q)));
    summary.replaceChildren(e('span',labels[role]),' · ',e('span','Players'),' '+filtered.length+' / '+rows.length);
    if (bucket) summary.append(' · ',e('strong',bucket.low===bucket.high?bucket.low:bucket.low+'–'+bucket.high), ' ',
      button('×',()=>{bucket=null;showList();},'ts-remove'));
    const clear=summary.querySelector('button');
    if (clear) clear.setAttribute('aria-label','Clear filters');
    list.replaceChildren();
    if (!filtered.length) {list.append(e('p','No matching players'));return;}
    const passengers=role==='passenger';
    const scale=Math.max(1,...rows.map(p=>passengers ? Math.max(p.count,p.share) : p.count));
    const head=e('div',null,'ts-line ts-labels');
    for (const label of ['Rank','Player',labels[role],actual?'Recorded rides':'Assignments',...(passengers?['Equal share']:[])]) head.append(e('span',label));
    list.dataset.passengers=String(passengers);
    list.append(head);
    for (const p of filtered) {
      const line=e('div',null,'ts-line');
      const name=p.key ? button(p.name,()=>openPlayer({key:p.key,name:p.name}),'th-player-link') : e('bdi',p.name);
      name.translate=false;
      const track=e('div',null,'ts-meter'), fill=e('div');
      fill.style.width=(100*p.count/scale)+'%';
      track.append(fill);
      if (passengers && p.otherTrains) {
        const mark=e('i');
        mark.style.insetInlineStart=(100*p.share/scale)+'%';
        track.append(mark);
      }
      const n=e('strong',passengers ? p.count+' / '+p.otherTrains : p.count);
      if (passengers) n.append(e('small',pct(p.count,p.otherTrains)));
      line.append(e('span',p.rank),name,track,n);
      if (passengers) line.append(e('span',p.otherTrains?p.share.toFixed(1):'—'));
      list.append(line);
    }
  }
  refresh();
}
