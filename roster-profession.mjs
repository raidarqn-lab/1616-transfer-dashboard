const professions={
 'War Leader':{kind:'war-leader',viewBox:'0 0 28 28',paths:['M11 9a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z','m15 9 3-3 3 3-3 3Z','M18 8c-2-2-1-5 1-6 1-1 3-1 4 0l-1 2c-1-1-2-1-3 0-1 1 0 2 1 3Z','m25 1 .7 2.2L28 4l-2.3.8L25 7l-.8-2.2L22 4l2.2-.8Z']},
 'Engineer':{kind:'engineer',viewBox:'0 0 24 32',paths:['M7 1h10v5a5 5 0 0 1-10 0V1Zm2.5 2.5V6a2.5 2.5 0 0 0 5 0V3.5Z','M10.5 10h3v9h-3Z','M5 17h14v6c0 4-7 8-7 8s-7-4-7-8v-6Z']}
};
export function rosterProfession(current){return Object.hasOwn(professions,current?.profession)?current.profession:null;}
function icon(profession){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [key,value] of Object.entries({viewBox:professions[profession].viewBox,fill:'currentColor','fill-rule':'evenodd','aria-hidden':'true',focusable:'false'}))svg.setAttribute(key,value);
 for(const d of professions[profession].paths){const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',d);svg.append(path);}return svg;
}
export function renderRosterProfession(cell,current,{status='ready',name='Member'}={}){
 cell.replaceChildren();cell.className='member-profession-cell';const profession=rosterProfession(current),badge=document.createElement('span');badge.className='roster-profession';
 const label=status==='loading'?'Loading profession':status==='error'?'Profession unavailable':profession||'Profession not recorded';
 badge.title=label;badge.setAttribute('role','img');badge.setAttribute('aria-label',name+' · '+label);badge.dataset.profession=profession?professions[profession].kind:'unknown';
 if(profession){const text=document.createElement('span');text.textContent=profession;badge.append(icon(profession),text);}else badge.textContent=status==='loading'?'…':'—';cell.append(badge);
}
export function appendProfessionLegend(legend){
 for(const profession of Object.keys(professions)){const item=document.createElement('span');item.className='roster-profession-legend';item.append(icon(profession),document.createTextNode(profession));legend.insertBefore(item,legend.lastElementChild);}
}
