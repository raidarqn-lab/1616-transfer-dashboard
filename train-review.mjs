import {cargoReport,visualModes} from './train-cargo.mjs?v=options-1';

// Share one in-flight read and a short-lived result within this workspace.
// A schedule reload replaces the reader. No report is persisted across sessions.
export function manifestReader(call,now=Date.now){
 let pending,expires=0;
 return ()=>{
  if(pending&&now()<expires)return pending;
  expires=Infinity;
  pending=Promise.resolve().then(()=>call({action:'train-history',report:'passenger-manifest'}))
   .then(report=>{
    if(!Array.isArray(report?.trips))throw Error('Missing manifest');
    expires=now()+30000;
    return report;
   }).catch(error=>{pending=null;throw error;});
  return pending;
 };
}

export function visualModeFor(requested){
 return visualModes.has(requested)?requested:'pocket';
}

export function tripRow(t){
 const c=t.cargo, lost=c?.cars.flat().filter(s=>s[2]) || [];
 return [t.date+' · '+t.time,t.ownerName||t.conductor||'—',t.vip||'—',
  c?(c.paid?'Paid':'Free'):'—',t.riders.length,c?.robberies??null,c?lost.length:null,
  c?.raids?.map(r=>[r.abbr?'['+r.abbr+']':'',r.name,r.server?'#'+r.server:''].filter(Boolean).join(' ')).join(', ')||
   (c?.robberies?'Unknown robber':'—')];
}
export function sortDepartures(trips,column,direction){
 return trips.map(trip=>({trip,cells:tripRow(trip)})).sort((a,b)=>{
  const x=a.cells[column],y=b.cells[column];
  if(x==null||y==null)return Number(x==null)-Number(y==null);
  return direction*(typeof x==='number'?x-y:String(x).localeCompare(y,undefined,{numeric:true}));
 });
}

export function renderReview(root,{e,button,openPlayer,loadManifest,records,initial,profile,today,practice=false}){
 const heading=e('h2','How do you want to review the data?');
 const choices=e('div',null,'tr-choices'),switcher=e('div',null,'th-type-tabs tr-switch');
 const result=e('div'),archive=e('div'),report=e('div',null,'train-cargo');
 const toolbar=e('div',null,'tr-toolbar'),alternatives=e('div',null,'th-type-tabs tr-alternatives');
 const layouts=e('div',null,'th-type-tabs tr-layouts'),caption=e('span','Visual options','tr-caption');
 caption.id=practice?'practice-visual-options':'train-visual-options';
 layouts.setAttribute('role','group');
 layouts.setAttribute('aria-labelledby',caption.id);
 layouts.append(caption);
 toolbar.append(switcher,layouts,alternatives);
 const options=[['grid','Tabular','Compare departures, passengers and losses.'],['visual','Visual','See the cargo and riders in each carriage.']];
 const params=new URLSearchParams(location.search);
 let visual=visualModeFor(practice?initial:params.get('trainView')),table='grid',pending,controller,archiveReady=false;
 const manifest=()=>pending??=Promise.resolve().then(loadManifest).catch(error=>{pending=null;throw error});
 const field=(title,node)=>{const label=e('label');label.append(e('span',title),node);return label;};
 function choice(title,values){
  const control=e('select',null,'th-filter');
  control.setAttribute('aria-label',title);
  for(const [value,label] of values)control.append(new Option(label,value));
  return control;
 }
 function go(mode,id){
  if(visualModes.has(mode))visual=mode;
  else table=mode;
  const isGrid=!visualModes.has(mode);
  choices.hidden=heading.hidden=true;
  result.hidden=false;
  for(const b of switcher.children)b.setAttribute('aria-pressed',String(b.dataset.mode===(isGrid?'grid':'visual')));
  alternatives.hidden=!isGrid;
  layouts.hidden=isGrid;
  for(const b of layouts.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.view===visual));
  for(const b of alternatives.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  archive.hidden=mode!=='records';
  report.hidden=!archive.hidden;
  if(!archive.hidden){
   if(!archiveReady){
    records(archive,manifest,({id})=>{go(visual,id);switcher.scrollIntoView({block:'center'});});
    archiveReady=true;
   }
   return;
  }
  if(controller){
   controller(mode,id);
   return;
  }
  const wait=e('p','Loading train history…');
  wait.setAttribute('role','status');
  report.replaceChildren(wait);
  return manifest().then(({trips})=>{
   if(!Array.isArray(trips))throw Error('Missing manifest');
   if(!root.isConnected||!wait.isConnected)return;
   report.replaceChildren();
   controller=cargoReport(report,{trips,e,button,choice,field,openPlayer,assignments:[],
    history:{mode,profile,today,practice,sort:sortDepartures,open:trip=>{go(visual,trip.id);switcher.scrollIntoView({block:'center'});}}});
   controller(mode,id);
  }).catch(()=>{
   if(!root.isConnected||report.hidden||controller)return;
   pending=null;
   report.replaceChildren(e('p','Could not load the report.'),button('Retry loading',()=>go(mode,id),'th-reset'));
  });
 }
 for(const [key,title,description] of options){
  const action=()=>{go(key==='visual'?visual:table);switcher.querySelector('[aria-pressed=true]').focus({preventScroll:true});};
  const card=button(null,action,'tr-card'), icon=e('span',null,'tr-symbol tr-'+key);
  icon.setAttribute('aria-hidden','true');
  if(key==='visual'){
   for(const name of ['engine','car','car']){
    const img=e('img');img.alt='';img.src=new URL('./train-art/platform-'+name+'.svg',import.meta.url).href;icon.append(img);
   }
  }else for(let i=0;i<12;i++)icon.append(e('i'));
  card.append(icon,e('strong',title),e('span',description));
  choices.append(card);
  const b=button(title,action);
  b.dataset.mode=key;
  switcher.append(b);
 }
 for(const [key,title]of [['grid','Departures'],['totals','Reward totals'],['records','Assignments & rides']]){
  const b=button(title,()=>go(key));b.dataset.mode=key;alternatives.append(b);
 }
 for(const [key,title] of visualModes){
  const b=button(title,()=>go(key));
  b.dataset.view=key;
  layouts.append(b);
 }
 result.append(toolbar,report,archive);
 result.hidden=true;
 root.append(heading,choices,result);
 if(initial==='visual'||visualModes.has(initial))return go(visual);
 if(initial==='tabular')return go('grid');
}
