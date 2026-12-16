import {rewards} from './train-rewards.mjs?v=items-1';
export function rewardArt(id){
 const item=rewards[id];
 if(item)return [item.short,item.fallback,item.tier,item.unit];
}
const gallery='https://join1616.com/S5bg/assets/trains/';
export function illustrationUrl(key,edition='game'){
 if(Object.hasOwn(rewards,key)&&(edition==='game'||rewards[key].gameOnly))return gallery+'game/'+rewards[key].icon;
 if(edition==='train'||edition==='classic')return gallery+'train-'+key+'--'+edition+'.svg'+(key==='heist'?'?v=md-coin-2':Object.hasOwn(rewards,key)?'?v=items-1':'');
 return null;
}
const svgNS='http://www.w3.org/2000/svg';
function art(name){
 const svg=document.createElementNS(svgNS,'svg'), use=document.createElementNS(svgNS,'use');
 svg.setAttribute('viewBox','0 0 64 64');
 svg.setAttribute('aria-hidden','true');
 use.setAttribute('href',new URL('./train-art/rewards.svg?v=1#rail-'+name,import.meta.url).href);
 svg.append(use);
 return svg;
}
const count=n=>n.toLocaleString();
const brief=n=>n>=1000&&n%100===0?(n/1000).toFixed(1)+'K':count(n);
function illustration(e,key,edition,fallback){
 const src=illustrationUrl(key,edition);
 if(!src)return fallback;
 const img=e('img',null,fallback.classList.contains('tp-mini')?'tp-mini':'tp-alt');
 img.alt='';
 img.addEventListener('error',()=>img.replaceWith(fallback),{once:true});
 if(edition==='game'||rewards[key]?.gameOnly)img.classList.add('tp-game');
 img.src=src;
 return img;
}
export function rewardTile(e,id,n,lost,edition='game'){
 const meta=rewards[id];
 const box=e('span',null,'tp-icon');
 box.dataset.item=id;
 box.setAttribute('aria-hidden','true');
 if(meta){
  box.dataset.tier=meta.tier;
  box.append(illustration(e,id,edition,art(meta.fallback)));
  if(meta.unit)box.append(e('span',meta.unit,'tp-unit'));
 }else box.append(e('span','?'));
 if(n)box.append(e('b',brief(n),'tp-qty'));
 if(lost){
  box.classList.add('tp-stolen');
  box.append(illustration(e,'robber',edition,art('robber')));
 }
 return box;
}
const raider=r=>[(r.abbr?'['+r.abbr+']':''),r.name,r.server?'#'+r.server:''].filter(Boolean).join(' ');
// A pair of identical losses in separate cars cannot be assigned to
// different attackers without per-car evidence. Show those at train level.
export function haulLocations(cargo,id,n){
 const cars=[];
 cargo.cars.forEach((slots,i)=>{
  if(slots.some(s=>s[0]===id&&s[2]===n))cars.push(i);
 });
 const thieves=(cargo.raids||[]).filter(r=>r.loot.some(s=>s[0]===id&&s[1]===n));
 return {car:cars.length===1?cars[0]:null,robber:thieves.length===1?thieves[0]:null};
}
export function platform(t,{e,button,link,label,carName,people,initial,select,player,edition='game'}){
 const cargo=t.cargo, raids=cargo.raids||[], picks=cargo.vipCars||[];
 const riders=i=>i?t.riders.filter(p=>p.carriage===i):people(t).slice(0,t.vipUid?2:1);
 const losses=cargo.cars.flat().filter(s=>s[2]);
 function identity(r){
  const name=e('bdi',r&&raider(r)||'Unknown robber');
  if(r&&raider(r))name.translate=false;
  return name;
 }
 function banner(heist=false){
  const box=e('div',null,heist?'tp-heist':'tp-log');
  if(!cargo.robberies&&!heist)return box;
  const reports=raids.length?raids:[{loot:losses.map(([id,,lost])=>[id,lost])}];
  for(const report of reports){
   const line=e('div',null,'tp-raid'), who=e('div',null,'tp-who');
   const pic=heist?e('img'):art('robber');
   if(heist){pic.alt='';pic.src=new URL('./train-art/md-heist.svg?v=md-coin-2',import.meta.url).href;}
   who.append(e('small',cargo.robberies?'Robbed by':'Safe arrival'));
   if(cargo.robberies)who.append(identity(report));
   else who.append(e('strong','No losses'));
   line.append(illustration(e,heist?'heist':'robber',edition,pic),who);
   const loot=e('div',null,'tp-taken');
   for(const [id,n] of report.loot){
    const {car}=haulLocations(cargo,id,n);
    const chunk=e('div'), info=e('div');
    const place=car===null?'Train':carName(car);
    chunk.title=label(id)+' · '+place+' −'+count(n);
    if(heist)info.append(e('strong',label(id)));
    info.append(e('span',place),' −'+count(n));
    chunk.append(rewardTile(e,id,null,0,edition),info);
    loot.append(chunk);
   }
   line.append(loot);
   box.append(line);
  }
  return box;
 }
 function draw(mode){
  const horizontal=mode==='overhead', heist=mode==='heist';
  const wrap=e('div',null,'tp-panel '+(horizontal?'tp-map':'tp-pocket'));
  const header=e('div',null,'tp-head'), title=e('div');
  title.append(e('small',t.date+' · '+t.time+' · '),e('small',cargo.paid?'Paid':'Free'),
   e('strong',heist?'MD Heist':horizontal?'Overhead':'Pocket manifest'));
  const status=e('div',null,'tp-status');
  if(picks.length)status.append(e('span','✓ VIP '+picks.join(' & ')));
  if(losses.length)status.append(e('span','Stacks robbed','tc-lost'),' × '+losses.length);
  else status.append(e('span','Safe arrival'));
  header.append(title,status);
  wrap.append(header,banner(heist));
  const grid=e('div',null,'tp-cars'), track=e('div',null,'tp-track');
  const detail=e('div',null,'tp-detail');
  detail.hidden=true;
  detail.setAttribute('role','status');
  const vehicles=[],bays=[];
  function choose(i){
   select(i);
   detail.hidden=true;
   wrap.querySelectorAll('.tp-slot[aria-pressed=true]').forEach(b=>b.setAttribute('aria-pressed','false'));
   bays.forEach((b,k)=>{
    b.classList.toggle('tp-selected',k===i);
    vehicles[k].setAttribute('aria-pressed',String(k===i));
   });
  }
  cargo.cars.forEach((slots,i)=>{
   const vehicle=button(null,()=>choose(i),'tp-vehicle');
   vehicle.setAttribute('aria-label',carName(i));
   const image=e('img');
   image.src=new URL('./train-art/platform-'+(i?'car':'engine')+'.svg',import.meta.url).href;
   image.alt='';
   vehicle.append(image);
   vehicles.push(vehicle);
   const bay=e('div',null,'tp-bay'), contents=e('div',null,'tp-cargo'), roster=e('div',null,'tp-roster');
   bays.push(bay);
   if(horizontal){vehicle.append(e('span',i||'E'));track.append(vehicle);}
   else bay.append(vehicle);
   const crew=riders(i);
   const head=e('div',null,'tp-car-title');
   head.append(e('strong',carName(i)),e('span',i?crew.length+' / 7':'1 / 1'));
   const flags=e('div',null,'tp-flags');
   if(picks.includes(i))flags.append(e('b','✓ VIP'));
   const stolen=slots.filter(s=>s[2]);
   if(stolen.length)for(const [id,,n] of stolen){
    const loss=e('span',null,'tc-lost');
    loss.append('−'+brief(n)+' ',e('span',rewards[id]?.short||label(id)));
    flags.append(loss);
   }else flags.append(e('span','No losses','tc-good'));
   head.append(flags);
   const inventory=e('div',null,'tp-inventory');
   for(const [id,n,lost,kept] of slots){
    const slot=button(null,()=>{
     const active=slot.getAttribute('aria-pressed')==='true';
     choose(i);
     if(active)return;
     slot.setAttribute('aria-pressed','true');
     detail.replaceChildren(e('strong',label(id)+' · #'+id),e('span','Original'),' '+count(n),e('span','Robbed'),' '+count(lost),e('span','Retained'),' '+count(kept));
     if(lost){
      const {robber}=haulLocations(cargo,id,lost);
      if(robber||!raids.length)detail.append(e('span','Robbed by'),identity(robber));
      else detail.append(e('span','See train losses'));
     }
     if(rewards[id]){
      const note=e('span',rewards[id].detail,'tp-effect');
      note.translate=false;
      detail.append(note);
     }
     if(horizontal)wrap.append(detail);else bay.append(detail);
     detail.hidden=false;
    },'tp-slot');
    slot.title=label(id)+' · #'+id+' · '+count(kept)+' / '+count(n);
    slot.setAttribute('aria-label',carName(i)+' · '+slot.title);
    slot.setAttribute('aria-pressed','false');
    const tile=rewardTile(e,id,n,lost,edition);
    if(heist&&lost){
     const thief=e('img',null,'tp-mini');
     thief.alt='';
     thief.src=new URL('./train-art/md-heist.svg?v=md-coin-2',import.meta.url).href;
     tile.lastElementChild.replaceWith(illustration(e,'heist',edition,thief));
    }
    slot.append(tile,e('span',rewards[id]?.short||label(id),'tp-label'));
    inventory.append(slot);
   }
   contents.append(head,inventory);
   if(horizontal)roster.append(e('small',i?'Passengers':'Crew'));
   crew.forEach((p,j)=>{
    const row=e('div',null,'tp-person');
    if(player===p.uid)row.classList.add('tp-match');
    if(!i)row.append(e('small',j?'VIP':'Conductor'));
    row.append(link(p));
    roster.append(row);
   });
   bay.append(contents,roster);
   grid.append(bay);
  });
  if(horizontal)wrap.append(track);
  wrap.append(grid);
  choose(initial);
  return wrap;
 }
 return {draw,banner};
}
