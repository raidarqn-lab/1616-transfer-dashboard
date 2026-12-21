// The public module contains the viewer only. The Hub authorizes each document read.
const template = `<style>
:host{display:block;min-width:0;container-type:inline-size;--legend-offset:72px;scroll-margin-top:var(--legend-offset);--ink:var(--portal-text);--muted:var(--portal-muted);--key:var(--portal-accent);--line:var(--portal-border);--green:var(--portal-accent);--wash:var(--portal-surface);--mono:ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace}
*{box-sizing:border-box}
:host{margin:0;background:var(--wash);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.content,.wrap{width:100%;margin:auto}
.tabs,.flex,.actions,.search,.bar,.toolbar,.tag,summary,.opts{display:flex;align-items:center}
.flex,.bar{justify-content:space-between;gap:12px}
.tabs{border-bottom:1px solid var(--line)}
.wrap h2{font-size:clamp(22px,3cqw,32px);font-weight:650;letter-spacing:-.038em;margin:0 0 3px;line-height:1.22}
.intro{color:var(--portal-muted);font-size:16px;margin:5px 0 21px}
button,select,input{font:inherit;color:inherit}
button,select,summary{cursor:pointer}
button{background:none;border:none;padding:0}
button:hover{color:var(--green)}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid var(--portal-accent);outline-offset:2px}
.tabs{gap:30px}
.tabs button{color:var(--portal-muted);font-weight:600;font-size:15px;border-bottom:3px solid transparent;padding:10px 1px 12px}
.tabs button[aria-pressed=true],.tabs button:hover{border-color:var(--portal-accent);color:var(--key)}
.tabs span{font-size:12px;margin-left:6px;color:var(--portal-accent);font-variant-numeric:tabular-nums}

.toolbar{gap:10px;margin:22px 0 12px;flex-wrap:wrap}
.search{min-width:300px;background:var(--portal-input);flex:1;gap:9px;border:1px solid var(--portal-control-border);padding:0 14px;border-radius:8px;height:47px}
.search:focus-within{border-color:var(--green);box-shadow:0 0 0 2px var(--portal-selected)}
.search svg{width:19px;stroke:var(--portal-muted);fill:none;flex-shrink:0}
.search input{font-size:16px;width:100%;min-width:0;border:0;outline:none;background:none;color:var(--portal-text)}
.search input:focus-visible{outline:none}
select{height:47px;background:var(--portal-input);border:1px solid var(--portal-control-border);padding:0 9px;border-radius:8px;font-size:14px;max-width:220px}
.actions{gap:7px;flex-wrap:wrap;color:var(--muted);font-size:13px}
.actions button,.chip{border:1px solid var(--portal-border);background:var(--portal-input);border-radius:18px;padding:3px 11px;font-size:13px}
.actions button:hover,.chip:hover{background:var(--portal-selected);border-color:var(--portal-accent)}
.actions span{margin-right:3px}
.bar{margin:21px 0 10px;font-size:14px;color:var(--muted);flex-wrap:wrap}
.opts{gap:18px;flex-wrap:wrap}
.link{color:var(--key);font-weight:600;font-size:14px}
.link:hover{text-decoration:underline}
.bar strong{color:var(--ink)}
.bar select{border:none;background:transparent;color:var(--muted);height:28px;padding:0 3px}
.table{background:var(--portal-input);border:1px solid var(--portal-border);border-radius:10px}
.grid{display:grid;grid-template-columns:21% 27% 20% 29% 3%;gap:0;align-items:start}
.grid.codes{grid-template-columns:19% 26% 25% 27% 3%}
.heads{background:var(--portal-raised);position:sticky;z-index:2;top:var(--legend-offset);text-transform:uppercase;font-size:11px;letter-spacing:.09em;font-weight:700;color:var(--portal-muted);padding:12px 18px;border-radius:10px 10px 0 0}
.cell{min-width:0;overflow-wrap:anywhere;padding-right:18px}
details{border-top:1px solid var(--line)}
summary{list-style:none;padding:16px 18px;cursor:pointer}
summary::-webkit-details-marker{display:none}
summary:hover{background:var(--portal-raised)}
details[open] summary{background:var(--portal-selected)}
details[open]{box-shadow:inset 3px 0 var(--portal-accent)}
details[open] summary{border-left:3px solid var(--green);padding-left:15px}
code,.mono{font-family:var(--mono);font-size:13px;overflow-wrap:anywhere}
code.key{color:var(--key);font-weight:650;font-size:15px;letter-spacing:-.02em}
.heading{font-weight:620;line-height:1.4}
.sub{display:block;color:var(--muted);font-size:13px;line-height:1.48;margin-top:4px}
.dim{color:var(--muted)}
.context{font-family:var(--mono);font-size:12px}
.tick{font:21px/1.25 var(--mono);text-align:right;color:var(--portal-muted)}
details[open] .tick{transform:rotate(180deg);text-align:left}
.pill{display:inline-block;color:var(--portal-success);background:var(--portal-success-surface);border-radius:4px;font-size:11.5px;font-weight:600;padding:2px 7px;margin-top:6px}
.Observed{color:var(--portal-accent);background:var(--portal-raised)}
.Likely{background:var(--portal-warning-surface);color:var(--portal-warning)}
.Unresolved{background:var(--portal-danger-surface);color:var(--portal-danger)}
.route{color:var(--portal-muted);font-size:12px}
.more{background:var(--portal-surface);padding:15px 20px 18px;border-left:3px solid var(--green);overflow-wrap:anywhere}
.more p{margin:0 0 12px;max-width:100ch}
.more .path{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
.more dl{display:grid;grid-template-columns:1.2fr 1.25fr 2fr;gap:15px;margin:14px 0 0}
.more dt,.kicker{font-weight:650;letter-spacing:.085em;color:var(--portal-muted);font-size:11px;text-transform:uppercase;margin-bottom:4px}
.more dd{margin:0;font-size:13px;color:var(--portal-text)}
.more .link{font-size:13px}
.end{text-align:center;padding:20px}
.end button{padding:10px 22px;background:var(--portal-primary);border-radius:8px;color:var(--portal-on-primary);font-weight:600}
.end button:hover{filter:brightness(1.12)}
footer{padding:14px 0 35px;border-top:1px solid var(--line);margin:18px 0 0;color:var(--muted);font-size:13px}
.sources{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:24px 0}
.panel{background:var(--portal-input);padding:22px 24px;border:1px solid var(--line);border-radius:10px;min-width:0;overflow-wrap:anywhere}
.panel h2{font-size:20px;line-height:1.25;letter-spacing:-.02em;margin:0 0 12px}
.panel p{margin:10px 0}
.panel ul{padding-left:18px;margin:0}
.panel li{margin-bottom:7px}
.panel table{border-collapse:collapse;width:100%;font-size:13px}
.panel td,.panel th{padding:6px 4px;text-align:left;border-bottom:1px solid var(--line)}
.panel td:nth-last-child(-n+2),.panel th:nth-last-child(-n+2){text-align:right}
.panel th{color:var(--muted)}
.empty{padding:32px;text-align:center}
.empty h2{margin:0 0 5px;font-size:19px}
#notice{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);padding:8px 17px;background:var(--portal-primary);color:var(--portal-on-primary);border-radius:7px;z-index:10}
#notice:empty,[hidden]{display:none!important}
.hint{font-size:12px;color:var(--muted)}
.mobilelabel{display:none}

@container(max-width:950px){.toolbar{display:grid;grid-template-columns:repeat(3,1fr)}
.search{grid-column:1/-1;min-width:0}
.toolbar select{width:100%;max-width:none}
.cell{padding-right:10px}
.grid{grid-template-columns:21% 26% 19% 30% 4%}
.intro{font-size:14px}
.sources{grid-template-columns:1fr}
}

@container(max-width:700px){.content,.wrap{width:100%}
.tabs{gap:20px}
.tabs span{margin-left:3px}
.bar{margin:14px 0 9px;gap:8px}
.opts{gap:11px}
.toolbar{margin:14px 0 10px;gap:6px}
.toolbar select{padding:0 3px;font-size:12px;height:38px}
.heads{display:none}
.grid,.grid.codes{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) 20px;gap:9px 7px}
.grid>.cell:nth-child(1),.grid>.cell:nth-child(2){grid-column:1/3}
.grid>.cell:nth-child(3){grid-column:1/2;grid-row:3}
.grid>.cell:nth-child(4){grid-column:2/4;grid-row:3}
.tick{grid-column:3;grid-row:1}
.mobilelabel{display:block;text-transform:uppercase;font-size:10px;color:var(--muted);letter-spacing:.08em;font-weight:600}
.cell{padding-right:3px}
.more dl{grid-template-columns:1fr;gap:10px}
.table{overflow:hidden}
.panel{padding:17px}
.actions button{font-size:12px;padding:3px 9px}
.actions{gap:5px}
.intro{margin-bottom:10px}
.sub{margin-top:3px}
.pill{margin:4px 0 0}
.more{padding:14px}
code,.mono{font-size:12px}
summary{padding:13px 14px}
details[open] summary{padding-left:11px}
.bar select,.bar .link,.bar{font-size:13px}
.panel td{padding:6px 2px}
}

.alphabet{margin:23px 0}
.alphabet>p{margin:0 0 18px;color:var(--muted)}
.alphabet h2{font-size:18px;color:var(--key);margin:16px 0 6px}
.alphabet .letters{position:sticky;top:var(--legend-offset);z-index:2;background:var(--wash);padding:10px 0;display:flex;flex-wrap:wrap;gap:6px;border-bottom:1px solid var(--line)}
.letters button{border:1px solid var(--portal-border);border-radius:6px;background:var(--portal-input);width:32px;height:32px;font-weight:600;color:var(--key)}
.indexList{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,325px),1fr));gap:8px}
.entry{display:block;padding:13px 15px;border-radius:8px;text-align:left;background:var(--portal-input);border:1px solid var(--line);overflow-wrap:anywhere}
.entry:hover,.letters button:hover{border-color:var(--green);background:var(--portal-selected)}
.entry small{font-size:12px;color:var(--muted);white-space:nowrap}
.entry .sub{font-size:14px;color:var(--portal-text)}
.entry .flex{flex-wrap:wrap;gap:5px}
.entry code{max-width:100%}
.link[disabled]{opacity:.55;cursor:default}

@container(max-width:450px){.tabs{gap:15px}
.tabs button{font-size:14px}
.tabs span{font-size:11px;margin-left:1px}
.bar .opts{gap:9px}
.actions button{padding:4px 8px}
.toolbar select{padding:0 1px}
.tabs{justify-content:space-between}
.tabs button{white-space:nowrap}
.tabs{gap:3px}
.grid .cell:nth-child(3){padding-right:0}
}
@container(max-width:400px){.tabs span{display:none}.toolbar{grid-template-columns:1fr 1fr}.toolbar select{min-width:0}.toolbar #area{grid-column:1/-1}.search{padding:0 7px}.search input{font-size:14px}.panel table{table-layout:fixed}.panel td,.panel th{overflow-wrap:anywhere}}
@media(max-width:700px){:host{--legend-offset:110px}}
</style>
<header><div class="wrap">
<h2>LW Fields Legend</h2><p class="intro" id="intro"></p>
<nav class="tabs" aria-label="Sections"><button id="fields">Fields <span></span></button><button id="alpha">A–Z</button><button id="codes">Codes <span></span></button><button id="sources">Sources</button></nav>
</div></header>
<div class="content"><section id="browse"><div class="toolbar">
<label class="search"><svg viewBox="0 0 24 24" aria-hidden="true" stroke-width="2"><circle cx="10" cy="10" r="7.25"/><path d="m15.5 15.5 6 6"/></svg><input type="search" id="q" aria-label="Search the legend" placeholder="Search by field, meaning or Supabase name" autocomplete="off" spellcheck="false"></label>
<select id="area" aria-label="Topic"></select><select id="route" aria-label="Where the field goes"></select><select id="conf" aria-label="Confidence"></select></div>
<div class="actions" id="chips"></div>
<div class="bar"><div id="result" role="status"></div><div class="opts"><select id="sort" aria-label="Sort results"></select><button class="link" id="clear">Reset</button><button class="link" id="export">Export CSV ↓</button></div></div>
<div class="table"><div class="heads" id="heads"></div><div id="list"></div></div><div class="end" id="end"></div>
</section><section class="alphabet" id="alphabet" hidden></section><section class="sources" id="scope" hidden></section>
<footer id="footer"></footer></div><div id="notice" role="status"></div>`;

export function mountLegend(host,D){
 if(!Array.isArray(D?.fields)||!Array.isArray(D.codes)||!D.meta||!Array.isArray(D.sources))throw Error('Missing reference');
 host.setAttribute('translate','no');host.dir='ltr';host.lang='en';
 const root=host.attachShadow({mode:'open'});
 root.innerHTML=template;
 const el=id=>root.getElementById(id),m=D.meta;
const esc=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>n.toLocaleString('en-US'),opt=(s,t)=>'<option value="'+esc(s)+'">'+esc(t)+'</option>',chip=(q)=>'<button data-search="'+esc(q)+'">'+esc(q)+'</button>';
const pill=v=>'<span class="pill '+esc(v)+'">'+esc(v)+'</span>';
const norm=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const team=D.suggestions;
let initialized=false;
const state={fields:{},codes:{}};let mode='fields',hits=[],limit=32,timer;
el('intro').textContent=fmt(m.unique)+' game field names across '+fmt(m.contexts)+' uses. Look up a stat, see its exact spelling and follow it into Scout and Supabase.';
el('fields').querySelector('span').textContent=m.unique;el('codes').querySelector('span').textContent=m.codes;
el('footer').innerHTML='Scout '+esc(m.version)+' &nbsp;·&nbsp; Config snapshot '+esc(m.inspected.slice(0,10))+' &nbsp;·&nbsp; Supabase paths come from local SQL. <button class="link" id="help">How to read the evidence</button>';
const ix={};
for(const section of ['fields','codes'])ix[section]=D[section].map((r,i)=>{
 let key=section==='fields'?r.field:r.code;
 let first=norm(key),second=norm(r.meaning),third=norm((r.scout||'')+' '+(r.storage||'')),text=[key,r.field,r.area,r.context,r.path,r.meaning,r.keywords,r.scout,r.storage,r.route,r.notes,r.group,r.source,r.datatype,r.reference,r.occurrences].map(norm);
 return {r,i,first,second,third,text};
});
function query(section,q,filter){
 let words=q.toLowerCase().trim().split(/\s+/).map(norm).filter(Boolean),all=norm(q);
 let exact=section==='fields'&&/^"[^"]+"$/.test(q);
 let rows=ix[section].filter(x=>{
  if(exact&&x.r.field!==q.slice(1,-1))return false;

  const r=x.r;
  if(filter&&((el('area').value&&el('area').value!==(r.area||r.group))||(section==='fields'&&el('route').value&&el('route').value!==r.route)||(el('conf').value&&el('conf').value!==r.confidence)))return false;
  if(section==='codes'&&/^-?\d+$/.test(q))return x.r.code.split(' / ').includes(q)||x.r.notes.endsWith('key '+q);
  return !all||words.every(w=>x.text.some(t=>t.includes(w)))||x.first===all;
 });
 let sort=filter?el('sort').value:'';
 const relevance=x=>{
  const boost=section==='fields'?(x.r.route==='Supabase'?0:x.r.route==='Train import'?1:x.r.route==='Check only'?3:2):0;
  const primary=x.first===all?0:section==='fields'&&norm(x.r.scout)===all?1:x.second===all?2:x.second.includes(all)?3:
    x.first.startsWith(all)?4:x.first.includes(all)?5:x.third.includes(all)?6:words.every(w=>x.second.includes(w))?7:8;
  return primary*10+boost;
 };
 if(sort==='az')rows.sort((a,b)=>a.first.localeCompare(b.first,'en',{numeric:true})||a.i-b.i);
 else if(sort==='area')rows.sort((a,b)=>(a.r.area||a.r.group).localeCompare(b.r.area||b.r.group)||a.i-b.i);
 else if(all)rows.sort((a,b)=>relevance(a)-relevance(b)||a.i-b.i);
 return rows;
}
function choose(id,label,items){el(id).innerHTML=opt('',label)+[...new Set(items)].sort().map(s=>opt(s,s)).join('')}
function openMode(next,term){
 if(mode==='fields'||mode==='codes'){for(let id of ['q','area','route','conf','sort'])state[mode][id]=el(id).value}
 mode=next;
 for(let v of ['fields','alpha','codes','sources'])el(v).setAttribute('aria-pressed',String(mode===v));
 el('scope').hidden=mode!=='sources';el('alphabet').hidden=mode!=='alpha';el('browse').hidden=mode==='sources'||mode==='alpha';if(initialized)host.scrollIntoView({block:'start'});
 if(mode==='sources'||mode==='alpha')return;
 let fields=mode==='fields',bag=D[mode],s=term!==undefined?{q:term}:state[mode];
 choose('area',fields?'All topics':'All code groups',bag.map(r=>r.area||r.group));
 choose('route','Destination',D.fields.map(r=>r.route));el('route').hidden=!fields;
 choose('conf','Confidence',bag.map(r=>r.confidence));
 el('sort').innerHTML=opt('','Best match')+opt('az',fields?'Field A–Z':'Code order')+opt('area','Group by topic');
 for(const id of ['q','area','route','conf','sort'])el(id).value=s[id]||'';
 el('q').placeholder=fields?'Search by field, meaning or Supabase name':'Search by number, label or field name';
 el('chips').innerHTML='<span>Try</span>'+team[mode].map(chip).join('');
 let heads=fields?['Game field','Meaning & context','Scout field','Supabase path']:['Code','Meaning','Field','Evidence'];
 el('heads').innerHTML='<div class="grid '+mode+'">'+heads.map(h=>'<div>'+h+'</div>').join('')+'</div>';
 search();
}
function search(){
 limit=32;
 let q=el('q').value.trim(),fields=mode==='fields',other=fields?'codes':'fields';
 hits=query(mode,q,true);
 const others=q?query(other,q.replaceAll('"',''),false).length:0;
 let result='<strong>'+fmt(hits.length)+'</strong> '+(fields?(hits.length===1?'use':'uses')+' of '+fmt(new Set(hits.map(x=>x.r.field)).size)+(new Set(hits.map(x=>x.r.field)).size===1?' field name':' field names'):(hits.length===1?'code':'codes'));
 if(others)result+=' &nbsp;·&nbsp; <button class="link" id="other">'+others+' '+(others===1?other.slice(0,-1):other)+' →</button>';
 else if(!q)result+=' &nbsp;·&nbsp; Select a row for details';
 if(fields&&q&&!q.includes('"')&&hits.some(x=>x.first===norm(q))&&hits.some(x=>x.first!==norm(q)))result+=' &nbsp;·&nbsp; <button class="link" id="justkey">Exact key only</button>';
 el('result').innerHTML=result;
 if(el('justkey'))el('justkey').onclick=()=>{const match=hits.find(x=>x.r.field===q)||hits.find(x=>x.first===norm(q));el('q').value='"'+match.r.field+'"';search()};
 if(el('other'))el('other').onclick=()=>openMode(other,q.replaceAll('"',''));
 el('export').disabled=hits.length===0;
 el('list').innerHTML='';
 draw(0);
}
function row({r,i}){
 let f=mode==='fields',label=f?r.field:r.code,cat=f?r.area:r.group,ctx=f?r.context:r.field;
 let sub=f?'<span class="sub context">'+esc(ctx)+'</span>':'';
 let scol=f?(r.scout?'<code>'+esc(r.scout)+'</code>':'<span class="dim">—</span>'):'<code>'+esc(r.field)+'</code>';
 let dcol=f?(r.storage?'<code>'+esc(r.storage)+'</code>':'')+(r.route==='Supabase'?'':'<div class="route">'+esc(r.route)+'</div>'):'<span class="dim">'+esc(r.notes)+'</span>';
 return '<details data-item="'+i+'"><summary class="grid '+mode+'"><div class="cell"><code class="key">'+esc(label)+'</code><span class="sub">'+esc(cat)+'</span></div><div class="cell"><div class="heading">'+esc(r.meaning)+'</div>'+sub+pill(r.confidence)+'</div><div class="cell"><span class="mobilelabel">'+(f?'Scout field':'Field')+'</span>'+scol+'</div><div class="cell"><span class="mobilelabel">'+(f?'Supabase':'Evidence')+'</span>'+dcol+'</div><div class="tick" aria-hidden="true">⌄</div></summary></details>';
}
function expand(d){
 if(!d.open||d.querySelector('.more'))return;
 let r=D[mode][Number(d.dataset.item)],f=mode==='fields';
 let items=f?[['Evidence',r.source+(r.occurrences?' · '+r.occurrences:'')],['Data type & destination',(r.datatype||'Unknown')+' · '+r.route],['Source files',r.reference]]:[['Code group',r.group],['Confidence',r.confidence],['Source files',r.reference]];
 let html='<div class="more">'+(r.notes&&f?'<p>'+esc(r.notes)+'</p>':'')+'<div class="path"><span class="kicker">'+(f?'Game path':'Identifier')+'</span><code>'+esc(r.path||r.field)+'</code><button class="link" data-copy="field">Copy key</button>'+(f?'<button class="link" data-copy="path">Copy path</button>':'<button class="link" data-copy="code">Copy code</button>')+'</div><dl>'+items.map(p=>'<div><dt>'+esc(p[0])+'</dt><dd>'+esc(p[1])+'</dd></div>').join('')+'</dl></div>';
 d.insertAdjacentHTML('beforeend',html);
}
function draw(from){
 const list=el('list');
 if(!hits.length){list.innerHTML='<div class="empty"><h2>No matches here</h2>Try a shorter word or reset the filters.</div>'}
 else list.insertAdjacentHTML('beforeend',hits.slice(from,limit).map(row).join(''));
 el('end').innerHTML=hits.length>limit?'<button id="more">Show '+Math.min(50,hits.length-limit)+' more</button><div class="hint">Showing '+limit+' of '+hits.length+'</div>':hits.length?'<button id="top">Back to top ↑</button>':'';
 if(el('more'))el('more').onclick=()=>{let start=limit;limit+=50;draw(start)};
 if(el('top'))el('top').onclick=()=>host.scrollIntoView({block:'start'});
}
function notify(text){clearTimeout(timer);el('notice').textContent=text;timer=setTimeout(()=>el('notice').textContent='',2200)}
el('list').addEventListener('toggle',e=>{if(e.target.tagName==='DETAILS')expand(e.target)},true);
el('list').addEventListener('click',async e=>{
 let k=e.target.dataset.copy;if(!k)return;
 let value=D[mode][Number(e.target.closest('details').dataset.item)][k];
 try{await navigator.clipboard.writeText(value);notify('Copied '+value)}
 catch{const tmp=document.createElement('textarea');tmp.value=value;root.appendChild(tmp);tmp.select();let ok=document.execCommand('copy');tmp.remove();notify(ok?'Copied '+value:'Select the text to copy it')}
});
function download(){
 const headers=Object.keys(hits[0].r).filter(k=>k!=='keywords'),csv=rows=>rows.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',');
 let data=[csv(headers),...hits.map(x=>csv(headers.map(k=>x.r[k])))].join('\r\n');
 let link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\ufeff'+data],{type:'text/csv;charset=utf-8'}));link.download='Nova-'+mode+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
for(const id of ['fields','alpha','codes','sources'])el(id).onclick=()=>openMode(id);
el('help').onclick=()=>openMode('sources');el('clear').onclick=()=>{openMode(mode,'');el('q').focus()};
el('chips').onclick=e=>{if(e.target.dataset.search)openMode(mode,e.target.dataset.search)};
el('export').onclick=download;
el('q').oninput=search;
for(const id of ['area','conf','route','sort'])el(id).onchange=search;

const names=[...new Set(D.fields.map(r=>r.field))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
const letters=[...new Set(names.map(k=>k[0].toUpperCase()))];
function keyCard(k){
 const u=D.fields.filter(v=>v.field===k),m=[...new Set(u.map(x=>x.meaning))],c=[...new Set(u.map(x=>x.confidence))];
 return '<button class="entry" data-key="'+esc(k)+'"><div class="flex"><code class="key">'+esc(k)+'</code><small>'+u.length+(u.length===1?' use':' uses')+'</small></div><span class="sub">'+esc(m.slice(0,2).join(' · '))+(m.length>2?' …':'')+'</span>'+pill(c.length===1?c[0]:'Varies by use')+'</button>'
}
el('alphabet').innerHTML='<p>One entry per game field. Choose a name to see every use and its source.</p><div class="letters">'+letters.map(c=>'<button data-letter="'+esc(c)+'">'+esc(c)+'</button>').join('')+'</div>'+letters.map(c=>'<h2 id="letter'+esc(c)+'">'+esc(c)+'</h2><div class="indexList">'+names.filter(k=>k[0].toUpperCase()===c).map(keyCard).join('')+'</div>').join('');
el('alphabet').onclick=e=>{
 let b=e.target.closest('button');if(!b)return;
 if(b.dataset.letter){window.scrollTo(0,el('letter'+b.dataset.letter).getBoundingClientRect().top+window.scrollY-root.querySelector('.letters').offsetHeight-parseInt(getComputedStyle(host).scrollMarginTop,10)-6)}
 else if(b.dataset.key)openMode('fields','"'+b.dataset.key+'"');
};

// Source notes are text with optional inline code, never markup from storage.
const note=line=>line.split("~").map((part,i)=>i%2?"<code>"+esc(part)+"</code>":esc(part)).join("");
el('scope').innerHTML=D.sources.map(({title,lines})=>
 '<article class="panel"><h2>'+esc(title)+'</h2>'+lines.map(line=>'<p>'+note(line)+'</p>').join('')+'</article>'
).join('');
if(m.boardcounts?.length)el('scope').lastElementChild.insertAdjacentHTML('beforeend',
 '<table><thead><tr><th>Period</th><th>Metric</th><th>Files</th><th>Receipts</th></tr></thead><tbody>'+
 m.boardcounts.map(b=>'<tr><td>'+esc(b.period)+'</td><td><code>'+esc(b.metric)+'</code></td><td>'+esc(b.files)+'</td><td>'+esc(b.receipts)+'</td></tr>').join('')+'</tbody></table>');
openMode('fields','');
initialized=true;
}
