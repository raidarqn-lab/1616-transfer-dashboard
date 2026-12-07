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
  const visible = entries.filter(entry => (entry.status !== 'waiting') === archived && (!term || [entry.name,entry.currentAlliance,...contactNames(entry.aliases),...contactNames(entry.previousNames)].some(value => String(value ?? '').toLocaleLowerCase().includes(term))));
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
  return {id:entry.id,revision:entry.revision || 0,playerKey:entry.playerKey || '',requestDate:entry.requestDate || localRequestDate()};
}

export function entryValues(draft) {
  const playerKey=String(draft.playerKey || '').trim();
  if (!playerKey) throw Error('Choose a player from Contacts before saving.');
  if (!validRequestDate(draft.requestDate)) throw Error('Choose a valid request date.');
  return {id:draft.id,revision:draft.revision,playerKey,requestDate:draft.requestDate};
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
  return parts.join(' · ') || 'Contact details unavailable';
}
