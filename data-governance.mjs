// Admin > Data Governance. Master administrators only; the database checks every request.
// Descriptions come from the private catalog. This public file holds the viewer only.
import {hubNavigation} from './hub-navigation.mjs?v=1';

export const areas={nova_evidence_private:'Alliance data',transfer_private:'Players & transfers',nova_scout_private:'Scout observations',nova_photos_private:'Profile pictures'};
const states={auto:['Automatic','good'],check:['Needs a check','warn'],hand:['Maintained by hand','warn'],archive:['Archive or backup','calm'],internal:['Technical','calm'],fresh:['Not described yet','bad']};
const reviewNames={confirmed:['Confirmed','good'],wrong:['Not correct','bad'],question:['Unclear','warn'],wanted:['Wanted','good'],declined:['Not wanted','calm'],changed:['Text changed, check again','warn']};
const verdicts={ok:['Already there','good'],dup:['Loaded twice','warn'],check:['Needs a check','warn'],gap:['Still missing','bad']};
const ideaKinds={gap:['Missing data','bad'],double:['Loaded twice','warn'],display:['Display','calm'],clarity:['Clarity','calm'],cleanup:['Clean up','warn'],menu:['Menu','calm']};
const risks={none:'No change to stored data',low:'Small change, existing data stays as it is',care:'Could affect other pages, check first'};
const tabNames={'events.mg':"Marshall's Guard (MG)",'events.siege':'Zombie Siege','events.boss':'Code Boss','admin.leadership':'Leadership & Access','admin.members':'Logins & passwords','admin.ownership':'Ownership Reconciliation','admin.tags':'Tag Manager','admin.portal-reminders':'Portal Reminders'};
const views={overview:'Overview',tables:'Tables',flow:'Data flow',check:'Check suggestions',ideas:'Improvements',tools:'For new tools'};
const secret=/password_(hash|salt)|token|key_hash|encrypted|nonce|code_hash|public_key|^hash$|verifier|challenge/i;
const personal=/mail$|email|discord|notes?$|reason|comment|^body$|contact|username|created_by|updated_by|actor|recorder|uploaded_by|handled_by|reviewed_by|author|visitor/i;

export const escapeText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const protection=(name,type)=>type==='boolean'?'':secret.test(name)?'secret':personal.test(name)?'personal':'';
export function buildCatalog(data){
 if(!data||!Array.isArray(data.tables))throw Error('Catalog unavailable');
 const c=data.catalog||{};
 const catalog={tables:{},columns:{},sources:{},places:{},edges:[],stages:[],terms:[],products:[],ideas:[],fields:{},...c};
 const tables=data.tables.map(t=>({...t,columns:t.columns||[],info:Object.hasOwn(catalog.tables,t.name)?catalog.tables[t.name]:null}));
 const live=new Map(tables.map(t=>[t.name,t]));
 return {...data,catalog,tables,live,missing:Object.keys(catalog.tables).filter(name=>!live.has(name)),
  reviews:new Map((data.reviews||[]).map(r=>[r.subject,r]))};
}
export const columnText=(catalog,table,column)=>{
 for(const key of [table+'.'+column,column])if(Object.hasOwn(catalog.columns,key))return catalog.columns[key];
 return null;
};
export function reviewState(review,text){
 if(!review)return '';
 return review.state==='confirmed'&&review.described!==(text||'').slice(0,600)?'changed':review.state;
}
// The graph joins curated edges with the pages recorded for each table.
export function buildGraph(catalog){
 const shownIn=catalog.stages.flatMap(s=>s[1]).filter(id=>!id.startsWith('s:'));
 const edges=catalog.edges.map(([from,to,en,de])=>({from,to,text:[en,de]}));
 for(const id of shownIn)for(const [page,en,de] of catalog.tables[id]?.w||[])if(!edges.some(e=>e.from===id&&e.to==='p:'+page||e.from===id&&e.to===page))edges.push({from:id,to:'p:'+page,text:[en,de]});
 for(const e of edges)if(Object.hasOwn(catalog.places,e.to))e.to='p:'+e.to;
 const pages=[...new Set(edges.map(e=>e.to).filter(id=>id.startsWith('p:')))];
 return {edges,stages:[...catalog.stages,[['Display','Anzeige'],pages]]};
}
export function trace(edges,start,direction='both'){
 const nodes=new Set([start]),used=new Set();
 const walk=(from,to)=>{
  const queue=[start],seen=new Set(queue);
  while(queue.length){const at=queue.pop();edges.forEach((edge,i)=>{
   if(edge[from]!==at)return;used.add(i);nodes.add(edge[to]);
   if(!seen.has(edge[to])){seen.add(edge[to]);queue.push(edge[to]);}
  });}
 };
 if(direction!=='down')walk('to','from');
 if(direction!=='up')walk('from','to');
 return {nodes,used};
}
export function findTerms(terms,query){
 const q=query.trim().toLowerCase();
 if(!q)return [];
 return terms.filter(t=>t.n.some(n=>n.toLowerCase().includes(q))||q.length>1&&t.k.split(' ').some(k=>k.startsWith(q)||k.length>2&&q.split(/\s+/).includes(k)));
}

export function setupDataGovernance({root,call,openPage}){
 let model=null,graph=null,request=0,saving=false,draft=null;
 const calls=new Map();
 const start=()=>({view:'overview',table:'portal_records',column:'',hit:'',area:'',filter:'',open:false,query:'',queue:'open',item:'',node:'',direction:'both',mode:'map'});
 let at=start(),spin={y:-.55,x:.28},spots=[];
 const german=()=>globalThis.NovaHubI18n?.language==='de'?1:0;
 const locale=()=>globalThis.NovaHubI18n?.language||'en';
 const T=value=>globalThis.NovaHubI18n?.t(value)??value;
 const e=escapeText,own=(value,tag='span')=>`<${tag} translate="no" dir="auto">${e(value)}</${tag}>`;
 const say=(pair,tag)=>own(pair?.[german()]||pair?.[0]||'',tag);
 const code=value=>`<code translate="no" dir="ltr">${e(value)}</code>`;
 const number=value=>`<span translate="no">${e(Number(value).toLocaleString(locale()))}</span>`;
 const size=bytes=>bytes>=1048576?(bytes/1048576).toLocaleString(locale(),{maximumFractionDigits:1})+' MB':Math.ceil(bytes/1024).toLocaleString(locale())+' KB';
 const when=value=>value?own(new Date(value).toLocaleString(locale(),{dateStyle:'medium',timeStyle:'short'})):'<span class="dg-muted">Not recorded</span>';
 const tag=([label,tone])=>`<span class="dg-tag ${tone}">${e(label)}</span>`;
 const link=(act,value,inner,extra='')=>`<button type="button" class="dg-link" data-act="${act}" data-v="${e(value)}"${extra}>${inner}</button>`;
 const btn=(act,value,label,extra='')=>`<button type="button" class="dg-btn" data-act="${act}" data-v="${e(value)}"${extra}>${e(label)}</button>`;
 const tableLink=(name,hit='')=>model.live.has(name)?link('table',name,code(name),` data-hit="${e(hit)}"`):code(name);
 const pageName=id=>{
  if(Object.hasOwn(model.catalog.places,id))return say(model.catalog.places[id]);
  return e(tabNames[id]||hubNavigation[id.split('.')[0]]?.[0]||id);
 };
 const plainName=id=>{
  if(id.startsWith('s:'))return model.catalog.sources[id.slice(2)]?.n[german()]||id;
  if(!id.startsWith('p:'))return id;
  const page=id.slice(2),place=model.catalog.places[page];
  return place?place[german()]:T(tabNames[page]||hubNavigation[page.split('.')[0]]?.[0]||page);
 };
 const outside=page=>page.startsWith('x:');
 const text=t=>t.info?.d[0]||'';
 const tableState=t=>reviewState(model.reviews.get('t:'+t.name),text(t));
 const rowsOf=t=>t.view?'<span>View, stores nothing itself</span>':`${number(t.rows)} <span>rows</span>`;
 const sourceOf=name=>graph.edges.filter(x=>x.to===name);

 function reviewBox(subject,described,kinds){
  const review=model.reviews.get(subject),state=reviewState(review,described),mine=draft?.subject===subject;
  const note=mine?draft.note:review?.note||'';
  return `<div class="dg-review" data-subject="${e(subject)}">
   ${review?`<div class="dg-row">${tag(reviewNames[state])}<span class="dg-muted">${own(review.by)} · ${when(review.at)}</span></div>`:''}
   <label for="dg-note">Note or correction</label>
   <textarea id="dg-note" maxlength="600" data-note="${e(subject)}" dir="auto">${e(note)}</textarea>
   <div class="dg-row">${kinds.map(([value,label],i)=>`<button type="button" class="dg-btn${i?'':' dg-main'}" data-act="review" data-v="${value}" data-subject="${e(subject)}"${saving?' disabled':''}>${label}</button>`).join('')}
   ${review?`<button type="button" class="dg-link" data-act="review" data-v="" data-subject="${e(subject)}"${saving?' disabled':''}>Undo decision</button>`:''}</div>
   <p role="status" class="dg-muted">${mine&&draft.message?e(draft.message):''}</p></div>`;
 }
 const tableKinds=[['confirmed','That is right'],['wrong','Not correct'],['question','Unclear']];

 const pages={
  overview(){
   const c=model.catalog,described=model.tables.filter(t=>t.info),done=model.tables.filter(t=>tableState(t)==='confirmed').length;
   const waiting=model.inbox.filter(i=>i.state==='pending'),fresh=model.tables.filter(t=>!t.info);
   const share=model.tables.length?Math.round(done/model.tables.length*100):0;
   return `<div class="dg-facts"><span><b>${number(model.tables.length)}</b> <span>tables</span></span><span><b>${number(model.tables.reduce((n,t)=>n+t.columns.length,0))}</b> <span>columns</span></span><span><b>${own(size(model.size))}</b> <span>database size</span></span><span><span>Read</span> ${when(model.at)}</span></div>
   <h3>Checked descriptions</h3><p>${number(done)} / ${number(model.tables.length)}</p>
   <div class="dg-bar" role="progressbar" aria-label="Checked descriptions" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${share}"><span style="width:${share}%"></span></div>
   <p class="dg-muted">All descriptions are suggestions until someone confirms them.</p><p class="dg-row" style="margin-top:12px"><button type="button" class="dg-btn dg-main" data-act="view" data-v="check">Check suggestions</button></p>
   ${fresh.length?`<h3>New tables without a description</h3><ul class="dg-row">${fresh.map(t=>`<li>${tableLink(t.name)}</li>`).join('')}</ul>`:''}
   ${described.length&&model.missing.length?`<h3>Described tables that no longer exist</h3><ul class="dg-row">${model.missing.map(n=>`<li>${code(n)}</li>`).join('')}</ul>`:''}
   <h3>Uploads waiting in the entry table</h3>${waiting.length?`<p class="dg-muted">Not taken over yet. Some lists are only used after a check in the planner.</p><table><thead><tr><th>List</th><th>Waiting</th><th>Last upload</th></tr></thead><tbody>${waiting.map(i=>`<tr><td>${code(i.kind)}</td><td>${number(i.count)}</td><td>${when(i.last)}</td></tr>`).join('')}</tbody></table>`:'<p class="dg-muted">Nothing is waiting.</p>'}
   <h3>Where the data comes from</h3><table><thead><tr><th>Source</th><th>Type</th><th>What it delivers</th><th>Last delivery</th><th></th></tr></thead><tbody>${Object.entries(c.sources).map(([id,s])=>`<tr><td><b>${say(s.n)}</b></td><td>${say(s.a)}</td><td class="dg-muted">${say(s.d)}</td><td>${id==='leader'?'<span class="dg-muted">Not recorded</span>':when(model.latest?.[id])}</td><td>${link('flow','s:'+id,'Show path')}</td></tr>`).join('')}</tbody></table>
   <h3>Areas of the database</h3><table><thead><tr><th>Area</th><th>Technical name</th><th>Tables</th><th>Size</th></tr></thead><tbody>${Object.entries(areas).map(([id,label])=>{const list=model.tables.filter(t=>t.area===id);return `<tr><td>${link('area',id,e(label))}</td><td>${code(id)}</td><td>${number(list.length)}</td><td>${own(size(list.reduce((n,t)=>n+Number(t.bytes),0)))}</td></tr>`;}).join('')}</tbody></table>`;
  },
  find(){
   const q=at.query.trim().toLowerCase(),c=model.catalog;
   const chips=`<div class="dg-row">${c.terms.map(t=>`<button type="button" class="dg-btn" data-act="query" data-v="${e(t.n[german()])}">${say(t.n)}</button>`).join('')}</div>`;
   const list=rows=>`<table><thead><tr><th>Table</th><th>Column</th><th>Description</th></tr></thead><tbody>${rows.slice(0,80).map(([name,column])=>`<tr><td>${tableLink(name,column)}</td><td>${column?code(column):''}</td><td class="dg-muted">${model.live.get(name)?.info?say(model.live.get(name).info.d):'Not described yet'}</td></tr>`).join('')}</tbody></table>${rows.length>80?'<p class="dg-muted">Showing the first 80 matches.</p>':''}`;
   let html='';
   const found=findTerms(c.terms,q).slice(0,3);
   for(const term of found){
    const match=new RegExp(term.re),rows=[...term.x];
    for(const t of model.tables)for(const [name] of t.columns)if(match.test(name)&&!rows.some(r=>r[0]===t.name&&r[1]===name))rows.push([t.name,name]);
    html+=`<h3>${say(term.n)}</h3><p><span>Stored in</span> <b>${number(new Set(rows.map(r=>r[0])).size)}</b> <span>tables</span>. <span>Leading place:</span> ${link('table',term.lead.split(' ')[0],code(term.lead))}</p><p class="dg-muted">${say(term.h)}</p>${list(rows)}`;
   }
   const tables=model.tables.filter(t=>t.name.includes(q)||t.info?.d.some(d=>d.toLowerCase().includes(q)));
   const columns=found.length?[]:model.tables.flatMap(t=>t.columns.filter(([name])=>name.includes(q)||columnText(c,t.name,name)?.slice(0,2).some(d=>d.toLowerCase().includes(q))).map(([name])=>[t.name,name]));
   if(tables.length)html+=`<h3>Tables</h3>${list(tables.map(t=>[t.name,'']))}`;
   if(columns.length)html+=`<h3>Columns</h3>${list(columns)}`;
   return html||`<h3>No matches</h3><p class="dg-muted">Try one of these terms:</p>${chips}`;
  },
  tables(){
   const list=model.tables.filter(t=>(!at.area||t.area===at.area)&&(!at.filter||(t.info?.t||'fresh')===at.filter));
   return `<div class="dg-split${at.open?' open':''}"><div class="dg-list"><div class="dg-filters"><select data-pick="area" aria-label="Area"><option value="">All areas</option>${Object.entries(areas).map(([id,label])=>`<option value="${id}"${at.area===id?' selected':''}>${e(label)}</option>`).join('')}</select>
    <select data-pick="filter" aria-label="How it is filled"><option value="">All types</option>${Object.entries(states).map(([id,[label]])=>`<option value="${id}"${at.filter===id?' selected':''}>${e(label)}</option>`).join('')}</select></div>
    <p class="dg-muted">${number(list.length)} <span>tables</span></p><ul>${list.map(t=>`<li><button type="button" data-act="table" data-v="${e(t.name)}"${t.name===at.table?' aria-current="true"':''}>${code(t.name)}<small>${number(t.columns.length)} <span>columns</span> · ${rowsOf(t)}</small></button></li>`).join('')}</ul>${list.length?'':'<p class="dg-muted">No table matches these filters.</p>'}</div><div class="dg-detail">${detail(model.live.get(at.table)||model.tables[0])}</div></div>`;
  },
  flow(){
   const press=(key,value,label)=>`<button type="button" data-act="${key}" data-v="${value}" aria-pressed="${at[key]===value}">${label}</button>`;
   return `<div class="dg-row"><div class="dg-seg" role="group" aria-label="View">${press('mode','map','Map')}${press('mode','model','3D model')}</div><div class="dg-seg" role="group" aria-label="Direction">${press('direction','up','Where from')}${press('direction','both','Both')}${press('direction','down','Where to')}</div>${at.node?btn('node',at.node,'Clear selection'):''}</div>
   <p class="dg-muted" style="margin-top:8px">${at.mode==='map'?'Select a box to follow the data.':'Drag to turn the model. Select a point to follow the data.'}</p>
   <div class="dg-flow"><div class="dg-stage">${at.mode==='map'?`<div class="dg-map"><svg aria-hidden="true"></svg>${graph.stages.map(([label,ids])=>`<div><h4>${say(label)}</h4><ul>${ids.map(id=>`<li><button type="button" class="dg-node${id.startsWith('s:')?' source':id.startsWith('p:x:')?' outside':''}" data-act="node" data-v="${e(id)}" aria-pressed="${at.node===id}">${id.startsWith('p:')?pageName(id.slice(2)):id.startsWith('s:')?own(plainName(id)):code(id).replaceAll('_','_<wbr>')}</button></li>`).join('')}</ul></div>`).join('')}</div>`:'<canvas tabindex="0" role="img" aria-label="Rotating model of the data flow. The map shows the same content."></canvas>'}</div><aside class="dg-side">${side()}</aside></div>`;
  },
  check(){
   const order=t=>(t.info?.q?0:t.info?1:2),score=t=>(t.info?.w.length||0);
   const all=[...model.tables].sort((a,b)=>order(a)-order(b)||score(b)-score(a)||a.name.localeCompare(b.name));
   const open=all.filter(t=>['','changed'].includes(tableState(t)));
   const groups={open,ask:open.filter(t=>t.info?.q),wrong:all.filter(t=>['wrong','question'].includes(tableState(t))),confirmed:all.filter(t=>tableState(t)==='confirmed')};
   const labels={open:'Open',ask:'With a question',wrong:'Needs work',confirmed:'Confirmed'};
   const list=groups[at.queue],current=list.find(t=>t.name===at.item)||list[0];
   at.item=current?.name||'';
   const rest=list.filter(t=>t!==current);
   return `<div class="dg-row"><div class="dg-seg" role="group" aria-label="Suggestions">${Object.entries(labels).map(([id,label])=>`<button type="button" data-act="queue" data-v="${id}" aria-pressed="${at.queue===id}"><span>${label}</span> ${number(groups[id].length)}</button>`).join('')}</div></div>
   ${current?`<div class="dg-panel" style="margin-top:16px"><h3 data-current tabindex="-1">${code(current.name)}</h3><p>${current.info?say(current.info.d):'New table. Not described yet.'}</p>
    ${current.info?.q?`<p class="dg-ask">${say(current.info.q)}</p>`:''}
    <h4>Shown on</h4>${shown(current)}
    <details><summary><span>Columns</span> ${number(current.columns.length)}</summary><table><thead><tr><th>Column</th><th>Suggested meaning</th></tr></thead><tbody>${current.columns.map(([name])=>{const d=columnText(model.catalog,current.name,name);return `<tr><td>${code(name)}</td><td>${d?say(d):'<span class="dg-muted">Not described yet</span>'}${d?.[2]?' <span class="dg-tag warn">Unsure</span>':''}</td></tr>`;}).join('')}</tbody></table></details>
    ${reviewBox('t:'+current.name,text(current),tableKinds)}<p class="dg-row">${rest.length?link('item',list[(list.indexOf(current)+1)%list.length].name,'Skip to the next one'):''}${link('table',current.name,'Open table')}</p></div>
    ${rest.length?`<h3>Up next</h3><ul class="dg-queue">${rest.slice(0,40).map(t=>`<li>${link('item',t.name,code(t.name))}<span class="dg-muted">${t.info?say(t.info.d):'Not described yet'}</span>${t.info?.q?tag(['Question','warn']):''}</li>`).join('')}</ul>`:''}`:'<p style="margin-top:20px" class="dg-muted">Nothing left in this list.</p>'}`;
  },
  ideas(){
   return `<p>These are suggestions only. Nothing has been changed and nothing changes when you decide here.</p><ul class="dg-ideas">${model.catalog.ideas.map(([id,kind,risk,tables,en,de])=>{const d=german()?de:en,subject='i:'+id,review=model.reviews.get(subject),open=at.item===subject;
    return `<li><div class="dg-row">${tag(ideaKinds[kind]||['Improvement','calm'])}${review?tag(reviewNames[review.state]):''}</div><h4>${own(d[0])}</h4><p>${own(d[1])}</p><p>${own(d[2],'b')}</p><p class="dg-muted">${e(risks[risk]||'')}</p>
    ${tables.length?`<p class="dg-row">${tables.map(name=>tableLink(name)).join('')}</p>`:''}
    <p class="dg-row" style="margin-top:10px">${btn('idea',subject,open?'Close':'Decide',` aria-expanded="${open}"`)}</p>${open?reviewBox(subject,en[0],[['wanted','We want this'],['declined','Not wanted'],['question','Unclear']]):''}</li>`;}).join('')}</ul>`;
  },
  tools(){
   return `<h3 style="margin-top:0">Does this data already exist?</h3><p class="dg-muted">Look here before a new tool loads anything.</p><table><thead><tr><th>Data</th><th>Result</th><th>What it means</th><th>Stored in</th></tr></thead><tbody>${model.catalog.products.map(([name,verdict,table,en,de])=>`<tr><td><b>${say(name)}</b></td><td>${tag(verdicts[verdict])}</td><td class="dg-muted">${say([en,de])}</td><td>${tableLink(table)}</td></tr>`).join('')}</tbody></table>
   <h3>Rules for a new tool</h3><p>Search here first. If data is missing, the tool uploads it to the shared entry table with its own upload key. Every list names the player ID, the time of observation and the tool version. Tools do not write to other tables directly.</p><p style="margin-top:8px">${tableLink('data_inbox')}</p>`;
  }
 };
 function shown(t){
  const list=t.info?.w||[];
  if(!t.info)return '<p class="dg-muted">Not known yet</p>';
  if(!list.length)return '<p class="dg-muted">Not shown on any page. Works in the background.</p>';
  return `<ul>${list.map(([page,en,de,proven])=>`<li>${outside(page)||page==='menu'?`<b>${pageName(page)}</b>`:link('page',page,pageName(page))}: ${say([en,de])}${outside(page)?' <span class="dg-tag warn">Outside the Hub</span>':''}${!proven&&!outside(page)&&page!=='menu'?' <span class="dg-muted">(<span>assumed</span>)</span>':''}</li>`).join('')}</ul>`;
 }
 function detail(t){
  const c=model.catalog,from=sourceOf(t.name),to=graph.edges.filter(x=>x.from===t.name&&!x.to.startsWith('p:'));
  const node=id=>id.includes(':')?own(plainName(id),'b'):tableLink(id),inFlow=graph.stages.some(s=>s[1].includes(t.name));
  const known=calls.get(t.name),column=t.columns.find(([name])=>name===at.column);
  return `<button type="button" class="dg-btn dg-back" data-act="back">All tables</button><h3 style="margin-top:0" tabindex="-1" data-current>${code(t.name)}</h3><p>${t.info?say(t.info.d):'New table. Not described yet.'}</p>
  <div class="dg-row" style="margin-top:10px">${tag(states[t.info?.t]||states.fresh)}${tableState(t)?tag(reviewNames[tableState(t)]):t.info?tag(['Suggestion','calm']):''}${inFlow?btn('flow',t.name,'Show in data flow'):''}</div>
  ${t.info?.q?`<p class="dg-ask">${say(t.info.q)}</p>`:''}
  <dl class="dg-meta"><dt>Shown on</dt><dd>${shown(t)}</dd>${from.length?`<dt>Comes from</dt><dd><ul>${from.map(x=>`<li>${node(x.from)} <span class="dg-muted">${say(x.text)}</span></li>`).join('')}</ul></dd>`:''}${to.length?`<dt>Goes on to</dt><dd><ul>${to.map(x=>`<li>${node(x.to)} <span class="dg-muted">${say(x.text)}</span></li>`).join('')}</ul></dd>`:''}<dt>Area</dt><dd>${e(areas[t.area]||t.area)} ${code(t.area)}</dd><dt>Size</dt><dd>${rowsOf(t)}${t.view?'':' · '+own(size(Number(t.bytes)))}</dd></dl>
  <h4>Columns</h4><p class="dg-muted">Point at a column or select it to see what it means.</p><div class="dg-cols">${t.columns.map(([name,type])=>{const p=protection(name,type);return `<button type="button" class="dg-col${at.hit===name?' hit':''}" data-act="column" data-v="${e(name)}" aria-expanded="${at.column===name}">${code(name)}${p?`<span class="${p==='secret'?'bad':'warn'}">${p==='secret'?'secret':'personal'}</span>`:own(type.replace('timestamp with time zone','time').replace('character varying','text'))}</button>`;}).join('')}</div>
  ${column?columnPanel(t,column):''}
  ${Object.entries(c.fields).filter(([key])=>key.startsWith(t.name+'.')).map(([key,list])=>`<h4><span>Fields inside</span> ${code(key.split('.')[1])}</h4><table><thead><tr><th>Field</th><th>Description</th></tr></thead><tbody>${list.map(([name,en,de])=>`<tr><td>${code(name)}</td><td>${say([en,de])}</td></tr>`).join('')}</tbody></table>`).join('')}
  <h4>Is this description right?</h4>${reviewBox('t:'+t.name,text(t),tableKinds)}
  <h4>Technical details</h4>${known?known.error?`<p>Could not load.</p>${btn('functions',t.name,'Try again')}`:`<p><span>Functions that write:</span> ${known.write.map(code).join(', ')||'–'}</p><p style="margin-top:6px"><span>Functions that read:</span> ${known.read.map(code).join(', ')||'–'}</p>`:btn('functions',t.name,'Show database functions')}`;
 }
 function columnPanel(t,[name,type]){
  const d=columnText(model.catalog,t.name,name),p=protection(name,type),others=model.tables.filter(o=>o!==t&&o.columns.some(([n])=>n===name));
  return `<div class="dg-panel"><h4>${code(name)}</h4><p>${d?say(d):'Not described yet.'}${d?.[2]?' <span class="dg-tag warn">Unsure</span>':''}</p>${p?`<p class="dg-muted">${p==='secret'?'Security value. Its content is never shown.':'Personal information.'}</p>`:''}
  ${others.length?`<p style="margin-top:8px"><span>Same name also in:</span> ${others.slice(0,8).map(o=>tableLink(o.name,name)).join(', ')}${others.length>8?' …':''}</p>`:''}${reviewBox('c:'+t.name+'.'+name,d?.[0]||'',tableKinds)}</div>`;
 }
 function side(){
  if(!at.node)return '<h4>How to read this</h4><p class="dg-muted">Sources are on the left, pages that show the data are on the right. It covers the most important tables. The path applies to whole tables, not to single columns.</p>';
  const id=at.node,list=(rows,key)=>`<ul>${rows.map(x=>`<li><button type="button" class="dg-link" data-act="node" data-v="${e(x[key])}">${x[key].startsWith('p:')?pageName(x[key].slice(2)):own(plainName(x[key]))}</button><small>${say(x.text)}</small></li>`).join('')}</ul>`;
  const into=graph.edges.filter(x=>x.to===id),out=graph.edges.filter(x=>x.from===id),page=id.startsWith('p:')&&id.slice(2);
  return `<h4>${page?pageName(page):own(plainName(id))}</h4><p>${id.startsWith('s:')?say(model.catalog.sources[id.slice(2)].d):model.catalog.tables[id]?say(model.catalog.tables[id].d):page&&outside(page)?'Data leaves the Hub here.':''}</p>
  <p class="dg-row">${page&&!outside(page)&&page!=='menu'?btn('page',page,'Open page'):model.live.has(id)?btn('table',id,'Open table'):''}</p>
  ${at.direction!=='down'&&into.length?`<h4>Comes from</h4>${list(into,'from')}`:''}${at.direction!=='up'&&out.length?`<h4>Goes on to</h4>${list(out,'to')}`:''}`;
 }

 const main=()=>root.querySelector('[data-body]');
 function paint(focus){
  hideTip();
  const view=at.query?'find':at.view;
  root.querySelector('.dg-tabs').innerHTML=Object.entries(views).map(([id,label])=>`<button type="button" data-act="view" data-v="${id}"${view===id?' aria-current="page"':''}>${label}</button>`).join('');
  const list=root.querySelector('.dg-list')?.scrollTop,stage=root.querySelector('.dg-stage')?.scrollLeft;
  main().innerHTML=pages[view]();
  if(list&&root.querySelector('.dg-list'))root.querySelector('.dg-list').scrollTop=list;
  if(stage&&root.querySelector('.dg-stage'))root.querySelector('.dg-stage').scrollLeft=stage;
  if(view==='flow'){drawMap();bindModel();}
  if(focus){const next=typeof focus==='string'?root.querySelector(focus):[...root.querySelectorAll('[data-act]')].find(n=>n.dataset.act===focus.act&&n.dataset.v===focus.v&&n.offsetParent);next?.focus({preventScroll:focus!=='[data-current]'});}
 }
 function frame(){
  root.innerHTML=`<div class="dg"><div class="dg-top"><div><h2>Data Governance</h2><p class="dg-muted">Which data exists, where it comes from and where it is shown.</p></div><label class="dg-search"><input type="search" autocomplete="off" placeholder="Search tables, columns or terms" aria-label="Search tables, columns or terms"></label></div><nav class="dg-tabs" aria-label="Data Governance sections"></nav><div data-body></div><div class="dg-tip" role="tooltip" hidden></div></div>`;
  root.querySelector('.dg-search input').value=at.query;
 }
 async function load(){
  const ticket=++request;
  root.innerHTML='<div class="dg"><h2>Data Governance</h2><p role="status">Loading…</p></div>';
  try{
   const data=await call({action:'hub-content-list',kind:'data-catalog'});
   if(ticket!==request)return;
   model=buildCatalog(data);graph=buildGraph(model.catalog);
   if(!model.live.has(at.table))at.table=model.tables[0]?.name||'';
   frame();paint();
  }catch{
   if(ticket!==request)return;
   model=null;root.innerHTML='<div class="dg" role="alert"><h2>Data Governance</h2><p>This section could not be opened.</p><p style="margin-top:12px"><button type="button" class="dg-btn" data-act="reload">Try again</button></p></div>';
  }
 }
 async function review(button){
  if(saving)return;
  const subject=button.dataset.subject,state=button.dataset.v||null,previous=model.reviews.get(subject);
  const note=root.querySelector(`[data-note="${CSS.escape(subject)}"]`)?.value.trim()||'';
  draft={subject,note,message:''};
  if((state==='wrong'||state==='question')&&!note){draft.message=T('Please add a short note.');paint('#dg-note');return;}
  const [kind,name]=[subject[0],subject.slice(2)];
  const described=kind==='t'?text(model.live.get(name)):kind==='i'?model.catalog.ideas.find(i=>i[0]===name)?.[4][0]||'':columnText(model.catalog,...name.split(/\.(.*)/s))?.[0]||'';
  const ticket=request;saving=true;draft.message=T('Saving…');paint();
  try{
   const result=await call({action:'hub-content-save',kind:'data-catalog',operation:'review',subject,state,note,described:described.slice(0,600),revision:previous?.revision||0});
   if(ticket!==request)return;
   if(result?.ok!==true)throw Error(result?.error||'');
   if(result.review)model.reviews.set(subject,result.review);else model.reviews.delete(subject);
   draft=null;saving=false;paint(at.view==='check'&&!at.query&&kind==='t'?'[data-current]':{act:kind==='i'?'idea':'review',v:kind==='i'?subject:button.dataset.v});
  }catch(error){
   if(ticket!==request)return;
   draft.message=T(error.message||'Not saved. Please try again.');paint('#dg-note');
  }finally{saving=false;if(ticket===request)for(const b of root.querySelectorAll('[data-act="review"]'))b.disabled=false;}
 }
 async function functions(name){
  const ticket=request;
  try{const r=await call({action:'hub-content-list',kind:'data-catalog',operation:'functions',table:name});if(!Array.isArray(r?.write)||!Array.isArray(r?.read))throw Error();calls.set(name,r);}
  catch{calls.set(name,{error:true});}
  if(ticket===request&&at.table===name&&at.view==='tables'&&!at.query)paint();
 }
 const actions={
  view(v){at.view=v;at.query='';at.open=false;root.querySelector('.dg-search input').value='';paint({act:'view',v});},
  table(v,button){const listed=button.closest('.dg-list');Object.assign(at,{view:'tables',table:v,hit:button.dataset.hit||'',column:model.live.get(v)?.columns.some(([n])=>n===button.dataset.hit)?button.dataset.hit:'',query:'',open:true});
   if(!listed)at.area=at.filter='';root.querySelector('.dg-search input').value='';paint(listed&&root.clientWidth>760?{act:'table',v}:'[data-current]');},
  column(v){at.column=at.column===v?'':v;at.hit='';paint({act:'column',v});},
  back(){at.open=false;paint({act:'table',v:at.table});},
  area(v){Object.assign(at,{view:'tables',area:v,filter:'',open:false,table:model.tables.find(t=>t.area===v)?.name||at.table});paint();},
  query(v){at.query=v;root.querySelector('.dg-search input').value=v;paint();},
  flow(v){Object.assign(at,{view:'flow',node:v,query:''});paint({act:'node',v});},
  node(v){at.node=at.node===v?'':v;paint({act:'node',v});},
  mode(v){at.mode=v;paint({act:'mode',v});},direction(v){at.direction=v;paint({act:'direction',v});},
  queue(v){at.queue=v;at.item='';paint({act:'queue',v});},item(v){at.item=v;paint('[data-current]');},
  idea(v){at.item=at.item===v?'':v;paint({act:'idea',v});},
  page(v){const [view,tab]=v.split('.');openPage(view,tab);},
  functions(v){functions(v);},reload(){load();}
 };
 root.addEventListener('click',event=>{
  const button=event.target.closest('button[data-act]');
  if(!button||!root.contains(button))return;
  if(button.dataset.act==='review')return review(button);
  if(button.dataset.act!=='column')draft=null;
  actions[button.dataset.act]?.(button.dataset.v,button);
 });
 root.addEventListener('input',event=>{
  if(event.target.matches('.dg-search input')){at.query=event.target.value.trimStart();paint();}
  if(event.target.dataset.note)draft={subject:event.target.dataset.note,note:event.target.value,message:''};
 });
 root.addEventListener('change',event=>{const key=event.target.dataset.pick;if(key){at[key]=event.target.value;paint(`[data-pick="${key}"]`);}});

 const tip=()=>root.querySelector('.dg-tip');
 function hideTip(){const box=tip();if(box)box.hidden=true;}
 function showTip(button){
  const t=model.live.get(at.table),name=button.dataset.v,column=t?.columns.find(([n])=>n===name),box=tip();
  if(!column||!box)return;
  const d=columnText(model.catalog,t.name,name),from=sourceOf(t.name),where=t.info?.w||[];
  box.innerHTML=`<b>${code(name)}</b><div>${d?say(d):'Not described yet.'}</div>${from.length?`<small><span>Comes from</span>: ${own([...new Set(from.map(x=>plainName(x.from)))].join(', '))}</small>`:''}${where.length?`<small><span>Table shown on</span>: ${own(where.slice(0,4).map(w=>plainName('p:'+w[0])).join(', '))}</small>`:''}`;
  box.hidden=false;
  const r=button.getBoundingClientRect(),w=box.offsetWidth,h=box.offsetHeight;
  box.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left))+'px';
  box.style.top=(r.bottom+h+12>innerHeight&&r.top>h+12?r.top-h-6:r.bottom+6)+'px';
 }
 root.addEventListener('pointerover',event=>{if(event.pointerType!=='mouse'||!model)return;const b=event.target.closest?.('.dg-col');b?showTip(b):hideTip();});
 root.addEventListener('pointerleave',hideTip);
 root.addEventListener('keydown',event=>{
  if(event.key==='Escape')hideTip();
  const turn={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]}[event.key];
  if(turn&&event.target.matches('canvas')){event.preventDefault();spin.y+=turn[0];spin.x=Math.max(-1.3,Math.min(1.3,spin.x+turn[1]));drawModel();}
 });
 window.addEventListener('scroll',hideTip,{passive:true});

 function drawMap(){
  const map=root.querySelector('.dg-map');
  if(!map)return;
  const box=map.getBoundingClientRect(),path=at.node&&trace(graph.edges,at.node,at.direction),points={};
  for(const n of map.querySelectorAll('.dg-node')){
   const r=n.getBoundingClientRect(),id=n.dataset.v;
   points[id]={left:r.left-box.left,right:r.right-box.left,y:r.top-box.top+r.height/2};
   n.classList.toggle('on',!!path&&path.nodes.has(id));n.classList.toggle('dim',!!path&&!path.nodes.has(id));
  }
  map.querySelector('svg').innerHTML=graph.edges.map((edge,i)=>{
   const a=points[edge.from],b=points[edge.to];
   if(!a||!b)return '';
   const same=Math.abs(a.left-b.left)<4,x=a.right+34;
   return `<path class="${path?path.used.has(i)?'on':'dim':''}" d="M${a.right} ${a.y}${same?`C${x} ${a.y} ${x} ${b.y} ${b.right} ${b.y}`:`C${a.right+30} ${a.y} ${b.left-30} ${b.y} ${b.left} ${b.y}`}"/>`;
  }).join('');
 }
 function drawModel(){
  const canvas=root.querySelector('.dg-stage canvas');
  if(!canvas)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,ratio=devicePixelRatio||1,css=getComputedStyle(canvas),color=name=>css.getPropertyValue('--portal-'+name).trim();
  canvas.width=w*ratio;canvas.height=h*ratio;
  const g=canvas.getContext('2d'),path=at.node&&trace(graph.edges,at.node,at.direction),points={},scale=Math.min(w/780,h/560);
  g.scale(ratio,ratio);
  graph.stages.forEach(([,ids],i)=>ids.forEach((id,j)=>{
   const a=j/ids.length*Math.PI*2+i*.35,radius=ids.length>16?195:ids.length>8?155:115,X=(i-2)*155,Y=Math.cos(a)*radius,Z=Math.sin(a)*radius;
   const x=X*Math.cos(spin.y)+Z*Math.sin(spin.y),z1=-X*Math.sin(spin.y)+Z*Math.cos(spin.y),y=Y*Math.cos(spin.x)-z1*Math.sin(spin.x),z=Y*Math.sin(spin.x)+z1*Math.cos(spin.x),f=900/(900+z);
   points[id]={id,x:w/2+x*f*scale,y:h/2+y*f*scale,z,f};
  }));
  graph.edges.forEach((edge,i)=>{
   const a=points[edge.from],b=points[edge.to],on=path&&path.used.has(i);
   if(!a||!b)return;
   g.strokeStyle=color(on?'accent':'control-border');g.globalAlpha=on?1:path?.07:.35;g.lineWidth=on?2:1;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
  });
  spots=Object.values(points).sort((a,b)=>b.z-a.z);
  for(const p of spots){
   const chosen=p.id===at.node;
   g.globalAlpha=!path||path.nodes.has(p.id)?1:.15;
   g.fillStyle=color(chosen?'text':p.id.startsWith('s:')?'success':p.id.startsWith('p:x:')?'warning':p.id.startsWith('p:')?'desk-violet':'accent');
   g.beginPath();g.arc(p.x,p.y,(chosen?9:6)*p.f,0,7);g.fill();
  }
  const taken=[];
  for(const p of [...spots].reverse().sort((a,b)=>(b.id===at.node)-(a.id===at.node))){
   if(path&&!path.nodes.has(p.id))continue;
   g.font=(p.id===at.node?700:500)+' 12.5px system-ui,sans-serif';
   const label=plainName(p.id),width=g.measureText(label).width,x=p.x+10+width>w-4?p.x-10-width:p.x+10,y=p.y+4;
   if(taken.some(b=>x<b[0]+b[2]+4&&x+width+4>b[0]&&Math.abs(y-b[1])<14))continue;
   taken.push([x,y,width]);g.globalAlpha=1;g.lineWidth=4;g.lineJoin='round';g.strokeStyle=color('rail');g.strokeText(label,x,y);g.fillStyle=color('text');g.fillText(label,x,y);
  }
  g.globalAlpha=1;
 }
 function bindModel(){
  const canvas=root.querySelector('.dg-stage canvas');
  if(!canvas)return;
  drawModel();
  let drag=null,frameId=0;
  canvas.onpointerdown=event=>{drag={x:event.clientX,y:event.clientY,moved:0};canvas.setPointerCapture(event.pointerId);};
  canvas.onpointermove=event=>{
   if(!drag)return;
   const x=event.clientX-drag.x,y=event.clientY-drag.y;
   drag={x:event.clientX,y:event.clientY,moved:drag.moved+Math.abs(x)+Math.abs(y)};
   spin.y+=x*.008;spin.x=Math.max(-1.3,Math.min(1.3,spin.x+y*.008));
   cancelAnimationFrame(frameId);frameId=requestAnimationFrame(drawModel);
  };
  canvas.onpointerup=event=>{
   const tapped=drag&&drag.moved<6;drag=null;
   if(!tapped)return;
   const r=canvas.getBoundingClientRect(),x=event.clientX-r.left,y=event.clientY-r.top;
   const near=spots.map(p=>[Math.hypot(p.x-x,p.y-y),p.id]).sort((a,b)=>a[0]-b[0])[0];
   if(near&&near[0]<26){at.node=at.node===near[1]?'':near[1];paint('.dg-stage canvas');}
  };
  canvas.onpointercancel=()=>{drag=null;};
 }
 const redraw=()=>{if(model&&!root.hidden&&at.view==='flow'&&!at.query){drawMap();drawModel();}};
 window.addEventListener('resize',redraw);window.addEventListener('nova-theme-change',redraw);
 window.addEventListener('nova-data-governance-open',load);
 window.addEventListener('nova-data-governance-close',()=>{request++;saving=false;draft=null;calls.clear();model=null;root.replaceChildren();});
 window.addEventListener('nova-language-change',()=>{if(model&&!root.hidden){frame();paint();}});
}
