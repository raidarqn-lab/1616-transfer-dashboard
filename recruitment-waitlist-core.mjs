export function localRequestDate(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
}

export function validRequestDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10) === value;
}

export function requestOrder(entries) {
  return [...entries].sort((a,b) => a.requestDate.localeCompare(b.requestDate) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id).localeCompare(String(b.id)));
}

export function selectWaitlist(entries, priorityOrder, {mode = 'request', archived = false, query = ''} = {}) {
  const term = query.trim().toLocaleLowerCase();
  const visible = entries.filter(entry => (entry.status !== 'waiting') === archived && (!term || [entry.name,entry.currentAlliance,...(entry.playerKey?contactNames(entry.aliases):[]),...(entry.playerKey?contactNames(entry.previousNames):[])].some(value => String(value ?? '').toLocaleLowerCase().includes(term))));
  if (archived || mode !== 'priority') return requestOrder(visible);
  const positions = new Map(priorityOrder.map((id,index) => [id,index]));
  return visible.sort((a,b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity) || a.requestDate.localeCompare(b.requestDate) || a.id.localeCompare(b.id));
}

export function movePriority(priorityOrder, id, targetIndex) {
  if (!priorityOrder.includes(id)) return [...priorityOrder];
  const result = priorityOrder.filter(key => key !== id);
  result.splice(Math.max(0,Math.min(result.length,Number(targetIndex))),0,id);
  return result;
}

export function mutationSignature(payload) {
  if(payload.operation !== 'note')return JSON.stringify(payload);
  // A note's original request survives a refresh so an uncertain append cannot be duplicated.
  const {revision,...intent}=payload;
  return JSON.stringify(intent);
}

export function entryDraft(entry = {}) {
  const entryMode=entry.playerKey?'contact':entry.id||entry.entryMode==='manual'?'manual':'contact';
  return {id:entry.id,revision:entry.revision || 0,entryMode,playerKey:entry.playerKey || '',requestDate:entry.requestDate || localRequestDate(),name:entryMode==='manual'?entry.name || '':'',currentAlliance:entryMode==='manual'?entry.currentAlliance || '':'',hq:entryMode==='manual'&&entry.hq!=null?String(entry.hq):'',power:entryMode==='manual'&&entry.power!=null?String(entry.power/1000000):''};
}

export function entryValues(draft) {
  if (!validRequestDate(draft.requestDate)) throw Error('Choose a valid request date.');
  const base={id:draft.id,revision:draft.revision,entryMode:draft.entryMode==='manual'?'manual':'contact',requestDate:draft.requestDate};
  if(base.entryMode==='manual'){
    const name=String(draft.name || '').trim(),currentAlliance=String(draft.currentAlliance || '').trim();
    if(!name||name.length>120)throw Error('Enter a name or confidential label of up to 120 characters.');
    if(currentAlliance.length>80)throw Error('Use a current alliance of up to 80 characters.');
    const optionalNumber=(value,label,max,integer=false)=>{
      if(value==null||String(value).trim()==='')return null;
      const number=Number(value);
      if(!Number.isFinite(number)||number<=0||number>max||(integer&&!Number.isInteger(number)))throw Error(`Enter a valid ${label}, or leave it blank.`);
      return number;
    };
    const hq=optionalNumber(draft.hq,'HQ level',100,true),power=optionalNumber(draft.power,'total power in millions',1000000);
    if(power!=null&&Math.round(power*1000000)<1)throw Error('Enter total power of at least 0.000001 million, or leave it blank.');
    return {...base,name,currentAlliance,hq,power:power==null?null:Math.round(power*1000000)};
  }
  const playerKey=String(draft.playerKey || '').trim();
  if(!playerKey)throw Error('Choose a player from Contacts before saving.');
  return {...base,playerKey};
}

export function contactNames(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map(value=>String(typeof value==='string'?value:value?.name || '').trim()).filter(value=>value&&!/^new\s+contact$/i.test(value)))];
}

export function contactMatchDetails(contact,query='') {
  const term=query.trim().toLocaleLowerCase();
  if (!term) return '';
  const matching=values=>contactNames(values).filter(name=>name.toLocaleLowerCase().includes(term));
  const aliases=matching(contact.aliases),previous=matching(contact.previousNames),parts=[];
  if(aliases.length)parts.push(`Alias: ${aliases.slice(0,2).join(', ')}`);
  if(previous.length)parts.push(`Previous Name: ${previous.slice(0,2).join(', ')}`);
  return parts.join(' · ');
}

export function duplicateWaitingEntry(entries,playerKey,exceptId=null) {
  return playerKey ? entries.find(entry=>entry.status==='waiting'&&entry.playerKey===playerKey&&entry.id!==exceptId) || null : null;
}

export function contactsResultIsValid(result) {
  return !!result && Array.isArray(result.contacts) && typeof result.hasMore==='boolean' && Number.isSafeInteger(result.page) && result.page>=0 && result.contacts.every(contact=>typeof contact?.playerKey==='string'&&contact.playerKey&&typeof contact.name==='string'&&contact.name.trim());
}

export function safeAvatarUrl(value) {
  if(typeof value!=='string')return '';
  if(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(value))return value;
  try {const url=new URL(value);return url.protocol==='https:'&&url.hostname==='lastwar-cdn.akamaized.net'?url.href:'';} catch {return '';}
}

export function snapshotIsValid(result) {
  return !!result && Array.isArray(result.entries) && Array.isArray(result.priorityOrder) && Number.isSafeInteger(Number(result.orderRevision)) && result.entries.every(entry => entry?.id && typeof entry.name === 'string' && validRequestDate(entry.requestDate) && ['waiting','joined','withdrawn'].includes(entry.status) && Array.isArray(entry.notes));
}

export function formatRequestDate(value) {
  return validRequestDate(value) ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}) : 'Date unavailable';
}

export function playerSummary(entry) {
  const parts = [];
  if (entry.currentAlliance) parts.push(`[${entry.currentAlliance}]`);
  if (entry.hq) parts.push(`HQ ${entry.hq}`);
  if (entry.power != null) parts.push(`${new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(entry.power / 1000000)}M Total Power`);
  return parts.join(' · ') || (entry.playerKey?'Contact details unavailable':'No additional details');
}
