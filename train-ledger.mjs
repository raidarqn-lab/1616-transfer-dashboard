import {trainKey,trainRowLabel} from './train-schedule.mjs?v=golden-hammer-1';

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
 const current=rows.find(r=>new Date(Date.parse(week+'T00:00:00Z')+r.day*86400000).toISOString().slice(0,10)===today);
 return trainKey(current||rows.find(r=>!r.playerKey)||rows[0]);
}
