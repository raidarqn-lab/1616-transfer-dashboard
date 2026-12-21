// Review-only follow-up list. Copying and checking off are independent actions.
// Marks stay in this panel's memory. No chat, portal writes or game input.
import {node as el,literal,action,icon,finder} from './hub-reports.mjs?v=1';
import {box,button,select,exact,allianceTag} from './rampage-views.mjs?v=1';
import {lineupFor,encounterFor,reminderScope,scopeLabel,reminderCandidates,selectRows,timeST} from './rampage-model.mjs?v=1';

export function newReminders(){
 return {open:false,all:false,tag:'',query:'',order:'rank',marked:new Set()};
}
const t=value=>globalThis.NovaHubI18n?.t(value)??value;
export function reminderText(name,reading){
 const boss=encounterFor(reading)?.name;
 const text=boss?'Hi ⟦0⟧! If you haven’t already, please hit ⟦1⟧ when you can. Thanks!':
  'Hi ⟦0⟧! If you haven’t already, please hit the Rampage Bosses when you can. Thanks!';
 return t(text).replace(/⟦([01])⟧/g,(_,index)=>index==='0'?name:t(boss));
}
function stamp(at){
 return new Date((at-7200)*1000).toISOString().slice(0,10)+' · '+timeST(at);
}
export function reminderPanel(data,reading,boards,state,openPlayer,dedicated=false){
 const panel=el(dedicated?'section':'details',null,'rp-follow');
 const head=el(dedicated?'div':'summary',null,'rp-follow-head'),body=box('rp-follow-body');
 const count=literal('b','','rp-count'),home=literal('span','','rp-follow-home');
 count.setAttribute('role','status');
 const cohort=el('span','THP Top 50','rp-follow-cohort');
 cohort.title='Total Hero Power';
 if(dedicated)head.append(icon('bell'),cohort,count,home);
 else head.append(icon('bell'),el('strong','Hit reminders'),count,cohort,home,icon('down'));
 panel.append(head,body);
 function build(){
  const canChoose=boards.length>1&&reminderScope(reading)!=='all';
  const scope=reminderScope(reading,canChoose&&state.all);
  const all=scope==='all';
  cohort.textContent=all?'All recorded rankings · THP Top 50':'THP Top 50';
  const rows=reminderCandidates(data,reading,all);
  body.replaceChildren();
  count.hidden=home.hidden=rows===null;
  if(!rows){
   body.append(el('p','No complete server THP ranking is available for this view.'));
   return;
  }
  const key=r=>[data.day,scope,r.uid].join('/');
  const pending=r=>!state.marked.has(key(r));
  const totals=()=>{
   const left=rows.filter(pending);
   count.textContent=String(left.length);
   home.textContent='NvSP · '+left.filter(r=>r.tag==='NvSP').length;
  };
  totals();
  if(!dedicated&&!panel.open)return;
  const current=scopeLabel(reading,data);
  const context=box('rp-follow-context');
  const label=all?'All recorded rankings':current;
  if(canChoose){
   context.append(select('Ranking',[['single',current],['all','All recorded rankings']],all?'all':'single',value=>{
    state.all=value==='all';state.tag=state.query='';build();body.querySelector('select').focus();
   }));
  }else context.append(el('strong',label));
  const stampAt=all?Math.max(...boards.map(s=>s.observed)):reading.observed;
  context.append(literal('time',stamp(stampAt)),box('rp-follow-source',el('b','THP'),literal('time',stamp(data.thp.observed))));
  body.append(context);
  if(!rows.length){
   body.append(el('strong','Everyone in the THP top 50 has appeared.'));
   return;
  }
  body.append(el('p','These players haven’t appeared in the selected rankings. They may have hit below the cutoff.','rp-follow-caution'));
  const tags=[...new Set(rows.map(r=>r.tag).filter(Boolean))].sort((a,b)=>a==='NvSP'?-1:b==='NvSP'?1:a.localeCompare(b));
  if(!tags.includes(state.tag))state.tag='';
  const list=el('ol',null,'rp-follow-list'),status=el('span',null,'rp-copy-status');
  status.setAttribute('role','status');
  const search=finder('Name, tag or ID',value=>{state.query=value;draw();});
  search.querySelector('input').value=state.query;
  const alliance=select('Alliance',[['','All alliances'],...tags.map(tag=>[tag,tag,true])],state.tag,tag=>{state.tag=tag;draw();});
  const ordering=select('Sort by',[['rank','THP'],['name','Name']],state.order,order=>{state.order=order;draw();});
  let visible=[];
  const progress=literal('b','','rp-follow-progress');
  const copyList=button('Copy names',()=>copy(copyList,visible.filter(pending).map(r=>(r.tag?'['+r.tag+'] ':'')+r.name).join('\n')));
  const excel=button('Excel',async()=>{
   const selected=visible.filter(pending);
   if(!selected.length)return;
   excel.disabled=true;
   try{
    const {downloadRampage}=await import('./rampage-export.mjs?v=1');
    await downloadRampage('xlsx',{board:'reminders',lineup:lineupFor(data).key,server:data.server,day:data.day,
     scope:label,observed:stampAt,thpObserved:data.thp.observed,filtered:selected.length!==rows.length,
     rows:selected.map(({rank,name,tag,score})=>({rank,name,tag,score,draft:reminderText(name,all?null:reading)}))});
   }catch{status.textContent=t('Export failed.');}
   finally{update();}
  });
  excel.classList.add('rp-follow-excel');
  const tools=box('rp-follow-tools',search,alliance,ordering,copyList,excel);
  const note=box('rp-follow-note',progress,el('span','Tick after reminding. Checks stay in this view only.'),status);
  body.append(tools,note,list);
  function update(){
   totals();
   const left=visible.filter(pending).length;
   progress.textContent=left+' / '+visible.length;
   copyList.disabled=excel.disabled=!left;
  }
  async function copy(control,text){
   if(!text)return;
   try{
    await navigator.clipboard.writeText(text);
    status.replaceChildren();
    const caption=control.querySelector('span');
    const old=caption.textContent;
    control.disabled=true;caption.textContent=t('Copied');
    setTimeout(()=>{caption.textContent=old;control.disabled=false;update();},1600);
   }catch{
    // Some offline viewers disable the clipboard. Leave selectable plain text.
    const field=el('textarea');field.readOnly=true;field.translate=false;field.value=text;
    field.setAttribute('aria-label',control.getAttribute('aria-label'));status.replaceChildren(field);field.focus();field.select();
   }
  }
  function draw(){
   visible=selectRows(rows,state);
   list.replaceChildren();status.replaceChildren();
   if(!visible.length)list.append(el('li','No matches'));
   for(const r of visible){
    const item=el('li'),name=r.key&&openPlayer?action(r.name,()=>openPlayer({key:r.key,name:r.name}),'rp-link'):literal('bdi',r.name);
    name.translate=false;name.dir='auto';
    const who=box('rp-follow-who',name);
    if(r.tag)who.append(allianceTag(r.tag));
    if(r.tag==='NvSP')item.className='rp-home';
    const power=literal('span',exact(r.score),'rp-follow-power');power.dir='ltr';power.title='Total Hero Power';
    const rank=literal('b','#'+r.rank,'rp-follow-rank');rank.dir='ltr';
    const mark=el('input');mark.type='checkbox';mark.checked=!pending(r);
    mark.translate=false;mark.setAttribute('aria-label',t('Reminded')+' · '+r.name);mark.title=t('Reminded');
    const copyOne=button('Copy reminder',()=>copy(copyOne,reminderText(r.name,all?null:reading)));
    mark.onchange=()=>{
     if(mark.checked)state.marked.add(key(r));else state.marked.delete(key(r));
     update();
    };
    copyOne.setAttribute('aria-label',t('Copy reminder')+' · '+r.name);
    item.append(rank,who,power,copyOne,mark);list.append(item);
   }
   update();
  }
  draw();
 }
 if(!dedicated){
  panel.open=state.open;
  panel.ontoggle=()=>{state.open=panel.open;build();};
 }
 build();
 return panel;
}
