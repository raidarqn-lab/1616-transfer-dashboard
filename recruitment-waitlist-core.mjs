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
  const visible = entries.filter(entry => (entry.status !== 'waiting') === archived && (!term || [entry.name,entry.currentAlliance,entry.server].some(value => String(value ?? '').toLocaleLowerCase().includes(term))));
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
  return {id:entry.id,revision:entry.revision || 0,name:entry.name || '',currentAlliance:entry.currentAlliance || '',server:entry.server == null ? '' : String(entry.server),hq:entry.hq == null ? '' : String(entry.hq),power:entry.power == null ? '' : String(entry.power / 1000000),requestDate:entry.requestDate || localRequestDate()};
}

export function entryValues(draft) {
  const name = String(draft.name || '').trim(), currentAlliance = String(draft.currentAlliance || '').trim();
  if (!name || name.length > 120) throw Error('Enter a player name of up to 120 characters.');
  if (currentAlliance.length > 80) throw Error('Use an alliance name of up to 80 characters.');
  if (!validRequestDate(draft.requestDate)) throw Error('Choose a valid request date.');
  const number = (value,label,max,integer = true) => {
    if (value === '' || value == null) return null;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > max || (integer && !Number.isInteger(parsed))) throw Error(`Enter a valid ${label}, or leave it blank.`);
    return parsed;
  };
  const server = number(draft.server,'server number',99999), hq = number(draft.hq,'HQ level',100);
  const powerM = number(draft.power,'power in millions',1000000,false);
  return {id:draft.id,revision:draft.revision,name,currentAlliance,server,hq,power:powerM == null ? null : Math.round(powerM * 1000000),requestDate:draft.requestDate};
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
  if (entry.server) parts.push(`Server ${entry.server}`);
  if (entry.hq) parts.push(`HQ ${entry.hq}`);
  if (entry.power != null) parts.push(`${new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(entry.power / 1000000)}M Power`);
  return parts.join(' · ') || 'Basic details can be added below';
}
