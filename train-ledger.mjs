import {departureDay} from './train-departures.mjs?v=swaps-1';
import {trainKey,trainRowLabel} from './train-schedule.mjs?v=golden-hammer-1';

export const standoutChoices=['Desert Storm performance','VS performance','Canyon Storm performance','Alliance donations'];
export const isStandout=row=>row.slot===1&&[2,4].includes(row.day)&&row.award==='Alliance Standout'&&!!row.playerKey;

// The ledger gets a short caption. The detailed reason remains intact for members and exports.
export function standoutCaption(row){
 if(!isStandout(row))return '';
 const reason=(row.reason||'').trim().replace(/\s+/gu,' ');
 if(!reason)return '';
 const first=reason.split(' · ')[0];
 if(/^(?:Star of Desert Storm|Desert Storm|DS)$/i.test(first))return 'Desert Storm performance';
 if(/^(?:Canyon Storm|CS)$/i.test(first))return 'Canyon Storm performance';
 if(/^(?:Alliance Champion|VS|[\d,]+ VS points)$/i.test(first))return 'VS performance';
 if(/^(?:Alliance Sponsor|[\d,]+ donation points)$/i.test(first))return 'Alliance donations';
 if(first==='Meteorite'&&/^#\d+$/.test(reason.split(' · ')[1]))return 'Meteorite · '+reason.split(' · ')[1];
 if(first==='Save Week VS')return first;
 if(first==='Last Awards train')return 'Time since last award';
 if(row.selectionSource==='suggested-award')return first;
 // Preserve short personal notes. Bound long notes without splitting surrogate pairs.
 const chars=Array.from(reason);
 return chars.length<=38?reason:chars.slice(0,37).join('').trimEnd()+'…';
}

// Resolve by both keys every time. A published row is a snapshot, not the edit target.
export function setDraftVip(rows,seat,key,players){
 const row=rows.find(item=>trainKey(item)===trainKey(seat));
 if(!row)throw Error('Unknown train assignment');
 const player=players.find(item=>item.key===key);
 // A historical VIP can be restored while the review dialog is still open.
 if(key&&!player&&key!==seat.vipPlayerKey)throw Error('Choose a valid VIP');
 if(key===(row.vipPlayerKey??''))return false;
 row.vipPlayerKey=key;
 row.vipName=key?(player?.name??seat.vipName??null):null;
 return true;
}

export function vipField(row,players,onchange){
 const field=document.createElement('label'),label=document.createElement('span'),select=document.createElement('select');
 field.className='tl-vip-field';
 label.textContent='VIP';
 select.dataset.vip=trainKey(row);
 select.setAttribute('aria-label',trainRowLabel(row)+' VIP');
 function option(key,name){
  const item=document.createElement('option');item.value=key;item.textContent=name;
  if(key)item.translate=false;
  select.append(item);
 }
 option('','No VIP selected');
 for(const p of players)option(p.key,p.name);
 if(row.vipPlayerKey&&!players.some(p=>p.key===row.vipPlayerKey))option(row.vipPlayerKey,row.vipName||'Former member');
 select.value=row.vipPlayerKey||'';
 select.onchange=()=>onchange(select.value);
 field.append(label,select);
 return field;
}

export function initialSeat(rows,week,today){
 const current=rows.find(r=>new Date(Date.parse(week+'T00:00:00Z')+departureDay(r)*86400000).toISOString().slice(0,10)===today);
 return trainKey(current||rows.find(r=>!r.playerKey)||rows[0]);
}
