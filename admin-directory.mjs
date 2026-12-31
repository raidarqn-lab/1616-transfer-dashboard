// Presentation shared by the two Admin directories. No account records or
// credential-bearing dialogs are persisted here.
const symbols={
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
 refresh:'M20 9a8.5 8.5 0 0 0-15-3L2 10m0-6v6h6m-4 5a8.5 8.5 0 0 0 15 3l3-4m0 6v-6h-6',
 table:'M3 4h18v16H3ZM3 9h18M3 14h18M10 9v11',
 directory:'M3 4h18v16H3ZM10 4v16m-4-12h1m-1 4h1m-1 4h1m7-8h4m-4 4h4',
 cards:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 profile:'M14 3h7v7m0-7L10 14m0-9H4v15h15v-6',
 active:'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 4 5v1m0-11 2 2 4-5',
 revoked:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0Zm3-6 12 12',
 transfer:'M3 7h18l-4-4m4 14H3l4-4m-4 4 4 4M21 7l-4 4',
 admin:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8 12l3 3 5-6',
 review:'M3 10a7 7 0 1 0 14 0 7 7 0 0 0-14 0Zm12 5 6 6M10 6v4m0 3v.1',
 all:'M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M17 4q6 3 0 7m1 3q4 1 4 6',
 temporary:'M14 12a5 5 0 1 0-3-3L3 17v4h4v-3h3v-2l4-4Zm3-6h.01',
 needs:'M13 9a5 5 0 1 0 5-5 5 5 0 0 0-5 5Zm1 3L4 22l-2-2 1-4 2 1 1-3 2 1 5-5',
 pending:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0ZM12 6v6l4 2',
 submitted:'M8 4H5v17h14V4h-3M8 2h8v5H8ZM8 13l3 3 5-5',
 edit:'M4 16 16 4l4 4L8 20H4zM13 7l4 4M13 20h7'
};
export const glyph=key=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+symbols[key]+'"/></svg>';
export const locale=()=>document.documentElement.lang||'en';
export const translate=text=>window.NovaHubI18n?.t(text)||text;
export function node(tag,text,style){
 const element=document.createElement(tag);
 if(text!=null)element.textContent=text;
 if(style)element.className=style;
 return element;
}
export function literal(text,style){
 const element=node('bdi',text,style);
 element.translate=false;
 return element;
}
// Initials remain only until a permitted portrait finishes loading.
export function monogram(host,name){
 const text=String(name||'').trim();
 if(!text)return;
 const parts=text.split(/\s+/u);
 host.replaceChildren(literal([parts[0],...(parts.length>1?[parts.at(-1)]:[])].map(part=>Array.from(part)[0]).join('').toUpperCase(),'ad-monogram'));
}
export function button(label,onClick,style){
 const element=node('button',label,style);
 element.type='button';
 element.onclick=onClick;
 return element;
}

// Only static labels and icon keys are passed to these markup helpers.
export function banner(title,actions,extra=''){
 return '<header class="hub-directory-banner '+extra+'"><div class="hub-directory-heading"><i class="ad-pin" aria-hidden="true"></i><h1>'+title+'</h1></div>'+
  '<div class="ad-actions">'+actions+'</div></header>';
}
export function counterStrip(options,label){
 return '<div class="ad-counts" role="group" aria-label="'+label+'">'+options.map(([key,name])=>
  '<button type="button" data-filter="'+key+'">'+glyph(key==='disabled'?'revoked':key)+'<span>'+name+'</span><strong>—</strong></button>'
 ).join('')+'</div>';
}
export function updateCounters(buttons,key,count){
 for(const btn of buttons){
  btn.setAttribute('aria-pressed',String(key===btn.dataset.filter));
  btn.querySelector('strong').textContent=count(btn.dataset.filter).toLocaleString(locale());
 }
}
export function controls({placeholder,searchId,sorts,views,refreshId}){
 return '<div class="ad-tools"><label class="ad-search">'+glyph('search')+
  '<input type="search" id="'+searchId+'" autocomplete="off" aria-label="'+placeholder+'" placeholder="'+placeholder+'"></label>'+
  '<select class="ad-sort" aria-label="Sort by">'+sorts.map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join('')+'</select>'+
  '<div role="group" aria-label="View" class="ad-views">'+views.map(([key,label],i)=>
   '<button type="button" aria-pressed="'+(i===0)+'" data-ad-view="'+key+'" title="'+label+'" aria-label="'+label+'">'+glyph(key)+'<span>'+label+'</span></button>'
  ).join('')+'</div><button type="button" id="'+refreshId+'" aria-label="Refresh" title="Refresh">'+glyph('refresh')+'</button>'+
  '<button type="button" class="ad-export" disabled>'+glyph('export')+'<span>Export</span></button></div>';
}
export function setView(panel,mode){
 panel.dataset.view=mode;
 for(const btn of panel.querySelectorAll('[data-ad-view]'))btn.setAttribute('aria-pressed',String(btn.dataset.adView===mode));
}
export function reportButton(panel,getReport){
 const trigger=panel.querySelector('.ad-export');
 trigger.onclick=async()=>{
  const report=getReport();
  if(!report.total)return;
  trigger.disabled=true;
  try{
   const {openReport}=await import('./admin-export.mjs?v=1');
   if(trigger.getClientRects().length&&getReport().total)openReport(getReport());
  }catch{window.alert(translate('Export failed.'))}
  finally{trigger.disabled=!getReport().total}
 };
}
export function statusPill(label,tone){
 return node('span',label,'ad-state ad-'+tone);
}
export function grid(labels,style){
 const table=node('table',null,style),head=table.createTHead().insertRow();
 for(const title of labels){
  const th=node('th',title);
  th.scope='col';
  head.append(th);
 }
 table.createTBody();
 return table;
}
export function cell(row,label,...items){
 const td=row.insertCell();
 td.append(node('span',label,'ad-cell-label'),...items);
 return td;
}
// Convert the same table into labeled tiles when the section (not the
// browser window) is narrow, including beside the expanded Hub sidebar.
export function adaptGrid(grid,breakpoint){
 const observer=new ResizeObserver(([entry])=>{
  if(entry.contentRect.width)grid.classList.toggle('ad-tiles',entry.contentRect.width<breakpoint);
 });
 observer.observe(grid);
}
