import {incidentName} from './player-penalties.mjs?v=6';

const siegeKeys=['siegePass','siegeMiss'];
const siegeCopy='Wave 20 earns credit. The bonus uses the pass rate across the last eight recorded events for Recent and all events for Lifetime. A lower wave triggers a deduction with the same repeat, decay and cap rules as manual penalties. Missing and excused results are skipped. Set either value to zero to disable it.';
const groups=[
 ['Overall AVR',['recent']],
 ['Performance weights',['vs','strategy','donations','storm']],
 ['Storm comparisons',['squad','stormEvents']],
 ['Zombie Siege',siegeKeys],
 ['Bonuses',['loyalty','loyaltyWeeks','volunteer','meteorite']],
 ['Deductions',['cap','repeat','signup','absent','withdrawn']],
 ['Manual penalties',['shield','position','abandon','orders','dm','announcement','marker','loss','nap','event','gap','relocation']]
];
const labels={siegePass:'Maximum pass bonus',siegeMiss:'Deduction below wave 20',recent:'Recent share',vs:'VS daily minimum',strategy:'Win / Save strategy',donations:'Weekly donations',
 storm:'Canyon/Desert Storm',squad:'Squad 1 share',stormEvents:'Recent events per mode',loyalty:'Maximum loyalty bonus',
 loyaltyWeeks:'Weeks to full loyalty',volunteer:'Leadership service',meteorite:'Maximum Meteorite bonus',cap:'Maximum total deduction',
 repeat:'Extra cost per repeat',signup:'Missed Storm signup',absent:'Storm no-show',withdrawn:'Storm withdrawal'};
const label=k=>labels[k]||incidentName(k);
const percent=['recent','squad','repeat'];
const weights=groups[1][1];
export const keys=groups.flatMap(([,items])=>items).filter(k=>!siegeKeys.includes(k));
export function limits(k){
 if(weights.includes(k))return [1,100];
 if(percent.includes(k))return [0,100];
 if(k==='loyaltyWeeks')return [1,104];
 if(k==='stormEvents')return [1,52];
 return [0,k==='cap'?50:20];
}
const rules={
 progressiveWin:['Progressive Win scoring','Win strategy credit rises from zero at 7.2M to full at 21.6M per day. Higher scores earn no extra credit.',
  'Win days earn full strategy credit from 7.2M.'],
 neutralStorm:['Neutral Storm baseline','Without a scored Storm event, the player starts at 13 of 22 before weighting. This adds no event or week to their record.',
  'Without a scored Storm event, the other categories share its weight.']
};
export const differences=(a,b)=>[...keys,...siegeKeys,...Object.keys(rules)].filter(k=>a[k]!==b[k]);
export function shares(cfg){
 const total=weights.reduce((sum,k)=>sum+cfg[k],0);
 return weights.map(k=>({key:k,points:97*cfg[k]/total}));
}
export function stateOf(row,version){
 if(row.version)return row.version===version?'Live':'Previous';
 return row.decided?'Declined':row.base===version?'Pending approval':'Superseded';
}
const fmt=(v,places=1)=>Number(v).toLocaleString(document.documentElement.lang||'en',{maximumFractionDigits:places});
const signed=n=>(n>0?'+':'')+fmt(n);
const value=(k,v)=>String(v??0)+(percent.includes(k)?'%':'');
function el(tag,text,cls){
 const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;
}
function button(text,fn,cls){
 const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;
}
function person(name){
 const b=el('bdi',name);b.setAttribute('translate','no');return b;
}
function stamp(when){
 const t=el('time',new Date(when).toLocaleString(document.documentElement.lang||'en',{dateStyle:'medium',timeStyle:'short'}));t.dateTime=when;return t;
}
function card(title){
 const n=el('section',null,'ap-card');if(title)n.append(el('h3',title));return n;
}
function pair(name,text){
 const n=el('div',null,'ap-pair');n.append(el('span',name),el('bdi',text));return n;
}
function changes(a,b){
 const n=el('div',null,'ap-changes');
 for(const k of differences(a,b)){
  if(rules[k]){
   const [title,on,off]=rules[k];
   n.append(el('strong',title),el('p',b[k]?on:off));
  }else n.append(pair(label(k),value(k,a[k])+' → '+value(k,b[k])));
 }
 if(siegeKeys.some(k=>a[k]!==b[k]))n.append(el('p',siegeCopy));
 return n;
}
function allocation(cfg){
 const box=el('div',null,'ap-allocation');
 for(const {key,points} of shares(cfg)){
  const item=pair(label(key),fmt(points,2)),bar=el('progress');
  bar.max=97;bar.value=points;bar.setAttribute('aria-label',label(key));item.append(bar);box.append(item);
 }
 return box;
}
const explanations=cfg=>[
 ['Performance weights','Available categories share 97 points in proportion to their weights. Recorded zeros count. Excused dates are excluded.',
  'VS and donations count from December 7, 2026. Recent results use up to eight recorded weeks with weights of 25, 20, 16, 13, 10, 7, 5 and 4. VS also accounts for the number of recorded days.',
  'VS rewards the share of recorded Monday–Saturday scores at or above 7.2M. Weekly totals cannot establish daily scores.',
  rules.progressiveWin[cfg.progressiveWin?1:2],
  'Only planned days count for strategy. Save days earn full credit from 7.2M to 7.5M, then decline to zero at 12M.',
  'Weekly donations earn 90% of their weight at 38,500 and full credit at 57,750. Both increases are linear. Weeks overlapping an absence are skipped.'],
 ['Storm comparisons',rules.neutralStorm[cfg.neutralStorm?1:2],'Storm results use a 22-point scale before weighting. Participation earns 4 points, performance against the eight nearest teammates by power earns up to 14 and comparison with the whole team earns up to 4.',
  'Ties count half. Squad 1 and total hero power determine comparable players. Older events or missing Squad 1 data use hero power. Both averages include two neutral results of 13.',
  'Only eligible players tracked from planning through completion can miss a signup. Signing up for either team counts. Benching and excused absences carry no deduction.'],
 ['Bonuses','Loyalty starts on December 12, 2026 for existing members and on the first roster day for later arrivals. Time away from NvSP pauses credit. Active R3+, R4 and R5 players receive the leadership bonus.',
  'Meteorite counts the best NvSP finish per event in the top 100. First earns the maximum and 100th earns one sixth. Recent finishes use weights of 5, 3 and 2. Missing events have no effect.'],
 ['Deductions','Each repeat of the same reason raises its starting cost, up to 2.5 times the original. The total deduction is capped. Reversed penalties do not count.',
  'CS and DS deductions fall to 50% after 7 days, 25% after 14, 10% after 30, 5% after 90 and 2% after 180. The last 2% stays.',
  'Manual deductions fall to 60%, 30%, 15% and 5% after 30, 90, 180 and 365 days. The last 5% stays.']
];
function guide(cfg){
 const grid=el('div',null,'ap-grid'),left=el('div',null,'ap-stack'),right=el('div',null,'ap-stack');
 const overview=card('Alliance Value Rating');
 overview.append(el('p','AVR combines recent and lifetime performance on a 0–100 scale. Equal scores share a rank. An asterisk means fewer than three recorded weeks.'),
  pair('Recent',cfg.recent+'%'),pair('Lifetime',(100-cfg.recent)+'%'),
  el('p','Weekly arrows show the difference in overall points since Monday at 00:00 server time. Completed weekly snapshots keep their original scores.'));
 left.append(overview);
 const performance=card('Points at full participation');
 performance.append(allocation(cfg),el('small','These maximums assume every category has data. Only available categories share the 97 points.'));
 left.append(performance);
 for(const [title,...copy] of explanations(cfg)){
  const box=card(title);for(const line of copy)box.append(el('p',line));left.append(box);
 }
 for(const [title,list] of groups.slice(2)){
  const box=card(title);
  if(list===siegeKeys)box.append(el('small',siegeCopy));
  for(const k of list)box.append(pair(label(k),value(k,cfg[k])));
  if(title==='Storm comparisons')box.append(pair('Total hero power',(100-cfg.squad)+'%'));
  right.append(box);
 }
 grid.append(left,right);return grid;
}
function impact(rows){
 const n=el('div',null,'ap-impact'),counts=el('div',null,'ap-counts');
 counts.append(pair('Improving',rows.filter(r=>r.after>r.before).length),pair('Declining',rows.filter(r=>r.after<r.before).length),
  pair('Rank changes',rows.filter(r=>r.rank!==r.nextRank).length));
 n.append(counts);
 const table=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody'),wrap=el('div',null,'ap-table');
 for(const title of ['Player','Rank','Overall','Recent','Lifetime'])tr.append(el('th',title));
 head.append(tr);
 for(const row of rows){
  const line=el('tr'),who=el('th');who.scope='row';who.append(person(row.name));line.append(who);
  for(const [a,b] of [['rank','nextRank'],['before','after'],['recent','nextRecent'],['lifetime','nextLifetime']]){
   const td=el('td'),diff=Number((row[b]-row[a]).toFixed(1)),rank=a==='rank';
   const score=el('bdi',(rank?'#':'')+fmt(row[b]));td.append(score);
   const change=rank?-diff:diff;
   if(change){
    const label=el('bdi',signed(change));label.dataset.direction=change>0?'up':'down';td.append(label);
   }
   line.append(td);
  }
  body.append(line);
 }
 table.append(head,body);wrap.append(table);
 n.append(el('small','Projected scores and ranks. Changes are relative to the live settings. Positive rank changes mean moving up.'),wrap);
 return n;
}

export function setupAvrPolicy({call,back}){
 const root=document.querySelector('[data-section="avr"]');
 let current,writing;
 function close(){current?.cancel();current=null;root.replaceChildren();}
 function open(){
  close();
  const panel=el('div',null,'ap-page'),header=el('div',null,'ap-header'),title=el('div'),badge=el('small');
  const tabs=el('div',null,'ap-tabs'),notice=el('div',null,'ap-notice'),body=el('div');
  notice.setAttribute('role','status');
  title.append(badge,el('h2','How AVR works'));header.append(title,button('AVR Rankings',back));
  panel.append(header,tabs,notice,body);root.append(panel);
  let data,mode='guide',timer,epoch=0,draft;
  const active=()=>current?.panel===panel&&!root.hidden;
  function cancel(){clearTimeout(timer);epoch++;}
  current={panel,cancel};
  function failure(text){
   cancel();window.scrollTo(0,0);body.replaceChildren();tabs.replaceChildren();
   notice.replaceChildren(el('p',text),button('Reload',load));
  }
  function accept(result){
   if(result?.allowed===false){close();root.append(el('p','Access denied'));return false;}
   if(result?.conflict){failure('The active version or proposal changed. Reload before continuing.');return false;}
   if(!result?.allowed||!result.settings||!Array.isArray(result.history))throw Error();
   data=result;return true;
  }
  async function load(){
   const version=++epoch;notice.textContent='Loading…';
   try{
    if(writing)await writing.catch(()=>{});
    const result=await call({action:'player-search',operation:'avr-policy'});
    if(active()&&version===epoch&&accept(result)){draft=null;show('guide');}
   }catch{if(active()&&version===epoch)failure('Could not load AVR settings.');}
  }
  async function save(operation,args){
   if(!active()||writing)return;
   cancel();panel.inert=true;notice.textContent='Saving…';
   try{
    writing=call({action:'save-review',operation,scoringRules:data.scoringRules??2,base:data.version,...args});
    const result=await writing;
    if(operation==='avr-approve'&&result?.allowed){
     document.querySelector('.member-directory-card')?.dispatchEvent(new CustomEvent('nova-penalty-saved'));
    }
    if(!active()||!accept(result))return;
    draft=null;show(operation==='avr-approve'?'guide':'review');
    notice.textContent=operation==='avr-approve'?'Approved. Live rankings now use this version.':
     operation==='avr-reject'?'Proposal declined.':'Submitted for approval. Live rankings have not changed.';
   }catch{if(active())failure('Could not verify the change. Reload to check its status.');}
   finally{writing=null;panel.inert=false;}
  }
  function show(next){
   cancel();mode=next;window.scrollTo(0,0);notice.replaceChildren();tabs.replaceChildren();body.replaceChildren();
   badge.replaceChildren(el('span','Live version'),' '+data.version);
   const count=data.history.filter(row=>stateOf(row,data.version)==='Pending approval').length;
   for(const [k,title] of Object.entries({guide:'Scoring guide',edit:'Try changes',review:'Proposals',history:'Version history'})){
    const tab=button(null,()=>show(k));
    tab.append(el('span',title));
    if(k==='review')tab.append(el('b',count));
    tab.setAttribute('aria-pressed',String(k===mode));tabs.append(tab);
   }
   if(mode==='guide')body.append(guide(data.settings));
   else if(mode==='edit')editor();
   else history();
  }
  function history(){
   const versions=new Map(data.history.filter(r=>r.version).map(r=>[r.version,r]));
   const entries=data.history.filter(r=>mode==='history'?r.version:!r.version);
   if(mode==='history')entries.sort((a,b)=>b.version-a.version);
   else entries.sort((a,b)=>Number(stateOf(b,data.version)==='Pending approval')-Number(stateOf(a,data.version)==='Pending approval'));
   body.className='ap-stack';
   if(!entries.length)body.append(el('p','No proposals yet.'));
   for(const row of entries){
    const state=stateOf(row,data.version),item=card(),line=el('div',null,'ap-header');
    if(row.version)line.append(pair('Version',row.version));
    line.append(el('strong',state));item.append(line);
    const by=el('small');
    if(row.base)by.append(el('span','Submitted by'),' ',person(row.proposer),' · ',stamp(row.created));
    else by.append(el('span','Original settings'),' · ',stamp(row.created));
    if(row.restore)by.append(' · ',el('span','Restore version'),' '+row.restore);
    item.append(by);
    if(row.decided&&row.base){
     const action=el('small');action.append(el('span',row.version?'Approved by':'Declined by'),' ',person(row.reviewer),' · ',stamp(row.decided));item.append(action);
    }
    if(row.base)item.append(changes(versions.get(row.base).settings,row.settings));
    if(state==='Pending approval')item.append(button('Review impact',()=>review(row,false)));
    if(data.owner&&state==='Previous'&&differences(row.settings,data.settings).length)
     item.append(button('Preview restore',()=>review(row,true)));
    body.append(item);
   }
  }
  function review(row,restore){
   cancel();window.scrollTo(0,0);body.replaceChildren();
   const grid=el('div',null,'ap-grid'),box=card(restore?'Restore version':'Review proposal'),preview=card('Ranking preview');
   const by=el('small');
   if(restore)by.textContent='#'+row.version;
   else by.append(el('span','Submitted by'),' ',person(row.proposer),' · ',stamp(row.created));
   box.append(by,changes(data.settings,row.settings),button('Back',()=>show(mode)));
   grid.append(box,preview);body.append(grid);
   const extra=restore?{restore:row.version}:{settings:row.settings};
   simulate(extra,preview,()=>{
    if(!data.owner)return;
    if(restore){
     box.append(el('small','Restoring creates a proposal. Approval saves a new version without deleting history.'),
      button('Propose restore',()=>save('avr-propose',extra),'primary'));
     return;
    }
    const payload={id:row.id,settings:row.settings};
    const confirm=el('label',null,'ap-confirm'),check=el('input');check.type='checkbox';
    confirm.append(check,el('span','I reviewed the impact and approve applying these settings to all current rankings.'));
    const apply=button('Approve and publish',()=>{if(check.checked)void save('avr-approve',payload);},'primary');
    apply.disabled=true;check.onchange=()=>apply.disabled=!check.checked;
    box.append(confirm,apply,button('Decline proposal',()=>save('avr-reject',payload)));
   });
  }
  async function simulate(args,preview,ready){
   const version=++epoch;
   preview.replaceChildren(el('h3','Ranking preview'),el('small','Loading…'));
   try{
    const response=await call({action:'player-search',operation:'avr-preview',scoringRules:data.scoringRules??2,base:data.version,...args});
    if(!active()||version!==epoch)return;
    if(response?.allowed===false){close();root.append(el('p','Access denied'));return;}
    if(response?.conflict){failure('The active version or proposal changed. Reload before continuing.');return;}
    if(!response?.allowed||!Array.isArray(response.preview)||response.base!==data.version)throw Error();
    preview.replaceChildren(el('h3','Ranking preview'),impact(response.preview));ready();
   }catch{
    if(active()&&version===epoch)preview.replaceChildren(el('p','Could not load the preview.'),button('Try Again',()=>simulate(args,preview,ready)));
   }
  }
  function editor(){
   draft??={...data.settings};
   const grid=el('div',null,'ap-grid'),left=el('div',null,'ap-stack'),right=el('div',null,'ap-stack ap-preview');
   const inputs=new Map(),preview=card('Ranking preview'),summary=card('Proposed changes'),submit=button('Submit for approval',()=>{
    if(!submit.disabled)void save('avr-propose',{settings:{...draft}});
   },'primary');
   left.append(el('small','Edit a value to preview its effect. Only the portal owner can approve a proposal. Leaving this page clears unsent edits.'));
   const switches=new Map();
   if(data.scoringRules>=2){
    const box=card('Scoring rules');
    for(const [key,[title,on]] of Object.entries(rules)){
     const field=el('label',null,'ap-confirm'),input=el('input'),copy=el('span',null,'ap-stack');
     input.type='checkbox';input.checked=draft[key]===1;input.onchange=update;
     copy.append(el('strong',title),el('small',on));field.append(input,copy);box.append(field);switches.set(key,input);
    }
    left.append(box);
   }
   for(const [title,list] of groups){
    if(list===siegeKeys&&data.scoringRules!==3)continue;
    const box=card(title);
    if(list===siegeKeys)box.append(el('small',siegeCopy));
    if(list===weights)box.append(el('small','Weights are relative. The available categories share 97 points automatically.'));
    for(const k of list){
     const field=el('label',null,'ap-field'),input=el('input'),[min,max]=limits(k);
     input.type='number';input.required=true;input.min=min;input.max=max;input.step=1;input.value=draft[k]??0;
     const caption=el('span');caption.append(el('span',label(k)),el('small',min+'–'+max+(percent.includes(k)?'%':'')));
     field.append(caption,input);box.append(field);inputs.set(k,input);input.oninput=update;
    }
    left.append(box);
   }
   const reset=button('Reset draft',()=>{draft=null;show('edit');});
   const actions=el('div',null,'ap-tabs');actions.append(reset,submit);
   right.append(summary,actions,preview);grid.append(left,right);body.append(grid);
   function update(){
    cancel();submit.disabled=true;preview.replaceChildren();summary.replaceChildren(el('h3','Proposed changes'));
    if([...inputs.values()].some(input=>!input.validity.valid)){
     summary.append(el('p','Use whole numbers within the displayed limits.'));return;
    }
    draft=Object.fromEntries([...inputs].map(([k,input])=>[k,input.valueAsNumber]));
    for(const key of siegeKeys)if(!draft[key])delete draft[key];
    for(const [key,input] of switches)if(input.checked)draft[key]=1;
    if(!differences(data.settings,draft).length){
     summary.append(el('small','No changes'));return;
    }
    summary.append(changes(data.settings,draft),pair('Lifetime',(100-draft.recent)+'%'),allocation(draft));
    const args={settings:{...draft}};
    timer=setTimeout(()=>simulate(args,preview,()=>submit.disabled=false),350);
   }
   update();
  }
  void load();
 }
 window.addEventListener('nova-avr-open',open);
 window.addEventListener('nova-avr-close',close);
}
