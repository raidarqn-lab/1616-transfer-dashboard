// Labels are the alliance catalog. Several tiers share an illustration.
const rewards={
 200221:['Speed','dash','green','5m'],200364:['Diamond','crystal','purple','100'],
 230006:['Ticket','ticket','gold'],400502:['Gear','gear','blue'],
 500103:['Chip','chip','blue'],500105:['Chip','chip','purple'],
 510026:['Ore','shards','green'],510031:['Ceramic','ceramic','gold'],
 510035:['Drone','rotor','gold'],510037:['Data','data','purple','10K'],
 520001:['EXP','blueprint','blue'],520002:['Iron','ingots','blue'],
 520003:['Food','bread','blue'],520004:['Coin','pile','blue'],
 520005:['Iron','ingots','purple'],520006:['Food','bread','purple'],
 520007:['Coin','pile','purple'],520010:['Coin','pile','gold'],
 520011:['EXP','blueprint','purple'],520016:['Emblem','star','green'],
 520017:['Blue / Gold','gear','gold'],521015:['Parts','component','gold'],
 560006:['Choice','choice','gold'],600003:['Alliance','points','gold','2.5K'],
 630013:['Lv. 3','drone','blue','Lv.3'],700002:['Chest','lid','gold'],
 701000:['Decor','decor','gold']
};
export const rewardArt=id=>rewards[id];
// Item IDs are stable even when the alliance uses a different label.
// The installed 1.0.373 catalog shares some images across rarity tiers.
const gameIcons={
 200221:'item204.png',
 200364:'item406.png',
 230006:'item230006.png',
 400502:'cfm_icon_baoxiang_putongziyuan.png',
 500103:'equipBoxBlue.png',
 500105:'item210463.png',
 510026:'item200023.png',
 510031:'icon_res_item_7005.png',
 510035:'icon_feijilingjian.png',
 510037:'sj_icon_zhandoushuju.png',
 520001:'icon_expbox.png',
 520002:'icon_ironbox.png',
 520003:'icon_breadbox.png',
 520004:'icon_coinbox.png',
 520005:'icon_ironbox.png',
 520006:'icon_breadbox.png',
 520007:'icon_coinbox.png',
 520010:'icon_coinbox.png',
 520011:'icon_expbox.png',
 520016:'item210451.png',
 520017:'itemResourceBox.png',
 521015:'icon_item_521015.png',
 560006:'ljq_icon_zixuanbaoxiang.png',
 600003:'item600001.png',
 630013:'icon_suijicheku.png',
 700002:'icon_baoxiang_jin.png',
 701000:'icon_zhuangshiwutujian.png',
};
const gallery='https://join1616.com/S5bg/assets/trains/';
export function illustrationUrl(key,edition='game'){
 if(edition==='game'&&Object.hasOwn(gameIcons,key))return gallery+'game/'+gameIcons[key];
 if(edition==='train'||edition==='classic')return gallery+'train-'+key+'--'+edition+'.svg'+(key==='heist'?'?v=md-coin-2':'');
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
 if(edition==='game')img.classList.add('tp-game');
 img.src=src;
 return img;
}
export function rewardTile(e,id,n,lost,edition='game'){
 const meta=rewards[id];
 const box=e('span',null,'tp-icon');
 box.dataset.item=id;
 box.setAttribute('aria-hidden','true');
 if(meta){
  box.dataset.tier=meta[2];
  box.append(illustration(e,id,edition,art(meta[1])));
  if(meta[3])box.append(e('span',meta[3],'tp-unit'));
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
    loss.append('−'+brief(n)+' ',e('span',rewards[id]?.[0]||label(id)));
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
     detail.replaceChildren(e('strong',label(id)),e('span','Original'),' '+count(n),e('span','Robbed'),' '+count(lost),e('span','Retained'),' '+count(kept));
     if(lost){
      const {robber}=haulLocations(cargo,id,lost);
      if(robber||!raids.length)detail.append(e('span','Robbed by'),identity(robber));
      else detail.append(e('span','See train losses'));
     }
     if(horizontal)wrap.append(detail);else bay.append(detail);
     detail.hidden=false;
    },'tp-slot');
    slot.title=label(id)+' · '+count(kept)+' / '+count(n);
    slot.setAttribute('aria-label',carName(i)+' · '+slot.title);
    slot.setAttribute('aria-pressed','false');
    const tile=rewardTile(e,id,n,lost,edition);
    if(heist&&lost){
     const thief=e('img',null,'tp-mini');
     thief.alt='';
     thief.src=new URL('./train-art/md-heist.svg?v=md-coin-2',import.meta.url).href;
     tile.lastElementChild.replaceWith(illustration(e,'heist',edition,thief));
    }
    slot.append(tile,e('span',rewards[id]?.[0]||label(id),'tp-label'));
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
