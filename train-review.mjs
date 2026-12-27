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
 const heading=e('h2','Train history');
 const switcher=e('div',null,'th-type-tabs tr-switch');
 const result=e('div'),archive=e('div'),report=e('div',null,'train-cargo');
 const toolbar=e('div',null,'tr-toolbar');
 const layouts=e('div',null,'th-type-tabs tr-layouts'),caption=e('span','Visual options','tr-caption');
 caption.id=practice?'practice-visual-options':'train-visual-options';
 layouts.setAttribute('role','group');
 layouts.setAttribute('aria-labelledby',caption.id);
 layouts.append(caption);
 toolbar.append(switcher,layouts);
 const params=new URLSearchParams(location.search);
 let visual=visualModeFor(practice?initial:params.get('trainView')),pending,controller,archiveReady=false;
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

  const isGrid=!visualModes.has(mode);

  result.hidden=false;
  for(const b of switcher.children)b.setAttribute('aria-pressed',String(b.dataset.mode===(isGrid?mode:'visual')));

  layouts.hidden=isGrid;
  for(const b of layouts.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.view===visual));
  archive.hidden=mode!=='records';
  report.hidden=!archive.hidden;
  if(!archive.hidden){
   if(!archiveReady){
    records(archive,manifest,({id})=>{go(visual,id);switcher.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});switcher.scrollIntoView({block:'center'});});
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
    history:{mode,profile,today,practice,sort:sortDepartures,open:trip=>{go(visual,trip.id);switcher.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});switcher.scrollIntoView({block:'center'});}}});
   controller(mode,id);
  }).catch(()=>{
   if(!root.isConnected||report.hidden||!wait.isConnected||controller)return;
   pending=null;
   report.replaceChildren(e('p','Could not load the report.'),button('Retry loading',()=>go(mode,id),'th-reset'));
  });
 }
 for(const [key,title] of [['records','Assignments & rides'],['grid','Departures'],['totals','Reward totals'],['visual','Carriages']]){
  const b=button(title,()=>go(key==='visual'?visual:key));b.dataset.mode=key;switcher.append(b);
 }
 for(const [key,title] of visualModes){
  const b=button(title,()=>go(key));
  b.dataset.view=key;
  layouts.append(b);
 }
 result.append(toolbar,report,archive);
 result.hidden=true;
 root.append(heading,result);
 if(initial==='visual'||visualModes.has(initial))return go(visual);
 return go(initial==='tabular'?'grid':'records');
}
