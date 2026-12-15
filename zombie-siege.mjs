// Read a single completed report through the private AVR leadership gate.
const el=(tag,text,cls)=>{
 const n=document.createElement(tag);
 if(text!=null)n.textContent=text;
 if(cls)n.className=cls;
 return n;
};
const normalize=value=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
export function filterSiege(rows,query,misses){
 const q=normalize(query);
 return rows.filter(r=>(!misses||r.wave<20)&&normalize(r.name).includes(q));
}
const fmt=n=>n.toLocaleString(document.documentElement.lang||'en');
const stamp=day=>new Date(day+'T00:00Z').toLocaleDateString(document.documentElement.lang||'en',
 {weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
export function mountSiege(root,call,openPlayer,covered=new Set()){
 const box=el('details',null,'hub-card siege-report'),summary=el('summary'),body=el('div');
 summary.append(el('strong','Zombie Siege'),el('small','Leadership only'));
 box.append(summary,body);root.replaceChildren(box);
 async function load(day){
  body.replaceChildren(el('span','Loading…'));
  try{
   const data=await call({action:'player-search',operation:'avr-policy',report:'siege',day});
   if(!root.isConnected||!box.isConnected)return;
   if(!data.allowed){box.remove();return;}
   if(!data.dates)throw Error();
   if(covered.size){
    data.dates=data.dates.filter(date=>!covered.has(date));
    if(!data.dates.length){box.remove();return;}
    if(data.event&&covered.has(data.event.day))return load(data.dates[0]);
   }
   if(!data.event){body.replaceChildren(el('span','No results yet.'));return;}
   render(data);
  }catch{
   const retry=el('button','Try Again');retry.type='button';retry.onclick=()=>load(day);
   body.replaceChildren(el('span','Could not load the report.'),retry);
  }
 }
 function render({dates,event}){
  const {day,time,rows,waves,stronghold}=event;
  const info=el('div',null,'siege-stats'),controls=el('div',null,'siege-filters');
  const picker=el('select');picker.setAttribute('aria-label','Event date');
  for(const date of dates)picker.add(new Option(stamp(date),date,false,date===day));
  picker.onchange=()=>load(picker.value);
  const passed=rows.filter(r=>r.wave===20).length;
  summary.replaceChildren(el('strong','Zombie Siege'),el('span',stamp(day)),el('small','Leadership only'));
  for(const [title,value] of [['Server time',time],['Stronghold',stronghold],['Waves defended',fmt(waves)],
    ['Passed',fmt(passed)+' / '+fmt(rows.length)],['Below wave 20',fmt(rows.length-passed)]]){
   const stat=el('div');stat.append(el('small',title),el('bdi',value));info.append(stat);
  }
  const query=el('input'),filter=el('button','Below wave 20');
  query.type='search';query.placeholder='Find a player';query.setAttribute('aria-label','Find a player');
  filter.type='button';filter.setAttribute('aria-pressed','false');controls.append(picker,query,filter);
  const wrap=el('div',null,'siege-scroll'),table=el('table'),head=el('thead'),tr=el('tr'),list=el('tbody');
  for(const label of ['Rank','Player','Power','Wave'])tr.append(el('th',label));
  head.append(tr);table.append(head,list);wrap.append(table);
  function update(){
   list.replaceChildren();
   for(const r of filterSiege(rows,query.value,filter.getAttribute('aria-pressed')==='true')){
    const row=el('tr'),name=el('td'),player=el('button'),text=el('bdi',r.name);
    player.type='button';text.setAttribute('translate','no');player.append(text);
    player.onclick=()=>openPlayer({key:r.key,name:r.name,alliance:'NvSP',server:'1616'});
    name.append(player);
    if(r.excused)name.append(el('small','Excused'));
    const wave=el('td');wave.append(el('bdi',fmt(r.wave)+' / 20'));
    row.classList.toggle('siege-miss',r.wave<20);
    row.append(el('td',fmt(r.rank)),name,el('td',fmt(r.power)),wave);list.append(row);
   }
   if(!list.children.length){
    const line=el('tr'),cell=el('td','No matching entries.');cell.colSpan=4;line.append(cell);list.append(line);
   }
   wrap.scrollTop=0;
  }
  filter.onclick=()=>{filter.setAttribute('aria-pressed',String(filter.getAttribute('aria-pressed')!=='true'));update();};
  query.oninput=update;update();body.replaceChildren(info,controls,wrap);
 }
 void load();
}
