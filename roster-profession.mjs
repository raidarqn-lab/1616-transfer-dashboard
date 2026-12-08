const professions={
 'War Leader':{kind:'war-leader',paths:['M15 7a7 7 0 1 1-4-2','m12 5 2-2 4 4-2 2','m16 4 1-1c1-1 3-1 4 0','m20 2 1-1','m22 5 1 1']},
 'Engineer':{kind:'engineer',paths:['m7 15 9-9','m14 3 7 7','m14 3 3-2 6 6-2 3','m4 12 8 8-4 3c-3 1-7-3-6-6l2-5Z']}
};
export function rosterProfession(current){return Object.hasOwn(professions,current?.profession)?current.profession:null;}
function icon(profession){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(key,value);
 for(const d of professions[profession].paths){const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',d);svg.append(path);}return svg;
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
