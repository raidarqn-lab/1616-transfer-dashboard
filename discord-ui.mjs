// UI primitives shared by the owner workspace and the smaller leadership review.
const paths={
 inbox:'M3 13l3-9h12l3 9v7H3zM3 13h5l2 3h4l2-3h5',
 users:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM16 3.5a4 4 0 0 1 0 7.2M18 14q4 1 4 6',
 shield:'M12 2l9 4v5q0 7-9 11-9-4-9-11V6zM8.5 12l2.5 2.5 5-5',
 activity:'M3 12a9 9 0 1 0 2-6L3 8m0-5v5h5m4-1v5l3 2',
 sliders:'M3 6h5m4 0h9M3 18h10m4 0h4M8 6a2 2 0 1 0 4 0 2 2 0 0 0-4 0m5 12a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
 settings:'M9 4l.6-2h4.8l.6 2 2.3 1.4 2.2-.4 2.3 4-1.6 1.7v2.6l1.6 1.7-2.3 4-2.2-.4L15 20l-.6 2H9.6L9 20l-2.3-1.4-2.2.4-2.3-4 1.6-1.7v-2.6L2.2 9l2.3-4 2.2.4zM15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 0 0 7 0',
 refresh:'M3 11a9 9 0 0 1 15.6-5L21 9m0-6v6h-6m6 4a9 9 0 0 1-15.6 5L3 15m0 6v-6h6',
 search:'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0Zm-2 5 6 6',
 filter:'M3 5h18M6 12h12m-9 7h6',close:'M6 6l12 12M6 18 18 6',check:'M4 12l5 5L20 6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 copy:'M8 8h12v13H8zM4 16V3h12',link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
 next:'M9 5l7 7-7 7',prev:'M15 5l-7 7 7 7',arrow:'M4 12h16m-6-6 6 6-6 6',down:'M5 9l7 7 7-7',
 pause:'M8 6v12M16 6v12',globe:'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18',
 edit:'M4 16 17 3l4 4-13 13-5 1zM14 6l4 4',user:'M16 7a4 4 0 1 0-8 0 4 4 0 0 0 8 0ZM4 21q0-7 8-7t8 7',
 moon:'M21 13A9 9 0 0 1 11 3 9 9 0 1 0 21 13Z',sun:'M17 12a5 5 0 1 0-10 0 5 5 0 0 0 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1m0-14-1 1M6 18l-1 1',
 mail:'M3 5h18v14H3zM3 6l9 7 9-7',popup:'M3 4h18v16H3zM3 9h18m-5-3h1',
 star:'M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z',
 discord:'M40.575 0C39.9562 1.09866 39.4006 2.2352 38.8954 3.397C34.0967 2.67719 29.2096 2.67719 24.3982 3.397C23.9057 2.2352 23.3374 1.09866 22.7186 0C18.2104 0.770324 13.8157 2.12155 9.64839 4.02841C1.38951 16.2652 -0.845688 28.1863 0.265599 39.9432C5.10222 43.517 10.5197 46.2447 16.2909 47.9874C17.5916 46.2447 18.7407 44.3883 19.7257 42.4562C17.8568 41.7616 16.0509 40.8903 14.3208 39.88C14.7755 39.5517 15.2175 39.2107 15.6468 38.8824C25.7873 43.6559 37.5316 43.6559 47.6847 38.8824C48.1141 39.236 48.5561 39.577 49.0107 39.88C47.2806 40.9029 45.4748 41.7616 43.5931 42.4688C44.5781 44.4009 45.7273 46.2573 47.028 48C52.7991 46.2573 58.2167 43.5422 63.0533 39.9684C64.3666 26.3299 60.8055 14.5099 53.6452 4.04104C49.4905 2.13418 45.0959 0.782952 40.5876 0.0252565L40.575 0ZM21.1401 32.7072C18.0209 32.7072 15.4321 29.8785 15.4321 26.3804C15.4321 22.8824 17.9199 20.041 21.1275 20.041C24.3351 20.041 26.886 22.895 26.8354 26.3804C26.7849 29.8658 24.3224 32.7072 21.1401 32.7072ZM42.1788 32.7072C39.047 32.7072 36.4834 29.8785 36.4834 26.3804C36.4834 22.8824 38.9712 20.041 42.1788 20.041C45.3864 20.041 47.9246 22.895 47.8741 26.3804C47.8236 29.8658 45.3611 32.7072 42.1788 32.7072Z'
};
export function icon(key,size=18){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');
 const filled=key==='discord'||key==='star';
 for(const [k,v] of Object.entries({viewBox:key==='discord'?'0 0 64 48':'0 0 24 24',width:size,height:size,fill:filled?'currentColor':'none',stroke:filled?'none':'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))svg.setAttribute(k,v);
 p.setAttribute('d',paths[key]);svg.append(p);return svg;
}
export function ui(tag,cls,...children){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 el.append(...children.filter(x=>x!=null));return el;
}
export const div=(cls,...children)=>ui('div',cls,...children);
export function raw(text,tag='span'){
 const el=ui(tag,'fa-literal',text);el.translate=false;el.dir='auto';return el;
}
export function action(title,fn,symbol,style=''){
 const only=style.includes('fa-icon');
 const el=ui('button',style,symbol?icon(symbol):null,only?null:title);
 el.type='button';el.onclick=fn;
 if(only){el.title=title;el.setAttribute('aria-label',title)}
 return el;
}
export function field(label,options,current){
 const el=ui('select');el.setAttribute('aria-label',label);
 for(const [key,text] of options)el.append(new Option(text,key));
 el.value=current;return el;
}
export function toggle(label,checked,description){
 const el=ui('input');el.type='checkbox';el.checked=checked;el.setAttribute('role','switch');el.setAttribute('aria-label',label);
 const wrap=ui('label','fa-toggle',div('',ui('strong','',label),description?ui('small','',description):null),el);
 return [wrap,el];
}
export function chip(text,kind='',symbol){
 return ui('span','fa-chip '+kind,symbol?icon(symbol,14):null,raw(text));
}
export function changes(change){
 const diff=div('fa-changes');
 for(const [key,title,symbol,cls] of [['add','Add','plus','green'],['remove','Remove','minus','red']]){
  if(change[key].length)diff.append(div('fa-line',ui('small','',title),div('fa-flow',...change[key].map(r=>chip(r,cls,symbol)))));
 }
 if(change.nick)diff.append(div('fa-line',ui('small','','Nickname'),raw(change.nick,'strong')));
 if(change.note)diff.append(ui('small',change.conflict?'fa-error':'',change.note));
 if(!diff.childElementCount)diff.append(ui('small','','No role or nickname changes.'));
 return diff;
}
export function search(label,placeholder=label){
 const input=ui('input');input.type='search';input.placeholder=placeholder;input.setAttribute('aria-label',label);
 return [div('fa-search',icon('search',17),input),input];
}
export function modalBox(title,wide=false){
 const d=ui('dialog','family-admin fa-popup'+(wide?' fa-wide':''));d.setAttribute('aria-label',title);
 const dismiss=action('Close',()=>d.close(),'close','fa-icon fa-quiet');
 const body=div('fa-modal-body'),foot=div('fa-actions');
 d.append(div('fa-modal-top',ui('h2','',title),dismiss),body,foot);
 d.addEventListener('close',()=>d.remove(),{once:true});
 document.body.append(d);
 return {d,body,foot};
}
export function relative(t){
 if(!t)return '';
 const minutes=Math.max(0,Math.floor((Date.now()-Date.parse(t))/60000));
 return minutes<1?'Now':minutes<60?minutes+'m':minutes<1440?Math.floor(minutes/60)+'h':Math.floor(minutes/1440)+'d';
}
export function avatar(account){
 const hash=Array.from(account.username||account.id).reduce((n,c)=>n*31+c.codePointAt(0)>>>0,0);
 const art=div('fa-avatar');art.dataset.color=account.art??hash%7;
 art.setAttribute('aria-hidden','true');art.append(ui('span','fa-orbit'),ui('span','fa-planet'),ui('span','fa-orbit fa-front'),icon('star',10));
 return art;
}
