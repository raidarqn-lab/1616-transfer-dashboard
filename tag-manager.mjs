import {showPlayerPortrait} from './roster-photo.mjs?v=2';
import {icons} from './tag-icons.mjs?v=1';
import {recordIcon} from './player-record-ui.mjs?v=1';

const el=(name,text,cls)=>{
 const n=document.createElement(name);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;
};
const raw=(name,text,cls)=>{const n=el(name,text,cls);n.translate=false;return n;};
const box=(cls,...children)=>{const n=el('div',null,cls);n.append(...children);return n;};
const btn=(label,click,cls='')=>{
 const n=el('button',label,cls);n.type='button';n.onclick=click;return n;
};
const field=(label,input)=>{const n=el('label',null,'tg-field');n.append(el('span',label),input);return n;};
function tool(label,action,key,cls='',compact=false){
 const b=btn(compact?null:label,action,cls);b.prepend(recordIcon(key));
 if(compact){b.title=label;b.setAttribute('aria-label',label);}
 return b;
}
function input(label,type='text',value=''){
 const n=el(type==='textarea'?'textarea':'input');
 if(type!=='textarea')n.type=type;
 n.placeholder=label;n.setAttribute('aria-label',label);n.value=value;return n;
}
function select(options,value,label){
 const n=el('select');n.setAttribute('aria-label',label);
 for(const [key,text,custom] of options){
  const o=el('option',text);o.value=key;if(custom)o.translate=false;n.append(o);
 }
 n.value=value||'';return n;
}
export const colors=Array.from({length:100},(_,index)=>{
 const h=[355,8,22,36,48,67,96,128,152,173,185,195,204,216,228,242,267,282,302,335][index%20]/30;
 const l=[.83,.68,.54,.42,.30][Math.floor(index/20)];
 const channel=n=>{
  const k=(n+h)%12;
  return Math.round(255*(l-.75*Math.min(l,1-l)*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0');
 };
 return '#'+channel(0)+channel(8)+channel(4);
});
function decorate(n,tag,motion=false){
 if(/^#[a-f0-9]{6}$/i.test(tag.tone))n.style.setProperty('--tag-color',tag.tone);
 if(motion)n.dataset.effect=tag.effect||'none';
}
function glyph(id){
 const svg=recordIcon('tags');
 svg.firstChild.setAttribute('d',(icons[Number(id)]||icons[0])[3]);
 return svg;
}
function icon(tag){
 const n=el('span',null,'tg-icon');decorate(n,tag,true);n.setAttribute('aria-hidden','true');
 if(/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(tag.icon)){
  const mask=el('i',null,'tg-custom');
  mask.style.maskImage='url("'+tag.icon+'")';n.append(mask);
 }else n.append(glyph(tag.icon));
 return n;
}
export function showTagSummary(target,tags){
 if(!target.isConnected||!tags.length)return;
 const line=el('span',null,'tg tg-summary');
 for(const t of tags.slice(0,2))line.append(badge(t));
 if(tags.length>2)line.append(el('span','+'+(tags.length-2),'tg-count'));
 target.replaceChildren(line);
}
function badge(tag){
 const n=el('span',null,'tg-badge');decorate(n,tag,true);
 n.append(icon(tag),raw('bdi',tag.name));n.title=tag.description||tag.name;return n;
}
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().trim();
export function folderPath(folders,id){
 const parts=[],seen=new Set();
 while(id&&!seen.has(id)){
  seen.add(id);const node=folders.find(f=>f.id===id);if(!node)break;
  parts.unshift(node.name);id=node.parent;
 }
 return parts.join(' › ');
}
function descendants(folders,id){
 const set=new Set([id]);
 for(const x of set)for(const folder of folders)if(folder.parent===x)set.add(folder.id);
 return set;
}
function folderOptions(data,exclude){
 const skip=exclude?descendants(data.folders,exclude):new Set();
 return data.folders.filter(f=>!skip.has(f.id)).map(f=>[f.id,folderPath(data.folders,f.id),true])
  .sort((a,b)=>a[1].localeCompare(b[1]));
}
const byId=(list,id)=>list.find(t=>t.id===id);
const dateText=d=>new Date(d).toLocaleDateString(document.documentElement.lang||'en',{month:'short',day:'numeric',year:'numeric'});
const pathOf=(data,tag)=>folderPath(data.folders,tag.folder);
const matches=(data,tag,q)=>norm([tag.name,tag.description,pathOf(data,tag)].join(' ')).includes(norm(q));
const tr=text=>globalThis.NovaHubI18n?.t(text)||text;
async function request(call,tagAction='read',fields={}){
 const data=await call({action:'profile',profileOperation:'player-tags',tagAction,...fields});
 if(!Array.isArray(data?.tags)||!Array.isArray(data?.folders))throw Error('Unavailable');
 return data;
}
function empty(text){return el('p',text,'tg-empty');}
function toast(root,label){
 const msg=el('div',label,'tg-toast');msg.setAttribute('role','status');root.prepend(msg);
 setTimeout(()=>msg.remove(),3800);
}
function modal(title,submit,action,{danger=false,wide=false}={}){
 const dlg=el('dialog',null,'tg tg-modal'+(wide?' tg-wide':''));
 dlg.setAttribute('aria-label',title);
 const form=el('form'),main=box('tg-main'),cancel=btn('Cancel',()=>dlg.close()),save=el('button',submit,danger?'tg-danger':'tg-primary');
 const status=el('div','','tg-error');status.setAttribute('role','alert');
 const footer=box('tg-footer',cancel,save);
 if(!submit){cancel.textContent='Close';save.remove();}
 form.append(el('h2',title),main,status,footer);dlg.append(form);
 dlg.onclose=()=>dlg.remove();
 dlg.oncancel=e=>{if(form.inert)e.preventDefault();};
 form.onsubmit=async e=>{
  e.preventDefault();if(!submit||save.disabled||form.inert)return;
  status.textContent='';form.inert=true;save.textContent='Saving…';
  try{await action();dlg.close();}
  catch(err){
   status.textContent=err.message?.includes('duplicate key')?'That name is already in use.':'Unable to save. Refresh and try again.';
  }finally{form.inert=false;save.textContent=submit;}
 };
 document.body.append(dlg);
 return {main,save,dlg,open:()=>dlg.showModal()};
}
function noteEditor(tag,member,notes,apply){
 const note=input('Note for this player','textarea',member?.note||'');note.rows=5;note.maxLength=4000;
 const options=notes.map(r=>[r.id,[r.event_date,r.title,r.status].filter(Boolean).join(' · '),true]);
 if(member?.linkedNote&&!notes.some(r=>r.id===member.linkedNote))options.push([member.linkedNote,'Note unavailable']);
 const link=select([['','No linked note'],...options],member?.linkedNote,'Link leadership note');
 const dialog=modal(member?'Edit note':'Add tag',member?'Save note':'Add tag',()=>apply(note.value.trim(),link.value||null));
 dialog.main.append(badge(tag),raw('p',tag.description),field('Note for this player',note),field('Link leadership note',link),
  el('small','Only visible to authorized leaders on this profile. Excluded from reports.'));
 dialog.open();note.focus();
}

export async function mountPlayerTags(root,call,playerKey,notes,openNote){
 const host=box('tg tg-profile');root.append(host);
 const query=input('Search tags or folders','search'),filters=box('tg-filters');
 let data,folder='';
 async function write(tag,op,note,linkedNote){
  data=await request(call,op,{tagId:tag.id,revision:tag.revision,playerKey,note,linkedNote});
  if(!host.isConnected)return;
  draw();toast(host,op==='unassign'?'Tag removed':op==='save-note'?'Note saved':'Tag added');
  window.dispatchEvent(new Event('nova-tags-changed'));
 }
 function draw(){
  const mine=data.tags.filter(t=>t.members.length),assigned=box('tg-assigned'),available=box('tg-catalog');
  const selectFolder=select([['','All folders'],...folderOptions(data)],folder,'Folder');
  filters.replaceChildren(finder(query),selectFolder);
  const catalog=box('tg-catalog-side',box('tg-heading',recordIcon('tags'),el('h3','Add tag')),filters,available);
  const add=tool('Add tag',()=>{query.focus();catalog.scrollIntoView({block:'start'});},'plus','tg-primary tg-quick-add');
  host.replaceChildren(box('tg-profile-grid',box('tg-current',box('tg-heading',el('h3','Assigned tags'),el('span',mine.length,'tg-count'),add),assigned),catalog));
  if(!mine.length)assigned.append(empty('No tags assigned.'));
  for(const tag of mine){
   const member=tag.members[0],remove=btn('Remove',()=>{
    const dialog=modal('Remove tag','Remove',()=>write(tag,'unassign'),{danger:true});
    dialog.main.append(badge(tag),el('p','This will also remove the note for this player.'));
    if(member.note)dialog.main.append(raw('p',member.note,'tg-note'));
    dialog.open();
   },'tg-subtle');
   const edit=btn(member.note?'Edit note':'Add note',()=>noteEditor(tag,member,notes,(n,id)=>write(tag,'save-note',n,id)));
   const line=box('tg-assignment',box('tg-row',icon(tag),box('tg-grow',raw('small',pathOf(data,tag)),raw('h3',tag.name),
    raw('p',tag.description)),el('time',dateText(member.assignedAt))));
   decorate(line,tag);edit.prepend(recordIcon('edit'));
   if(member.note)line.append(box('tg-note',raw('p',member.note)));
   if(member.linkedNote){
    const target=notes.find(r=>String(r.id)===member.linkedNote);
    if(target){
     const jump=btn(null,()=>openNote(member.linkedNote),'tg-related');
     jump.append(recordIcon('hr'),el('span','Leadership note'),raw('strong',target.title),recordIcon('arrow'));line.append(jump);
    }else line.append(el('small','Note unavailable'));
   }
   line.append(box('tg-actions',edit,remove));assigned.append(line);
  }
  function filter(){
   const scope=folder?descendants(data.folders,folder):null;
   available.replaceChildren();
   for(const tag of data.tags){
    if(tag.members.length||!matches(data,tag,query.value)||(scope&&!scope.has(tag.folder)))continue;
    const add=btn(null,()=>noteEditor(tag,null,notes,(n,id)=>write(tag,'assign',n,id)),'tg-pick');
    add.append(icon(tag),box('tg-grow',raw('small',pathOf(data,tag)),raw('strong',tag.name),raw('small',tag.description)),recordIcon('plus'));
    available.append(add);
   }
   if(!available.childElementCount)available.append(empty(data.tags.length?'No more matching tags.':'Create a tag in Admin first.'));
  }
  selectFolder.onchange=()=>{folder=selectFolder.value;filter();};query.oninput=filter;filter();
 }
 async function load(){
  host.replaceChildren(empty('Loading…'));
  try{data=await request(call,'read',{playerKey});if(host.isConnected)draw();}
  catch{host.replaceChildren(empty('Tags unavailable. Check leadership access.'),btn('Try Again',load));}
 }
 await load();
}

export function tagReport(tags,selected=[],mode='any',search='',alliance=''){
 const people=new Map();
 for(const tag of tags)for(const member of tag.members){
  if(!people.has(member.key))people.set(member.key,{...member,tags:[]});
  people.get(member.key).tags.push(tag);
 }
 return [...people.values()].filter(p=>{
  if(alliance&&p.alliance!==alliance)return false;
  if(!norm([p.name,p.server,p.alliance].join(' ')).includes(norm(search)))return false;
  const match=id=>p.tags.some(t=>t.id===id);
  return !selected.length||(mode==='all'?selected.every(match):selected.some(match));
 }).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
}
export function tagCSV(rows,folders){
 const escape=value=>{
  const v=String(value??'');
  return '"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(v)?"'":'')+v.replaceAll('"','""')+'"';
 };
 const records=rows.map(p=>[p.name,p.alliance,p.server,p.rank,p.tags.map(t=>folderPath(folders,t.folder)+' / '+t.name).join(' | ')]);
 return [['Player name','Alliance','Server','Member Rank','Player tags'].map(tr),...records].map(r=>r.map(escape).join(',')).join('\r\n');
}
function download(rows,folders){
 const url=URL.createObjectURL(new Blob(['\ufeff',tagCSV(rows,folders)],{type:'text/csv;charset=utf-8'}));
 const link=el('a');link.href=url;link.download='player-tags-'+new Date().toISOString().slice(0,10)+'.csv';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function playersTable(rows,open,remove){
 if(!rows.length)return empty('No matching players.');
 const table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody();
 for(const label of ['Player name','Alliance','Server',remove?'Assigned':'Player tags']){
  const th=el('th',label);th.scope='col';head.append(th);
 }
 if(remove)head.append(el('th',''));
 for(const p of rows){
  const row=body.insertRow(),name=btn(null,()=>open({key:p.key,name:p.name,alliance:p.alliance,server:p.server}),'tg-link');
  const initial=raw('span',null,'tg-initial');
  showPlayerPortrait(initial,p);
  initial.setAttribute('aria-hidden','true');initial.dataset.index=(p.name||' ').codePointAt(0)%4;
  name.append(initial,raw('bdi',p.name||'—'));row.insertCell().append(name);
  const unit=row.insertCell();unit.append(raw('bdi',p.alliance||'—'));
  if(p.rank)unit.append(raw('span',p.rank,'tg-rank'));
  row.insertCell().append(raw('bdi',p.server?'#'+p.server:'—'));
  if(remove){
   row.insertCell().append(el('time',dateText(p.assignedAt)));
   row.insertCell().append(tool('Remove',()=>remove(p),'minus','tg-subtle tg-square',true));
  }else row.insertCell().append(box('tg-chips',...p.tags.map(badge)));
 }
 return box('tg-table',table);
}

// Each comparison uses unique players. A person can be counted in several tag
// selectors, but only once in the roster and each alliance/server/rank chart.
export function breakdown(rows,key){
 const counts=new Map();
 for(const row of rows){
  const value=row[key]||'—';counts.set(value,(counts.get(value)||0)+1);
 }
 return [...counts].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0])));
}
function report(host,data,open,state){
 const chosen=new Set((state.ids||[]).filter(id=>byId(data.tags,id))),search=input('Search players','search',state.search);

 const mode=select([['any','Any selected tag'],['all','All selected tags']],'any','Match');
 const all=tagReport(data.tags);
 function dimension(key,allLabel,label){
  const values=[...new Set(all.map(p=>p[key]).filter(Boolean))].sort();
  return select([['',allLabel],...values.map(g=>[g,g,true])],'',label);
 }
 const alliance=dimension('alliance','All alliances','Alliance'),rank=dimension('rank','Member Rank','Member Rank'),server=dimension('server','Server','Server');
 const table=box('tg-results'),count=el('h3'),summary=box('tg-bars'),query=input('Search tags or folders','search');
 let rows=[],chart=!!state.chart;
 mode.value=state.mode||'any';query.value=state.query||'';
 for(const [control,key] of [[alliance,'alliance'],[rank,'rank'],[server,'server']]){
  if([...control.options].some(o=>o.value===state[key]))control.value=state[key];
 }
 const csv=tool('Export CSV',()=>download(rows,data.folders),'download','tg-primary');
 const reset=btn('Reset',()=>{
  chosen.clear();query.value=search.value=alliance.value=server.value=rank.value='';mode.value='any';paint();
 });
 const views=box('tg-segments');
 const controls=[false,true].map(on=>{
  const button=tool(on?'Chart':'Table',()=>{chart=on;results();},on?'chart':'table');views.append(button);return button;
 });
 const heading=box('tg-heading tg-totals',count,views,csv);
 const toggle=tool('Filter by tag',()=>{
  sidebar.classList.toggle('tg-expanded');
  toggle.setAttribute('aria-expanded',String(sidebar.classList.contains('tg-expanded')));
 },'tags','tg-mobile-filters');
 toggle.append(recordIcon('chevron'));toggle.setAttribute('aria-expanded','false');
 const sidebar=box('tg-report-picks',box('tg-heading',el('h3','Filter by tag'),toggle,reset),finder(query),mode,summary);
 const filters=box('tg-filters tg-dimensions',finder(search),alliance,server,rank);
 const selected=box('tg-chips');
 host.replaceChildren(box('tg-report',sidebar,box('tg-report-data',heading,filters,selected,table)));
 function results(){
  controls.forEach((b,i)=>b.setAttribute('aria-pressed',String(Boolean(i)===chart)));
  rows=tagReport(data.tags,[...chosen],mode.value,search.value,alliance.value)
   .filter(p=>(!server.value||String(p.server)===server.value)&&(!rank.value||p.rank===rank.value));
  Object.assign(state,{ids:[...chosen],mode:mode.value,search:search.value,query:query.value,alliance:alliance.value,server:server.value,rank:rank.value,chart});
  csv.disabled=!rows.length;
  count.replaceChildren(el('b',rows.length),el('span','/ '+all.length),el('strong','Tagged players'));
  selected.replaceChildren();
  for(const id of chosen){
   const t=byId(data.tags,id);
   const chip=btn(null,()=>{chosen.delete(id);paint();},'tg-clear');chip.append(badge(t),recordIcon('close'));selected.append(chip);
  }
  if(!chart||!rows.length){table.replaceChildren(playersTable(rows,open));return;}
  const charts=box('tg-charts');
  // Ring and legend share the same counts, order and drill-down.
  const ring=box('tg-ring',el('b',rows.length),el('small','Tagged players'));
  const wheel=document.createElementNS('http://www.w3.org/2000/svg','svg');
  wheel.setAttribute('viewBox','0 0 100 100');wheel.setAttribute('aria-hidden','true');
  ring.append(wheel);
  const swatches=['teal','gold','violet','red','green','orange'];
  for(const [key,label,control] of [['alliance','Alliance',alliance],['rank','Member Rank',rank],['server','Server',server]]){
   const group=box('tg-chart',el('h3',label));
   let total=0;
   for(const [i,[value,n]] of breakdown(rows,key).entries()){
    const p=n/rows.length;
    const line=btn(null,()=>{control.value=value;chart=false;results();},'tg-column');
    const bar=el('i');bar.style.width=100*p+'%';line.disabled=value==='—';
    const color='var(--portal-desk-'+swatches[i%swatches.length]+')';
    if(key==='alliance'){
     const arc=document.createElementNS(wheel.namespaceURI,'circle');
     const size=p*100,start=total*100/rows.length;
     for(const [key,val] of Object.entries({cx:50,cy:50,r:43,fill:'none',stroke:color,'stroke-width':11,pathLength:100,
      'stroke-dasharray':(size-Math.min(size*.12,n===rows.length?0:.65))+' 100','stroke-dashoffset':-start,transform:'rotate(-90 50 50)'}))arc.setAttribute(key,val);
     const title=document.createElementNS(wheel.namespaceURI,'title');
     title.textContent=value+' · '+n+' ('+Math.round(p*100)+'%)';arc.append(title);
     arc.onclick=()=>line.click();
     line.onmouseenter=line.onfocus=()=>arc.classList.add('tg-hot');
     line.onmouseleave=line.onblur=()=>arc.classList.remove('tg-hot');
     wheel.append(arc);
     line.style.setProperty('--tag-color',color);total+=n;
    }
    line.append(raw('bdi',value),box('tg-track',bar),el('strong',n),el('small',Math.round(p*100)+'%'));
    group.append(line);
   }
   if(key==='alliance'){
    charts.append(box('tg-distribution',ring,group));
   }else charts.append(group);
  }
  table.replaceChildren(charts);
 }
 function paint(){
  const scroll=summary.scrollTop;summary.replaceChildren();
  const max=Math.max(1,...data.tags.map(t=>t.members.length));
  for(const t of data.tags){
   if(!matches(data,t,query.value))continue;
   const pick=btn(null,()=>{
    if(!chosen.delete(t.id))chosen.add(t.id);
    paint();[...summary.children].find(b=>b.dataset.id===t.id)?.focus({preventScroll:true});
   },'tg-bar');
   decorate(pick,t);pick.dataset.id=t.id;pick.setAttribute('aria-pressed',String(chosen.has(t.id)));
   const fill=el('i');fill.style.width=(100*t.members.length/max)+'%';
   pick.append(icon(t),box('tg-grow',raw('small',pathOf(data,t)),raw('bdi',t.name),box('tg-track',fill)),el('b',t.members.length),recordIcon('check'));
   summary.append(pick);
  }
  if(!summary.childElementCount)summary.append(empty('No matching tags.'));
  summary.scrollTop=scroll;results();
 }
 query.oninput=paint;search.oninput=mode.onchange=alliance.onchange=server.onchange=rank.onchange=results;paint();
}
async function uploadedIcon(file){
 if(!file||file.type!=='image/png'||file.size>512*1024)throw Error();
 const header=new DataView(await file.slice(0,24).arrayBuffer());
 const size=header.getUint32(16);
 if(header.getUint32(0)!==0x89504e47||![64,128,256].includes(size)||header.getUint32(20)!==size)throw Error();
 const image=await createImageBitmap(file);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
 canvas.getContext('2d').drawImage(image,0,0,64,64);image.close();
 // Retain only the outline of transparent artwork, including internal cutouts.
 const ctx=canvas.getContext('2d'),source=ctx.getImageData(0,0,64,64).data;
 const outline=ctx.createImageData(64,64);
 let ink=0,paper=0;
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  const offset=4*(y*64+x)+3;
  if(source[offset]<96){paper++;continue;}
  let edge=false;
  for(let dy=-2;dy<=2&&!edge;dy++)for(let dx=-2;dx<=2;dx++){
   if(dx*dx+dy*dy>5)continue;
   if(x+dx<0||x+dx>=64||y+dy<0||y+dy>=64||source[offset+4*(dy*64+dx)]<96){edge=true;break;}
  }
  if(edge){outline.data[offset]=source[offset];ink++;}
 }
 if(paper<200||ink<30)throw Error();
 ctx.putImageData(outline,0,0);
 const url=canvas.toDataURL('image/png');
 if(url.length>24000)throw Error();
 return url;
}
function tagForm(data,item,folder,write){
 const title=input('Tag name','text',item?.name),desc=input('Description','textarea',item?.description);
 title.required=true;title.maxLength=48;desc.rows=2;desc.maxLength=480;
 const parent=select(folderOptions(data),item?.folder||folder||data.folders[0].id,'Folder');
 const draft={icon:item?.icon||'500',tone:item?.tone||'#159b94',effect:item?.effect||'none'};
 const dialog=modal(item?'Edit tag':'New tag','Save tag',()=>write('save-tag',{
  tagId:item?.id,revision:item?.revision,name:title.value.trim(),description:desc.value.trim(),folderId:parent.value,...draft
 }));
 const preview=box('tg-preview'),palette=box('tg-palette'),grid=box('tg-icons');
 const swatch=input('Custom color','color',draft.tone),hex=input('Hex color','text',draft.tone);
 hex.maxLength=7;hex.pattern='#[a-fA-F0-9]{6}';hex.required=true;
 const effects=select([['none','No animation'],['glow','Glow'],['fade','Fade'],['shine','Shine']],draft.effect,'Animation');
 effects.onchange=()=>{draft.effect=effects.value;refresh();};
 function choose(color){draft.tone=hex.value=swatch.value=color;refresh();}
 swatch.oninput=()=>choose(swatch.value);
 hex.oninput=()=>{if(hex.validity.valid)choose(hex.value);};
 const search=input('Search icons','search'),groups=[...new Set(icons.map(i=>i[1]))];
 const group=select([['','All icons'],...groups.map(x=>[x,x])],'','Icon category');
 const upload=input('Upload PNG','file'),problem=el('small','','tg-error');
 upload.accept='image/png';upload.hidden=true;
 const browse=btn('Upload PNG',()=>upload.click());
 upload.onchange=async()=>{
  if(!upload.files.length)return;
  problem.textContent='';dialog.save.disabled=true;grid.inert=true;browse.disabled=true;
  try{draft.icon=await uploadedIcon(upload.files[0]);refresh();}
  catch{problem.textContent='Use a transparent PNG, 64, 128 or 256 px square, up to 512 KB.';}
  finally{dialog.save.disabled=false;grid.inert=false;browse.disabled=false;upload.value='';}
 };
 function refresh(){
  preview.replaceChildren(badge({...draft,name:title.value.trim()||tr('New tag')}));
  for(const b of palette.children){
   const active=b.dataset.tone===draft.tone;
   b.setAttribute('aria-pressed',String(active));b.tabIndex=active?0:-1;
  }
  if(!palette.querySelector('[tabindex="0"]'))palette.firstChild.tabIndex=0;
  for(const b of grid.children)b.setAttribute('aria-pressed',String(b.dataset.index===draft.icon));
 }
 for(const tone of colors){
  const b=btn(null,()=>choose(tone),'tg-swatch');b.dataset.tone=tone;decorate(b,{tone});
  b.setAttribute('aria-label',tone);b.title=tone;palette.append(b);
 }
 function filter(){
  grid.replaceChildren();
  [...icons.keys()].sort((a,b)=>(a+20)%520-(b+20)%520).forEach(i=>{
   const [name,category,keywords]=icons[i];
   if(group.value&&group.value!==category)return;
   if(!norm(keywords+' '+name.replaceAll('-',' ')+' '+category).includes(norm(search.value)))return;
   const b=btn(null,()=>{
    draft.icon=String(i);problem.textContent='';
    const prev=grid.querySelector('[tabindex="0"]');if(prev)prev.tabIndex=-1;
    b.tabIndex=0;refresh();
   });
   b.append(glyph(i));b.tabIndex=-1;b.title=name;b.setAttribute('aria-label',name);b.dataset.index=i;grid.append(b);
  });
  if(!grid.childElementCount)grid.append(empty('No matches'));
  const first=grid.querySelector('[data-index="'+draft.icon+'"]')||grid.querySelector('button');
  if(first)first.tabIndex=0;
  grid.scrollTop=0;refresh();
 }
 palette.onkeydown=grid.onkeydown=e=>{
  const items=[...e.currentTarget.querySelectorAll('button')],index=items.indexOf(e.target);
  const cols=getComputedStyle(e.currentTarget).gridTemplateColumns.split(' ').length;
  const delta={ArrowRight:1,ArrowLeft:-1,ArrowUp:-cols,ArrowDown:cols}[e.key];
  if(index===-1||!delta)return;
  e.preventDefault();const next=items[index+delta];
  if(next){e.target.tabIndex=-1;next.tabIndex=0;next.focus();}
 };
 search.oninput=group.onchange=filter;title.oninput=refresh;
 dialog.dlg.classList.add('tg-designer');
 const left=box('tg-design',field('Tag name',title),field('Folder',parent),field('Description',desc),el('strong','Tag color'),palette,box('tg-colors',swatch,hex));
 const right=box('tg-design',el('strong','Icon library'),box('tg-filters',finder(search),group),grid,box('tg-row',browse,upload,el('small','Transparent PNG · 64, 128 or 256 px · 512 KB')),problem);
 dialog.main.append(box('tg-demo',preview,field('Animation',effects)),box('tg-design-grid',left,right));
 filter();dialog.open();title.focus();
}

function addPlayers(call,tag,write){
 const chosen=new Map(),existing=new Set(tag.members.map(p=>p.key));
 const dialog=modal('Add players','Add players',()=>write('assign',{tagId:tag.id,revision:tag.revision,playerKeys:[...chosen.keys()]}));
 const query=input('Search by name or alias','search'),results=box('tg-picks'),selection=box('tg-chips');
 let serial=0,timer,players=[];
 function paint(){
  selection.replaceChildren();results.replaceChildren();
  dialog.save.disabled=!chosen.size;
  dialog.save.textContent=tr('Add players')+' · '+chosen.size;
  for(const p of chosen.values()){
   const remove=btn(null,()=>{chosen.delete(p.key);paint();});remove.append(raw('bdi',p.name),' ×');selection.append(remove);
  }
  for(const p of players){
   const row=btn(null,()=>{const y=results.scrollTop;if(!chosen.delete(p.key))chosen.set(p.key,p);paint();results.scrollTop=y;},'tg-pick');
   row.disabled=existing.has(p.key)||(!chosen.has(p.key)&&chosen.size===100);
   row.setAttribute('aria-pressed',String(chosen.has(p.key)));
   row.append(box('tg-grow',raw('strong',p.name),raw('small',[p.alliance,p.server].filter(Boolean).join(' · '))),
    el('span',existing.has(p.key)?'Assigned':chosen.has(p.key)?'✓':'＋'));
   results.append(row);
  }
  if(!players.length&&query.value.trim().length>=2)results.append(empty('No matching players.'));
 }
 query.onkeydown=e=>{if(e.key==='Enter')e.preventDefault();};
 query.oninput=()=>{
  clearTimeout(timer);const id=++serial,q=query.value.trim();players=[];results.replaceChildren();
  if(q.length<2)return;
  results.append(empty('Searching…'));
  timer=setTimeout(async()=>{
   try{
    const rows=await call({action:'player-search',query:q});
    if(id!==serial||!dialog.dlg.open)return;
    if(!Array.isArray(rows))throw Error();
    players=rows;paint();
   }catch{if(id===serial)results.replaceChildren(empty('Unable to search. Try again.'));}
  },200);
 };
 dialog.main.append(badge(tag),query,selection,results);paint();dialog.open();query.focus();
}

function actions(name,...items){
 const trigger=tool('Actions',null,'more','tg-square tg-more',true);
 trigger.setAttribute('aria-label',tr('Actions')+' · '+name);
 const menu=box('tg-menu',...items);
 menu.popover='auto';trigger.popoverTargetElement=menu;
 menu.ontoggle=()=>{
  if(!menu.matches(':popover-open'))return;
  const pos=trigger.getBoundingClientRect();
  menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,pos.right-menu.offsetWidth))+'px';
  menu.style.top=Math.max(8,pos.bottom+menu.offsetHeight+8<innerHeight?pos.bottom+4:pos.top-menu.offsetHeight-4)+'px';
 };
 menu.addEventListener('click',()=>{if(menu.isConnected)menu.hidePopover();},true);
 return box('tg-dropdown',trigger,menu);
}
function finder(search){
 return box('tg-finder',recordIcon('search'),search);
}
function createManager(host,call,open,reportOnly=false){
 let data,folder='',selected='',view=reportOnly?'report':'library',q='',requestId=0;
 const root=box('tg tg-manager');host.replaceChildren(root);
 async function load(){
  const id=++requestId;
  root.replaceChildren(empty('Loading…'));
  try{
   const result=await request(call);
   if(id!==requestId||!root.isConnected)return;
   if(!result.canManage&&!reportOnly)throw Error();
   data=result;render();
  }catch{if(id===requestId)root.replaceChildren(empty('Tags unavailable. Check leadership access.'),btn('Try Again',load));}
 }
 async function write(op,fields){
  const next=await request(call,op,fields);
  requestId++;data=next;
  if(op==='save-folder'){folder=next.folderId;q='';closed.delete(fields.parent);}
  if(op==='delete-folder')folder='';
  if(op==='save-tag'){selected=next.tagId;folder=fields.folderId;q='';}
  render();toast(root,'Changes saved');
 }
 function editFolder(item){
  const name=input('Folder name','text',item?.name);
  name.required=true;name.maxLength=64;
  const parent=select([['','Top level'],...folderOptions(data,item?.id)],item?item.parent:folder,'Parent folder');
  const dialog=modal(item?'Edit folder':'New folder','Save folder',()=>write('save-folder',{
   folderId:item?.id,revision:item?.revision,name:name.value.trim(),parent:parent.value||null
  }));
  dialog.main.append(field('Folder name',name),field('Parent folder',parent));dialog.open();name.focus();
 }
 function remove(item,isTag){
  const title=isTag?'Delete tag':'Delete folder';
  const dialog=modal(title,title,()=>write(isTag?'delete-tag':'delete-folder',
   {...(isTag?{tagId:item.id}:{folderId:item.id}),revision:item.revision}),{danger:true});
  dialog.main.append(raw('h3',item.name));
  if(isTag)dialog.main.append(el('strong',item.members.length+' '+tr('Assigned players')),el('p','This removes this tag and all its player notes. Player records are kept.'));
  dialog.open();
 }
 const closed=new Set();
 let reportState={};
 function library(host){
  if(!byId(data.folders,folder))folder='';
  const tree=box('tg-tree'),details=box('tg-details'),search=input('Search tags or folders','search',q);
  const rail=box('tg-rail',finder(search),tree,tool('New folder',()=>{folder='';editFolder();},'folder','tg-new-folder'));
  const browse=tool('Folders',()=>{
   rail.hidden=!rail.hidden;browse.setAttribute('aria-expanded',String(!rail.hidden));
   if(!rail.hidden)search.focus();
  },'folder','tg-browse');
  browse.append(recordIcon('chevron'));browse.setAttribute('aria-expanded','false');rail.hidden=true;
  host.append(box('tg-library',browse,rail,details));
  const foldersByParent=new Map();
  for(const f of data.folders){
   const id=f.parent||'';
   if(!foldersByParent.has(id))foldersByParent.set(id,[]);
   foldersByParent.get(id).push(f);
  }
  function branch(f,visible,depth){
   const nested=foldersByParent.get(f.id)||[],allTags=data.tags.filter(t=>t.folder===f.id);
   const list=box('tg-children');
   for(const child of nested){
    const node=branch(child,visible,depth+1);if(node)list.append(node);
   }
   for(const tag of allTags){
    if(!visible.has(tag.id))continue;
    const b=btn(null,()=>{
     selected=tag.id;folder=tag.folder;
     for(const row of tree.querySelectorAll('.tg-card'))row.setAttribute('aria-pressed',String(row===b));
     show(tag);rail.hidden=true;browse.setAttribute('aria-expanded','false');
     if(browse.offsetWidth)browse.focus();
    },'tg-card');
    decorate(b,tag);b.setAttribute('aria-pressed',String(selected===tag.id));
    b.append(icon(tag),raw('span',tag.name,'tg-grow'),el('b',tag.members.length));list.append(b);
   }
   if(q&&!list.childElementCount&&!norm(folderPath(data.folders,f.id)).includes(norm(q)))return;
   const toggle=btn(null,()=>{
    list.hidden=!list.hidden;
    if(list.hidden)closed.add(f.id);else closed.delete(f.id);
    toggle.setAttribute('aria-expanded',String(!list.hidden));
   },'tg-folder');
   toggle.append(recordIcon('chevron'),recordIcon('folder'),raw('span',f.name));
   list.hidden=!q&&closed.has(f.id);
   toggle.setAttribute('aria-expanded',String(!list.hidden));
   const del=tool('Delete folder',()=>remove(f,false),'trash','tg-subtle');
   del.disabled=!!(nested.length||allTags.length);
   const menu=actions(f.name,tool('New tag',()=>tagForm(data,null,f.id,write),'plus'),
    tool('New folder',()=>{folder=f.id;editFolder();},'folder'),tool('Edit folder',()=>editFolder(f),'edit'),del);
   if(del.disabled)menu.lastChild.append(el('small','Only empty folders can be deleted.'));
   return box('tg-branch'+(depth>=3?' tg-deep':''),box('tg-folder-line',toggle,menu),list);
  }
  function paint(){
   const visible=new Set(data.tags.filter(t=>matches(data,t,q)).map(t=>t.id));
   tree.replaceChildren();
   for(const f of foldersByParent.get('')||[]){
    const node=branch(f,visible,0);if(node)tree.append(node);
   }
   if(!tree.childElementCount&&q)tree.append(empty('No matching tags.'));
  }
  function show(tag){
   details.replaceChildren();
   if(!tag){details.append(empty('Create a tag to group players.'));rail.hidden=false;browse.setAttribute('aria-expanded','true');return;}
   const members=box('tg-members'),filter=input('Search players','search');
   const menu=actions(tag.name,tool('Edit tag',()=>tagForm(data,tag,folder,write),'edit'),
    tool('Delete tag',()=>remove(tag,true),'trash','tg-subtle'));
   const head=box('tg-tag-head',box('tg-emblem',icon(tag)),box('tg-grow',raw('small',pathOf(data,tag)),raw('h2',tag.name)),menu,raw('p',tag.description));
   decorate(head,tag);
   const assign=tool('Add players',()=>addPlayers(call,tag,write),'plus','tg-primary');
   function unassign(p){
    const dialog=modal('Remove tag','Remove',()=>write('unassign',{tagId:tag.id,revision:tag.revision,playerKeys:[p.key]}),{danger:true});
    dialog.main.append(raw('h3',p.name),badge(tag),el('p','This will also remove the note for this player.'));dialog.open();
   }
   const amount=el('span','','tg-count');
   const order=select([['default','Sort by'],['name','Player name'],['recent','Newest first'],['alliance','Alliance']],'default','Sort by');
   const collator=new Intl.Collator(document.documentElement.lang||'en',{numeric:true,sensitivity:'base'});
   function list(){
    const rows=tag.members.filter(m=>norm([m.name,m.server,m.alliance].join(' ')).includes(norm(filter.value)));
    if(order.value!=='default')rows.sort((a,b)=>{
     const score=order.value==='recent'?(Date.parse(b.assignedAt)||0)-(Date.parse(a.assignedAt)||0):
      order.value==='alliance'?collator.compare(a.alliance||'',b.alliance||''):0;
     return score||collator.compare(a.name||'',b.name||'');
    });
    amount.textContent=filter.value?rows.length+' / '+tag.members.length:String(rows.length);
    members.replaceChildren(playersTable(rows,open,unassign));
   }
   order.onchange=filter.oninput=list;list();
   const reportLink=tool('Report',()=>{view='report';render(tag.id);},'chart','tg-direct');
   details.append(head,box('tg-heading tg-assign',el('h3','Assigned players'),amount,reportLink,assign),
    box('tg-sort',finder(filter),order),members);
  }
  const first=byId(data.tags,selected)||data.tags.reduce((best,t)=>!best||best.members.length<t.members.length?t:best,null);
  selected=first?.id||'';
  for(let node=byId(data.folders,first?.folder);node;node=byId(data.folders,node.parent))closed.delete(node.id);
  search.oninput=()=>{q=search.value;paint();};
  paint();show(first);
 }
 function render(initial){
  const area=box('tg-area'),stats=box('tg-stats');
  for(const [name,value] of [['Folders',data.folders.length],['Tags',data.tags.length],['Tagged players',tagReport(data.tags).length]]){
   stats.append(box('tg-stat',el('strong',value),el('span',name)));
  }
  const title=box('tg-grow',el('h2',reportOnly?'Filter by tag':'Tag Manager'),stats);
  const tabs=box('tg-tabs');
  if(!reportOnly)for(const [key,name] of [['library','Tag library'],['report','Reports']]){
   const b=tool(name,()=>{view=key;render();},key==='library'?'tags':'chart');b.setAttribute('aria-pressed',String(key===view));tabs.append(b);
  }
  const head=box('tg-heading tg-title',title,tabs,tool('Refresh',load,'refresh','tg-refresh tg-square',true));
  if(!reportOnly){
   const badge=el('i',null,'ad-pin');badge.setAttribute('aria-hidden','true');head.prepend(badge);
  }
  if(!reportOnly&&view==='library'){
   const add=tool('New tag',()=>tagForm(data,null,folder,write),'plus','tg-primary');add.disabled=!data.folders.length;
   head.append(add);
  }
  root.replaceChildren(head,area);
  if(initial)reportState={ids:[initial]};
  if(view==='report')report(area,data,open,reportState);else library(area);
 }
 const refresh=()=>{if(root.isConnected)load();};
 window.addEventListener('nova-tags-changed',refresh);
 const dispose=()=>{requestId++;window.removeEventListener('nova-tags-changed',refresh);};
 load();return dispose;
}

export function mountTagManager(host,call,open){
 host.disposeTags?.();host.disposeTags=createManager(host,call,open);
}
export function openTagReport(call,open){
 const dialog=modal('Reports',null,null,{wide:true});
 dialog.open();
 const dispose=createManager(dialog.main,call,open,true);
 dialog.dlg.addEventListener('close',dispose,{once:true});
}
