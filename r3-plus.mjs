export const isR3Plus = player => player?.allianceRank === 'R3' && player?.r3Plus === true;
export function responsibilityCandidates(players) {
  return players.filter(p => ['R4','R5'].includes(p.allianceRank) || isR3Plus(p))
    .sort((a,b) => a.name.localeCompare(b.name));
}
export function r3PlusBadge() {
  const badge=document.createElement('span');badge.className='r3-plus-badge';badge.textContent='R3+';
  badge.title='R3+ · Leadership support · In-game rank remains R3';badge.setAttribute('aria-label','R3+ leadership support');return badge;
}
export async function loadR3Plus(call) {
  const result=await call({action:'hub-content-list',kind:'r3-plus'});
  if(result.error)throw Error(result.error);
  if(result.kind!=='r3-plus'||!Array.isArray(result.players))throw Error('R3+ designations could not load. Refresh to retry.');
  return result.players;
}
export async function saveR3Plus(player, enabled, call) {
  const result=await call({action:'hub-content-save',kind:'r3-plus',playerKey:player.key,revision:player.revision,enabled});
  if(result.error)throw Error(result.error);
  if(!result.player||result.player.key!==player.key||result.player.r3Plus!==enabled)throw Error('The R3+ change could not be verified. Reload the roster.');
  return result.player;
}
// Preserve existing/manual assignments even when the person is no longer in the eligible roster.
export function populateAssignmentSelect(select,players,value) {
  select.replaceChildren();const option=(name,label)=>{const o=document.createElement('option');o.value=name;o.textContent=label;return o;};
  select.append(option('','Unassigned'));
  const candidates=responsibilityCandidates(players),seen=new Set();
  for(const player of candidates){if(seen.has(player.name))continue;seen.add(player.name);select.append(option(player.name,`${player.name} · ${isR3Plus(player)?'R3+':player.allianceRank}`));}
  if(value&&!seen.has(value))select.append(option(value,`${value} · Current assignment`));
  select.value=value||'';
}
