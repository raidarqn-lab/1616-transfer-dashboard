// Dates are server dates. Use the selected week for Awards and the
// published queue for current positions. A draft must never hide a penalty.
import {validDate} from './member-absences-core.mjs?v=server-utc2-1';
import {penaltyReason} from './hub-eligibility.mjs?v=1';
const shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
export function trainRestrictions({data,week,rotationQueue=[]}){
 if(!validDate(week))return [];
 const end=shift(week,7),nextEnd=shift(week,14),players=new Map(data.players.map(p=>[String(p.key),p])),result=new Map();
 function find(key){
  const id=String(key),p=players.get(id);
  if(!p||!p.name)return;
  if(!result.has(id))result.set(id,{key:p.key,name:p.name,bans:[],rotation:null});
  return result.get(id);
 }
 for(const w of data.trainWarnings||[]){
  if(!validDate(w.week)||!validDate(w.end)||w.week>=end||w.end<=week||w.active===false)continue;
  const item=find(w.playerKey);
  if(!item)continue;
  item.warnings??=[];
  if(item.warnings.some(x=>x.week===w.week))continue;
  item.warnings.push({week:w.week,end:w.end,reason:penaltyReason(w.reason),
   incidents:(w.incidents||[]).filter(i=>validDate(i.date)).map(i=>({date:i.date,reason:penaltyReason(i.reason)}))});
 }
 for(const b of data.awardBans||[]){
  if(!validDate(b.start)||!validDate(b.end)||b.start>=b.end||b.end<=week||b.start>=nextEnd||b.active===false)continue;
  const start=b.award==='top-vs'?[week,end].find(d=>d>=b.start&&d<b.end):b.start;
  if(!start)continue;
  const item=find(b.playerKey);
  if(!item)continue;
  if(b.reviewRequired===true)item.reviewRequired=true;
  const reasons=new Map();
  for(const i of b.incidents||[]){
   const date=i.incidentOn||i.date;
   if(validDate(date))reasons.set(date+'|'+i.reason,{date,reason:penaltyReason(i.reason)});
  }
  item.bans.push({current:start<end,next:b.end>end&&(b.award!=='top-vs'||b.start<=end),start:b.start,end:b.end,through:shift(b.end,-1),scope:b.award==='top-vs'?'Top VS':'All awards',
   reason:penaltyReason(b.reason),incidents:[...reasons.values()].sort((a,b)=>a.date.localeCompare(b.date))});
 }
 for(const [index,p] of rotationQueue.entries()){
  const move=p.holdOver;
  if(move?.policy!=='eligibility'||!validDate(move.date)||move.date>=end)continue;
  const item=find(p.key);
  if(item)item.rotation={position:index+1,date:move.date,incidentOn:move.incidentOn,reason:penaltyReason(move.reason)};
 }
 // Repeated violation weeks renew the same restriction. Show one return
 // date for contiguous windows while retaining each contributing incident.
 for(const item of result.values()){
  const merged=[];
  for(const ban of item.bans.sort((a,b)=>a.scope.localeCompare(b.scope)||a.start.localeCompare(b.start))){
   const prior=merged.at(-1);
   if(prior&&prior.scope===ban.scope&&prior.end>=ban.start){
    prior.current||=ban.current;prior.next||=ban.next;
    if(prior.end<ban.end){prior.end=ban.end;prior.through=ban.through;}

    prior.notes=[...new Set([...(prior.notes||(!prior.incidents.length?[prior.reason]:[])),...(!ban.incidents.length?[ban.reason]:[])])];
    prior.incidents=[...new Map([...prior.incidents,...ban.incidents].map(i=>[i.date+'|'+i.reason,i])).values()];
   }else merged.push(ban);
  }
  item.bans=merged;
 }
 return [...result.values()].sort((a,b)=>Number(!!b.bans.length)-Number(!!a.bans.length)||a.name.localeCompare(b.name));
}
function el(tag,...children){
 const n=document.createElement(tag);n.append(...children);return n;
}
function raw(value){
 const n=el('bdi',String(value));n.translate=false;return n;
}
function button(label,fn){
 const b=el('button',label);b.type='button';b.className='eq-button';b.onclick=fn;return b;
}
const matchKey=s=>s.normalize('NFKC').toLowerCase().trim();
const filters=['all','current','next','rotation'];
export function selectRestrictions(rows,filter,query='',sort='name',descending=false){
 const needle=matchKey(query);
 const compare=(a,b)=>{
  const value=r=>sort==='position'?r.rotation?.position:sort==='end'?r.bans[0]?.end:sort==='start'?r.bans[0]?.start:r.name;
  const x=value(a),y=value(b);
  if(x==null&&y!=null)return 1;
  if(y==null&&x!=null)return -1;
  const order=sort==='position'?(x||0)-(y||0):String(x??'').localeCompare(String(y??''),undefined,{numeric:true,sensitivity:'base'});
  return (descending?-order:order)||a.name.localeCompare(b.name);
 };
 return rows.filter(row=>matchKey(row.name).includes(needle)&&
  (filter==='all'||(filter==='rotation'?!!row.rotation:row.bans.some(b=>b[filter]===true)))).sort(compare);
}
function node(tag,cls,...children){
 const n=el(tag,...children);n.className=cls;return n;
}
function control(cls,fn,...items){
 const n=button('',fn);n.className=cls;n.replaceChildren(...items);return n;
}
function icon(path){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const p=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 p.setAttribute('d',path);svg.append(p);return svg;
}
let disclosureId=0;
export function mountTrainBans(host,context){
 const {data,openPlayer,week,state={}}=context;
 const panel=node('section','eq train-restrictions');
 const title=node('span','tb-title','Train penalties');
 const bar=node('div','tb-head');
 const heading=node('h3','tb-heading');
 const mark=node('span','tb-watermark',icon('M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M5.7 5.7l12.6 12.6'));
 mark.setAttribute('aria-hidden','true');
 heading.append(title,mark);panel.append(heading);host.append(panel);
 if(!Array.isArray(data?.players)||!Array.isArray(data.awardBans)||!Array.isArray(data.rotationPenalties)){
  heading.append(el('small','Unavailable'));return;
 }
 const rows=trainRestrictions(context);
 title.append(raw(rows.length));
 if(!rows.length){heading.append(el('small','No active bans'));return;}
 if(state.week!==week)Object.assign(state,{week,filter:'all',query:'',sort:'name',descending:false,expanded:false,scroll:0,collapsed:false});
 const body=node('div','tb-body',bar);
 body.id='train-penalties-'+(++disclosureId);
 const toggle=control('tb-disclosure',()=>{
  if(!state.collapsed)state.scroll=viewport.scrollTop;
  state.collapsed=!state.collapsed;
  disclose();
 },title,mark,icon('M6 9l6 6 6-6'));
 toggle.setAttribute('aria-controls',body.id);
 heading.replaceChildren(toggle);
 panel.append(body);
 function disclose(){
  body.hidden=!!state.collapsed;
  toggle.setAttribute('aria-expanded',String(!body.hidden));
  if(!body.hidden)viewport.scrollTop=state.scroll;
 }
 const fmt=options=>new Intl.DateTimeFormat(document.documentElement.lang||'en',{month:'short',day:'numeric',timeZone:'UTC',...options});
 const short=fmt({}),full=fmt({year:'numeric'});
 const date=d=>full.format(new Date(d));
 const range=(a,b)=>short.formatRange(new Date(a),new Date(b));
 const search=el('input');search.type='search';search.placeholder='Search players';search.value=state.query;
 search.setAttribute('aria-label','Search players');
 const toolbar=node('div','tb-tools',node('label','tb-search',search));
 bar.append(toolbar);
 const expand=control('tb-expand',()=>{state.expanded=!state.expanded;size();});
 toolbar.append(expand);
 const facets=node('div','tb-filters');facets.setAttribute('role','group');facets.setAttribute('aria-label','Train penalties');
 const labels=['All','Awards Train','Awards Train','Train rotation'];
 const tabs=filters.map((key,i)=>{
  const count=selectRestrictions(rows,key).length;
  const b=control('tb-filter',()=>{state.filter=key;render(true);},el('span',labels[i]));
  if(i===1||i===2){
   const start=shift(week,(i-1)*7);
   const last=shift(start,6);
   b.append(raw(start.slice(0,4)===last.slice(0,4)?range(start,last):short.format(new Date(start))+'–'+short.format(new Date(last))));
  }
  b.append(node('bdi','tb-count',String(count)));b.dataset.filter=key;facets.append(b);return b;
 });
 const viewport=node('div','tb-view'),head=node('div','tb-grid tb-cols');
 const list=node('div','tb-list'),status=node('span','tb-status');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const cols=[['name','Player'],['start','Awards Train'],['end','Eligible again'],['position','Rotation queue']];
 const sorts=cols.map(([key,label])=>{
  const b=control('tb-sort',()=>{
   state.descending=state.sort===key&&!state.descending;state.sort=key;render(true);
  },el('span',label),icon('M7 10l5-5 5 5M7 14l5 5 5-5'));
  b.dataset.sort=key;head.append(b);return b;
 });
 head.append(el('span','Reason'),el('span',''));
 viewport.append(head,list);
 const empty=node('div','tb-empty',el('span','No results'),control('tb-reset',()=>{
  state.query=search.value='';state.filter='all';render(true);search.focus();
 },'Reset'));
 body.append(facets,viewport,empty,status);
 function size(){
  panel.classList.toggle('tb-expanded',state.expanded);
  expand.setAttribute('aria-expanded',String(state.expanded));
  expand.replaceChildren(el('span',state.expanded?'Show less':'Show more'),icon('M6 9l6 6 6-6'));
 }
 function makeRow(entry){
  const trigger=control('tb-grid tb-row',()=>open(entry,trigger));
  trigger.dataset.key=entry.key;trigger.setAttribute('aria-haspopup','dialog');
  const name=node('strong','tb-name',raw(entry.name));
  const periods=node('span','tb-periods'),returns=node('span','tb-returns');
  for(const b of entry.bans){
   const when=node('span','tb-range',raw(range(b.start,b.through)));
   if(b.scope==='Top VS')when.prepend(el('small','Top VS'));
   periods.append(when);returns.append(raw(short.format(new Date(b.end))));
  }
  const queue=node('span','tb-queue',entry.rotation?raw('#'+entry.rotation.position):raw('—'));
  if(!entry.bans.length){periods.append(raw('—'));returns.append(raw('—'));}
  const reasons=new Set(entry.bans.flatMap(b=>b.incidents.length?b.incidents.map(i=>i.reason):[b.reason]));
  for(const b of entry.bans)for(const note of b.notes||[])reasons.add(note);
  if(entry.rotation)reasons.add(entry.rotation.reason);
  const why=node('span','tb-why');
  if(entry.reviewRequired)why.append(el('strong','Leadership review required'));
  if(entry.warnings?.length)why.append(el('strong','Train warning'));
  for(const reason of reasons)why.append(el('span',reason));
  for(const [cell,label] of [[periods,'Awards Train'],[returns,'Eligible again'],[queue,'Rotation queue']])cell.prepend(node('small','tb-label',label));
  trigger.append(name,periods,returns,queue,why,icon('M9 5l7 7-7 7'));
  return trigger;
 }
 const buttons=new Map(rows.map(entry=>[entry.key,makeRow(entry)]));
 function render(reset=false){
  const matches=selectRestrictions(rows,state.filter,state.query,state.sort,state.descending);
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(filters[i]===state.filter)));
  sorts.forEach((b,i)=>{
   const selected=cols[i][0]===state.sort;
   b.setAttribute('aria-pressed',String(selected));
   b.dataset.direction=selected?(state.descending?'down':'up'):'';
  });
  list.replaceChildren(...matches.map(row=>buttons.get(row.key)));
  if(reset)state.scroll=0;
  viewport.hidden=!matches.length;empty.hidden=!!matches.length;
  viewport.scrollTop=state.scroll;
  status.textContent=matches.length+' / '+rows.length;
  expand.hidden=rows.length<=5;size();
 }
 viewport.onscroll=()=>{if(!body.hidden)state.scroll=viewport.scrollTop;};
 search.oninput=()=>{state.query=search.value;render(true);};
 render();disclose();
 function open(entry,trigger){
  const dialog=node('dialog','eq train-restriction');
  const heading=el('h2',raw(entry.name));heading.id='train-ban-player';
  dialog.setAttribute('aria-labelledby',heading.id);
  const dismiss=()=>dialog.close();
  const close=control('tb-close',dismiss,icon('M6 6l12 12M18 6L6 18'));
  close.setAttribute('aria-label','Close');
  dialog.append(node('div','tb-detail-head',heading,close));
  const line=(label,value)=>node('div','tb-line',el('span',label),raw(value));
  const evidence=new Map();
  function record(reason,day){
   if(validDate(day))evidence.set(day+'|'+reason,{reason,day});
  }
  if(entry.reviewRequired)dialog.append(el('strong','Leadership review required'));
  for(const w of entry.warnings||[]){
   const group=node('div','tb-block',el('h3','Train warning'),line('Warning expires',date(w.end)),el('p','No suspension or queue move for this warning.'));
   if(!w.incidents.length)group.append(el('p',w.reason));
   for(const i of w.incidents)record(i.reason,i.date);
   dialog.append(group);
  }
  for(const b of entry.bans){
   const group=node('div','tb-block',el('h3','Awards Train'),line(b.scope,range(b.start,b.through)),line('First eligible date',date(b.end)));
   for(const note of b.notes||(!b.incidents.length?[b.reason]:[]))group.append(el('p',note));
   for(const i of b.incidents)record(i.reason,i.date);
   dialog.append(group);
  }
  if(entry.rotation){
   const r=entry.rotation;
   const group=node('div','tb-block',el('h3','Alliance Rotation Train'),line('Position','#'+r.position),line('Start date',date(r.date)));
   if(validDate(r.incidentOn))record(r.reason,r.incidentOn);else group.append(el('p',r.reason));
   dialog.append(group);
  }
  if(evidence.size){
   const group=node('div','tb-block',el('h3','Reason'));
   for(const i of [...evidence.values()].sort((a,b)=>b.day.localeCompare(a.day)))group.append(line(i.reason,date(i.day)));
   dialog.append(group);
  }
  if(openPlayer)dialog.append(control('tb-profile',()=>{dismiss();openPlayer({name:entry.name,key:entry.key},true);},'Player profile'));
  dialog.onclose=()=>{dialog.remove();if(trigger.isConnected&&document.activeElement===document.body)trigger.focus({preventScroll:true});};
  dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();}};
  panel.append(dialog);dialog.showModal();
 }
}
