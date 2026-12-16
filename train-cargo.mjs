import {platform,rewardTile} from './train-platform.mjs?v=2';
// The completed report has six stacks per car. Preserve duplicates in both
// visual views. Only the totals table combines stacks, and only by item ID.
export const items = {
  "200221": "5-minute Speed-Up",
  "200364": "100 Diamonds",
  "230006": "Recruitment Ticket",
  "400502": "Gear Material Chest",
  "500103": "Skill Chip Chest (SR)",
  "500105": "Skill Chip Chest (SSR)",
  "510026": "Upgrade Ore",
  "510031": "Dielectric Ceramic",
  "510035": "Drone Parts",
  "510037": "10K Battle Data",
  "520001": "Hero EXP Chest (SR)",
  "520002": "Iron Chest (SR)",
  "520003": "Food Chest (SR)",
  "520004": "Coin Chest (SR)",
  "520005": "Iron Chest (SSR)",
  "520006": "Food Chest (SSR)",
  "520007": "Coin Chest (SSR)",
  "520010": "Coin Chest (UR)",
  "520011": "Hero EXP Chest (SSR)",
  "520016": "Gold Emblem Chest",
  "520017": "Blue / Gold Chest",
  "521015": "Gold Component Chest",
  "560006": "Choice Chest",
  "600003": "2,500 Alliance Contribution Points",
  "630013": "Lv. 3 Drone Component Chest",
  "700002": "Gold / Silver Chest",
  "701000": "Universal Decor Component"
};

export function seat(t, uid) {
  if (uid === t.ownerUid) return {role:'conductor',car:0};
  if (uid && uid === t.vipUid) return {role:'vip',car:null};
  const rider = t.riders.find(p => p.uid === uid);
  return rider ? {role:'passenger',car:rider.carriage} : null;
}

export function selectTrips(trips,{from,through,player,role,fare,outcome,includeMissing=false}) {
  return trips.filter(t => {
    if ((!t.cargo && (!includeMissing || fare || outcome)) || from && t.date < from || through && t.date > through) return false;
    if (fare && t.cargo.paid !== (fare==='paid')) return false;
    if (outcome && !!t.cargo.robberies !== (outcome==='robbed')) return false;
    const place = player && seat(t,player);
    return !player || !!place && (!role || place.role===role);
  });
}

export function summarizeCargo(trips,player) {
  const items = new Map(), days = new Set();
  const counts = {conductor:0,vip:0,passenger:0,robbed:0,paid:0,losses:0,cars:0};
  for (const t of trips) {
    const place = player && seat(t,player);
    if (player && !place) continue;
    days.add(t.date);
    if (place) counts[place.role]++;
    else {
      counts.conductor++;
      if (t.vipUid) counts.vip++;
      counts.passenger+=t.riders.length;
    }
    if (t.cargo.robberies) counts.robbed++;
    if (t.cargo.paid) counts.paid++;
    t.cargo.cars.forEach((slots,i)=>{
      if (place && !(place.role==='vip' ? t.cargo.vipCars?.includes(i) : place.car===i)) return;
      counts.cars++;
      if (slots.some(s=>s[2])) counts.losses++;
      for (const [id,n,lost,kept] of slots) {
        const row=items.get(id) || [id,0,0,0];
        row[1]+=n; row[2]+=lost; row[3]+=kept;
        items.set(id,row);
      }
    });
  }
  return {...counts,days:days.size,rows:[...items.values()]};
}

// Alliance labels take precedence. Expose the alternate catalog terms
// separately so an ambiguous icon never becomes an item identity.
const catalog = {
  "200221": "5m Research Speed-up",
  "230006": "Hero Recruitment Ticket",
  "400502": "Resource Choice Chest (SR)",
  "500103": "Gear Chest (SR)",
  "500105": "Gear Chest (SSR)",
  "510037": "Battle Data 10K",
  "520016": "5-min Speed-up Chest",
  "520017": "Resource Choice Chest (UR)",
  "521015": "Skill Medal & Overlord Skill Badge Choice Chest",
  "560006": "Hero Shard and Exclusive Weapon Choice Chest",
  "630013": "Lv 3 Drone Component Chest",
  "700002": "Decoration Chest (UR)"
};
const label = id => items[id] || '#'+id;
const num = n => n.toLocaleString();
const carName = i => i ? 'Carriage '+i : 'Engine';
const fareName = t => t.cargo.paid ? 'Paid' : 'Free';
const tripLabel = t => [t.date,t.time,fareName(t),t.ownerName || t.conductor].join(' · ');
const people = t => [{uid:t.ownerUid,key:t.ownerKey,name:t.ownerName || t.conductor},
  ...(t.vipUid ? [{uid:t.vipUid,key:t.vipKey,name:t.vip}] : []),...t.riders];

export function cargoReport(root,{trips,e,button,choice,field,openPlayer,assignments,history}) {
  const names = new Map();
  for (const t of trips) for (const p of people(t)) if (!names.has(p.uid)) names.set(p.uid,p.name);
  const sorted=[...names].sort((a,b)=>a[1].localeCompare(b[1]));
  const player=choice('Player',[['','All players'],...sorted]);
  const role=choice('Role',[['','All roles'],['conductor','Conductor'],['vip','VIP'],['passenger','Passenger']]);
  const fare=choice('Train',[['','All trains'],['free','Free'],['paid','Paid']]);
  const outcome=choice('Outcome',[['','All outcomes'],['safe','Safe arrivals'],['robbed','Robbed']]);
  const filters=e('div',null,'ts-controls tc-filters');
  const tabs=e('div',null,'th-type-tabs'), content=e('div',null,'tc-content');
  const picker=e('div',null,'tc-trip'), train=choice('Departure',[]);
  const clear=button('Clear Filters',()=>{
    player.value=role.value=fare.value=outcome.value='';
    if(history){start=end='';for(const d of dates)d.value='';}
    filter();
  },'th-reset');
  filters.append(field('Player',player),field('Role',role),field('Train',fare),field('Outcome',outcome),clear);
  const params=new URLSearchParams(location.search);
  if(history&&params.get('outcome')==='robbed')outcome.value='robbed';
  let mode=history?.mode || 'totals', car=0, selected=[], start='', end='';
  const dates=[];
  if(history){
    for(const title of ['From','Through']){
      const date=e('input',null,'th-filter');
      date.type='date';
      dates.push(date);
      filters.insertBefore(field(title,date),clear);
      date.onchange=()=>{[start,end]=dates.map(x=>x.value);filter();};
    }
    for (const [key,title] of [['pocket','Pocket manifest'],['overhead','Overhead'],['heist','MD Heist'],['breakdown','Breakdown'],['inside','In carriage']]) {
      const b=button(title,()=>{mode=key;history.change(key);draw();});
      b.dataset.view=key;
      tabs.append(b);
    }
  }
  const edition=choice('Artwork',[['original','Portal original'],['train','Train · Full colour'],['classic','1616 Classic']]);
  const artField=field('Artwork',edition);
  if(history&&['classic','train'].includes(params.get('art')))edition.value=params.get('art');
  edition.onchange=draw;
  if(history)filters.insertBefore(artField,clear);
  const newer=button('‹',()=>move(-1),'th-reset'), older=button('›',()=>move(1),'th-reset');
  newer.setAttribute('aria-label','Newer train');
  older.setAttribute('aria-label','Older train');
  picker.append(newer,train,older);
  root.append(filters,tabs,picker,content);
  function move(step) {
    train.selectedIndex+=step;
    pickCar();
    draw();
  }
  function pickCar() {
    const t=selected[train.selectedIndex];
    car=(t && player.value && seat(t,player.value)?.car) || 0;
  }
  train.onchange=()=>{pickCar();draw();};
  for (const c of [player,role,fare,outcome]) c.onchange=filter;
  function filter(id) {
    role.disabled=!player.value;
    if (!player.value) role.value='';
    selected=selectTrips(trips,{includeMissing:mode==='grid',from:start,through:end,player:player.value,role:role.value,fare:fare.value,outcome:outcome.value});
    const old=['string','number'].includes(typeof id)?String(id):train.value;
    train.replaceChildren(...selected.map(t=>{
      if(!t.cargo)return new Option(t.date+' · '+t.time,t.id);
      const opt=e('option',tripLabel(t)+(t.cargo.robberies?' · Robbed':''));
      opt.value=t.id;
      opt.translate=false;
      return opt;
    }));
    if (selected.some(t=>String(t.id)===old)) train.value=old;
    pickCar();
    draw();
  }
  function icon(id) {
    if (typeof id==='number') return rewardTile(e,id,null,0,edition.value);
    const art=e('span',null,'tc-art');
    art.dataset.item=id;
    art.setAttribute('aria-hidden','true');
    return art;
  }
  function itemName(id) {
    const wrap=e('span',null,'tc-name');
    wrap.append(e('span',label(id)));
    if (catalog[id]) {
      const details=e('details');
      const summary=e('summary','#'+id);
      summary.title='Game catalog';
      details.append(summary,e('small',catalog[id]));
      wrap.append(details);
    } else wrap.append(e('small','#'+id));
    return wrap;
  }
  function statGrid(entries) {
    const grid=e('dl',null,'tc-stats');
    for (const [name,n] of entries) {
      const cell=e('div');
      cell.append(e('dt',name),e('dd',num(n)));
      grid.append(cell);
    }
    return grid;
  }
  function link(p) {
    const n=p.key ? button(p.name,()=>openPlayer(p),'th-player-link') : e('bdi',p.name);
    n.translate=false;
    return n;
  }
  function totals() {
    const uid=player.value, s=summarizeCargo(selected,uid), n=selected.length;
    const safe=n-s.robbed;
    const rows=s.rows.sort((a,b)=>label(a[0]).localeCompare(label(b[0])));
    const stats=[['Trains',n],['Safe arrivals',safe],['Robbed',s.robbed],['Safe arrival rate',Math.round(100*safe/n)+'%'],
      ['Carriage losses',s.losses],['Days traveled',s.days],['Free / paid',(n-s.paid)+' / '+s.paid],
      ['Conductor',s.conductor],['VIP',s.vip],['Passenger',s.passenger]];
    if (uid) {
      const key=people(selected[0]).find(p=>p.uid===uid)?.key;
      if (key && !history) {
        const duties=assignments.filter(a=>(!start||a.date>=start)&&(!end||a.date<=end));
        stats.push(['Assigned conductor',duties.filter(a=>a.ownerKey===key).length],
          ['Assigned VIP',duties.filter(a=>a.vipKey===key).length]);
      }
    }
    content.append(statGrid(stats));
    if (stats.length>10) content.append(e('p','Assignments use only the date range.','th-ride-note'));
    content.append(e('h3','Train rewards'),statGrid([['Reward types',rows.length],
      ['Types retained',rows.filter(row=>row[3]).length],['Types robbed',rows.filter(row=>row[2]).length]]),
      e('p',uid?'Includes recorded VIP carriages. Totals describe carriage contents.':
        'Carriage totals across recorded trains. Individual payouts are separate.','th-ride-note'));
    if (!rows.length) return;
    const table=e('table',null,'tc-table'), head=table.createTHead().insertRow();
    for (const text of ['Reward','Original','Robbed','Retained']) head.append(e('th',text));
    const body=table.createTBody();
    for (const [id,n,lost,kept] of rows) {
      const tr=body.insertRow(), item=e('div',null,'tc-reward');
      item.append(icon(id),itemName(id));
      tr.insertCell().append(item);
      tr.insertCell().textContent=num(n);
      const stolen=tr.insertCell();
      stolen.textContent=num(lost);
      if (lost) stolen.className='tc-lost';
      const bar=e('span',null,'tc-bar');
      bar.style.width=(100*kept/n)+'%';
      tr.insertCell().append(num(kept),bar);
    }
    const wrap=e('div',null,'tc-scroll');
    wrap.append(table);
    content.append(wrap);
  }
  let sortBy=0, direction=-1, gridScroll=0;
  function grid(){
    const headings=['Departure','Conductor','VIP','Train','Passengers','Robberies reported','Stacks robbed','Robbed by'];
    const wrap=e('div',null,'tc-scroll tr-scroll'),table=e('table',null,'tr-table');
    const header=table.createTHead().insertRow();
    table.setAttribute('aria-label','Train history');
    headings.forEach((title,i)=>{
      const cell=e('th');
      cell.scope='col';
      if(i===sortBy)cell.setAttribute('aria-sort',direction===1?'ascending':'descending');
      const sort=button(title,()=>{
        direction=sortBy===i?-direction:1;sortBy=i;gridScroll=0;draw();
        content.querySelector('th[aria-sort] button').focus({preventScroll:true});
      });
      cell.append(sort);
      header.append(cell);
    });
    header.append(e('th','Visual'));
    const body=table.createTBody();
    for(const {trip,cells}of history.sort(selected,sortBy,direction)){
      const row=body.insertRow();
      if(train.value===String(trip.id))row.className='tr-current';
      cells.forEach((value,j)=>{
        const td=row.insertCell();
        if(j===1||(j===2&&trip.vipUid))td.append(link(people(trip)[j-1]));
        else {
          td.textContent=value??'—';
          if(j===7&&trip.cargo?.raids?.length)td.translate=false;
        }
        if((j===5||j===6)&&value)td.className='tc-lost';
      });
      const cell=row.insertCell();
      if(trip.cargo)cell.append(button('View train',()=>{gridScroll=wrap.scrollTop;history.open(trip);},'tr-open'));
      else cell.append('—');
    }
    wrap.append(table);
    const count=e('p',null,'th-count');
    count.append(e('span','Trains'),' · '+selected.length);
    content.append(count,wrap);
    wrap.scrollTop=gridScroll;
    gridScroll=0;
  }
  function draw() {
    tabs.hidden=mode==='grid'||mode==='totals';
    artField.hidden=tabs.hidden;
    for (const b of tabs.children) b.setAttribute('aria-pressed',String(mode===b.dataset.view));
    content.replaceChildren();
    picker.hidden=tabs.hidden||!selected.length;
    if (!selected.length) {
      content.append(e('p','No cargo reports match these filters.'));
      return;
    }
    if(mode==='grid')return grid();
    if (mode==='totals') return totals();
    const t=selected[train.selectedIndex];
    newer.disabled=train.selectedIndex===0;
    older.disabled=train.selectedIndex===selected.length-1;
    const view=platform(t,{e,button,link,label,carName,people,edition:edition.value,initial:car,select:i=>{car=i;},player:player.value});
    if (['pocket','overhead','heist'].includes(mode)) {
      content.append(view.draw(mode));
      return;
    }
    if(t.cargo.robberies)content.append(view.banner());
    const inside=mode==='inside', cars=t.cargo.cars;
    const crew=e('div',null,'tc-crew');
    for (const [title,p] of [['Conductor',people(t)[0]],['VIP',t.vipUid && people(t)[1]]]) {
      const box=e('div');
      box.append(e('small',title),p?link(p):'—');
      crew.append(box);
    }
    const seats=i=>i?t.riders.filter(p=>p.carriage===i):[people(t)[0]];
    content.append(crew,statGrid([['Robberies reported',t.cargo.robberies],['Occupied seats',1+t.riders.length],
      ['Reward types lost',new Set(cars.flat().filter(s=>s[2]).map(s=>s[0])).size]]));
    const fleet=e('div',null,'tc-fleet'+(inside?' tc-inside':''));
    const place=player.value && seat(t,player.value);
    cars.forEach((slots,i)=>{
      const losses=slots.filter(s=>s[2]).length;
      const vehicle=button(null,()=>{
        const scroll=fleet.scrollLeft;
        car=i;
        draw();
        content.querySelector('.tc-fleet').scrollLeft=scroll;
        content.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      },'tc-car');
      vehicle.setAttribute('aria-pressed',String(car===i));
      const heading=e('strong',carName(i));
      const flag=e('span',losses?'−'+losses:'✓',losses?'tc-lost':'tc-good');
      flag.title=losses?'Stacks robbed':'No losses';
      heading.append(flag);
      vehicle.append(heading);
      if (inside && !i) vehicle.append(e('span',null,'tc-stack'));
      if (inside) {
        const hold=e('span',null,'tc-hold');
        for (const [id,n,lost,kept] of slots) {
          const tile=e('span',null,'tc-slot'+(lost?' tc-hit':''));
          tile.title=label(id)+' · '+num(kept)+' / '+num(n);
          tile.setAttribute('aria-label',tile.title);
          tile.append(icon(id),e('b',lost?'−'+num(lost):'×'+num(n)));
          hold.append(tile);
        }
        vehicle.append(hold);
      } else vehicle.append(icon(i?'car':'engine'));
      const capacity=e('span',seats(i).length+' / '+(i?7:1));
      if (place?.car===i) capacity.append(' · ',e('span','Selected player'));
      vehicle.append(capacity);
      fleet.append(vehicle);
    });
    content.append(fleet);
    if (inside) content.append(e('p','Red marks show stolen stacks. Select a carriage for details.','th-ride-note'));
    const title=e('h3',carName(car)), cards=e('div',null,'tc-cards');
    for (const [id,n,lost,kept] of cars[car]) {
      const card=e('div',null,'tc-card'+(lost?' tc-hit':''));
      card.append(icon(id),itemName(id),e('b','× '+num(n)));
      if (lost) {
        const loss=e('span',null,'tc-lost');
        loss.append(e('span','Robbed'),' −'+num(lost));
        card.append(loss);
      }
      const left=e('span',null,'tc-good');
      left.append(e('span','Retained'),' '+num(kept));
      card.append(left);
      cards.append(card);
    }
    const riders=e('div',null,'tc-riders');
    for (const p of seats(car)) riders.append(link(p));
    const h=e('h3','Passengers');
    h.append(' · '+seats(car).length+' / '+(car?7:1));
    content.append(title,cards,h,riders);
  }
  if(history)return (next,id)=>{
    if(id!=null&&!selected.some(trip=>trip.id===id)){
      player.value=role.value=fare.value=outcome.value=start=end='';
      for(const d of dates)d.value='';
    }
    mode=next;
    filter(id);
  };
  return (from,through)=>{start=from;end=through;filter();};
}
