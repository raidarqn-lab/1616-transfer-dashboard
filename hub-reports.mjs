// Shared presentation for the three Hub reports. Identities, dates and game
// values are kept separate from the text translated by the portal.
export function node(tag,text,cls){
 const element=document.createElement(tag);
 if(text!=null)element.textContent=text;
 if(cls)element.className=cls;
 return element;
}
export function literal(tag,text,cls){
 const element=node(tag,text,cls);element.translate=false;return element;
}
export function action(text,run,cls){
 const button=node('button',text,cls);button.type='button';button.onclick=run;return button;
}
const paths={
 bell:'M6 10a6 6 0 0 1 12 0c0 3.4 1 5.1 2.5 7H3.5C5 15.1 6 13.4 6 10ZM10 20a2.4 2.4 0 0 0 4 0M12 2v2',
 calendar:'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM7 2v5m10-5v5M3 10h18m-13 5h2m4 0h2',
 down:'m6 9 6 6 6-6',search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
 filter:'M3 5h18M6 12h12M9 19h6',columns:'M3 4h18v16H3zM9 4v16m6-16v16',
 reset:'M3 4v6h6m-6 0a9 9 0 1 1 2 8',close:'M6 6l12 12M6 18 18 6',
 tag:'M3 3h9l10 10-9 9L3 12ZM8 7a1 1 0 1 0 0 2 1 1 0 1 0 0-2',
 players:'M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 21v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1m1-17a4 4 0 0 1 0 8m1 3a5 5 0 0 1 4 5v1',
 player:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
 alliance:'m12 2 8 3v6q0 7-8 11-8-4-8-11V5ZM8 11l3 3 5-6',
 stars:'m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1Z',
 meteor:'M21 3 10 5l2 1-6 2a7 7 0 1 0 10 10l2-6 1 2ZM13 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 medal:'M17 16a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM8 12 2 3h6l5 8m-1-2 4-6h6l-6 9',
 trophy:'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7M12 15v5m-5 1h10',
 first:'M5 5v14M18 5l-7 7 7 7',last:'M19 5v14M6 5l7 7-7 7',
 previous:'m15 5-7 7 7 7',next:'m9 5 7 7-7 7',
 check:'m4 12 5 5L20 6'
};
export function icon(id){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),shape=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.classList.add('report-icon');svg.setAttribute('aria-hidden','true');
 shape.setAttribute('d',paths[id]);svg.append(shape);return svg;
}
export function heading(kind,section,title,control){
 const mast=node('div',null,'report-mast'),copy=node('div',null,'report-title'),eyebrow=node('div',null,'report-label');
 mast.dataset.scene=kind;
 eyebrow.append(icon(kind),node('span',section));
 copy.append(eyebrow,typeof title==='string'?node('h2',title):title,control);
 const scene=document.createElementNS('http://www.w3.org/2000/svg','svg');
 scene.classList.add('report-vista');scene.setAttribute('aria-hidden','true');
 scene.setAttribute('viewBox','0 0 740 180');scene.setAttribute('preserveAspectRatio','xMidYMid slice');
 const use=document.createElementNS(scene.namespaceURI,'use');
 use.setAttribute('href',new URL('./event-art/hub-vistas.svg?v=1#'+kind,import.meta.url));
 scene.append(use);mast.append(scene,copy);return mast;
}
export function finder(placeholder,update){
 const field=node('label',null,'report-find'),input=node('input');
 input.type='search';input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);
 input.oninput=()=>update(input.value);
 field.append(icon('search'),input);
 return field;
}
export function switcher(items,active,onChange){
 const group=node('div',null,'report-switch');
 for(const [id,label,glyph] of items){
  const button=action(null,()=>{
   for(const other of group.children)other.setAttribute('aria-pressed',String(button===other));
   onChange(id);
  });
  button.dataset.choice=id;button.setAttribute('aria-pressed',String(active===id));
  button.append(icon(glyph),node('span',label));group.append(button);
 }
 return group;
}
export function bar(value,max){
 const track=node('span',null,'report-bar'),fill=node('span');
 track.setAttribute('aria-hidden','true');
 fill.style.inlineSize=(max>0?Math.max(0,Math.min(100,100*value/max)):0)+'%';
 track.append(fill);return track;
}
