const millions=new Intl.NumberFormat('en',{maximumFractionDigits:3});
const types={
  Tank:{color:'tank',paths:['M3 14h15a3 3 0 0 1 0 6H6a3 3 0 0 1-3-6Z','M6 14V9h8l3 5','M10 9V6h5v3','M15 7h7','M7 17h.01M12 17h.01M17 17h.01']},
  Aircraft:{color:'aircraft',paths:['m12 2 2 8 8 4v2l-8-2v5l3 2v1l-5-1-5 1v-1l3-2v-5l-8 2v-2l8-4 2-8Z']},
  Missile:{color:'missile',paths:['M9 15c-2-5 2-10 10-11 0 8-5 12-10 11Z','m9 10-4 1-2 5 6-1','m14 15-1 4-5 2 1-6','m6 18-3 3','m13 8 3 3']},
  Mixed:{color:'mixed',paths:['m12 3 9 5-9 5-9-5 9-5Z','m3 12 9 5 9-5','m3 16 9 5 9-5']}
};
export function squadSummary(current,slot){
  const squad=current?.squads?.[slot];
  if(!current)return {label:'—',type:null,state:'missing',description:`S${slot+1}: not submitted`};
  if(!squad)return {label:slot===3?'N/A':'—',type:null,state:slot===3?'unused':'missing',description:`S${slot+1}: ${slot===3?'not used':'not recorded'}`};
  const valid=typeof squad.power==='number'&&Number.isFinite(squad.power)&&squad.power>0;
  const label=valid?millions.format(squad.power/1e6)+'M':'—';
  const type=Object.hasOwn(types,squad.type)?squad.type:null;
  return {label,type,state:'saved',description:`S${slot+1}: ${type||'type not recorded'} · ${valid?label+' power':'power not recorded'}`};
}
export function squadIcon(type){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(key,value);
  for(const d of types[type]?.paths||['M5 12h14']){const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',d);svg.append(path);}
  return svg;
}
export function renderRosterSquad(root,current,slot,{status='ready',name='member'}={}){
  root.replaceChildren();root.className='member-squad-cell';root.dataset.squadSlot=String(slot);
  const item=squadSummary(current,slot),pill=document.createElement('span');pill.className='roster-squad-pill';
  pill.dataset.type=types[item.type]?.color||'unknown';pill.dataset.state=status==='ready'?item.state:status;
  const description=status==='loading'?`S${slot+1}: loading Passport`:status==='error'?`S${slot+1}: unavailable; open Passport to retry`:item.description;
  pill.title=description;pill.setAttribute('aria-label',name+' · '+description);
  const power=document.createElement('strong');power.textContent=status==='loading'?'…':status==='error'?'—':item.label;
  if(item.type)pill.append(squadIcon(item.type));pill.append(power);root.append(pill);
}
export function rosterSquadLegend(){
  const legend=document.createElement('div');legend.className='roster-squad-legend';
  for(const type of Object.keys(types)){const item=document.createElement('span');item.dataset.type=types[type].color;item.append(squadIcon(type),document.createTextNode(type));legend.append(item);}
  const note=document.createElement('span');note.textContent='Squad power in millions · From Player Passports';legend.append(note);return legend;
}

