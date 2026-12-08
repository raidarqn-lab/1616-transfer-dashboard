const gearOutline=Array.from({length:32},(_,i)=>{const angle=(i*11.25-90)*Math.PI/180,r=[10,13,13,10][i%4];return (i?'L':'M')+(14+Math.cos(angle)*r).toFixed(2)+' '+(14+Math.sin(angle)*r).toFixed(2);}).join(' ')+'Z M19 14a5 5 0 1 0-10 0 5 5 0 0 0 10 0Z';
const professions={
 'War Leader':{kind:'war-leader',viewBox:'0 0 24 24',paths:['M14.5 17.5 3 6V3h3l11.5 11.5','m13 19 6-6','m16 16 4 4','m19 21 2-2','M14.5 6.5 18 3h3v3l-3.5 3.5','m5 14 4 4','m7 17-3 3','m3 19 2 2'].map(d=>({d}))},
 'Engineer':{kind:'engineer',viewBox:'0 0 28 28',paths:[{d:gearOutline}]}
};
export function rosterProfession(current){return Object.hasOwn(professions,current?.profession)?current.profession:null;}
function icon(profession){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [key,value] of Object.entries({viewBox:professions[profession].viewBox,'data-symbol':professions[profession].kind,fill:'currentColor','stroke-width':'2.1','stroke-linecap':'round','stroke-linejoin':'round','fill-rule':'evenodd','aria-hidden':'true',focusable:'false'}))svg.setAttribute(key,value);
 for(const attributes of professions[profession].paths){const path=document.createElementNS(svg.namespaceURI,'path');for(const [key,value]of Object.entries(attributes))path.setAttribute(key,value);svg.append(path);}return svg;
}
export function renderRosterProfession(cell,current,{status='ready',name='Member'}={}){
 cell.replaceChildren();cell.className='member-profession-cell';const profession=rosterProfession(current),badge=document.createElement('span');badge.className='roster-profession';
 const label=status==='loading'?'Loading profession':status==='error'?'Profession unavailable':profession||'Profession not recorded';
 badge.title=label;badge.setAttribute('role','img');badge.setAttribute('aria-label',name+' · '+label);badge.dataset.profession=profession?professions[profession].kind:'unknown';
 if(profession)badge.append(icon(profession));else badge.textContent=status==='loading'?'…':'—';cell.append(badge);
}
export function appendProfessionLegend(legend){
 for(const profession of Object.keys(professions)){const item=document.createElement('span');item.className='roster-profession-legend';item.append(icon(profession),document.createTextNode(profession));legend.insertBefore(item,legend.lastElementChild);}
}
