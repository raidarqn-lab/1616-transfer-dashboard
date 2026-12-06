// Membership comes from the portal's recorded alliance, never a VS participation row.
export function currentMembers(players) {
  return players.filter(player => !player.deleted && !player.mergedInto &&
    String(player.server) === '1616' &&
    ['nvsp', 'novasapphire', 'nvspnovasapphire'].includes(String(player.alliance || '').toLowerCase().replace(/[^a-z0-9]/g, '')));
}

export function selectMembers(players, {query = '', rank = '', sort = 'rank'} = {}) {
  const search = query.trim().toLocaleLowerCase();
  return currentMembers(players).filter(player => (!rank || player.allianceRank === rank) &&
    (!search || [player.name, player.translatedName, player.nickname, ...(player.aliases || []), player.sourceUid, player.key].some(value => String(value ?? '').toLocaleLowerCase().includes(search))))
    .sort((a, b) => (sort === 'rank' ? (Number(String(b.allianceRank || '').slice(1)) || 0) - (Number(String(a.allianceRank || '').slice(1)) || 0) :
      sort === 'power' ? (Number(b.power) || 0) - (Number(a.power) || 0) : 0) || String(a.name || '').localeCompare(String(b.name || '')));
}

export function memberIdentity(name, {avatarUrl, subtitle} = {}) {
  const identity = document.createElement('span'); identity.className = 'member-identity';
  const avatar = document.createElement('span'); avatar.className = 'member-monogram'; avatar.setAttribute('aria-hidden', 'true');
  const letters = String(name || '?').match(/[\p{L}\p{N}]/gu) || ['?'];
  avatar.textContent = letters.slice(0, 2).join('').toLocaleUpperCase();
  // The same image sources accepted by the existing player profile.
  let source = '';
  if (typeof avatarUrl === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(avatarUrl)) source = avatarUrl;
  else {try {const url = new URL(avatarUrl); if (url.protocol === 'https:' && url.hostname === 'lastwar-cdn.akamaized.net') source = url.href;} catch {}}
  if (source) {const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; img.onerror = () => { avatar.textContent = letters.slice(0, 2).join('').toLocaleUpperCase(); }; img.src = source; avatar.replaceChildren(img);}
  const text = document.createElement('span'); text.className = 'member-identity-text';
  const primary = document.createElement('strong'); primary.textContent = name || 'Unnamed member'; text.append(primary);
  if (subtitle) {const secondary = document.createElement('small'); secondary.textContent = subtitle; text.append(secondary);}
  identity.append(avatar, text); return identity;
}

export function drawMembers(players, host, {element: el, openProfile, tabs}) {
  const members = currentMembers(players);
  const summary = el('div'); summary.className = 'member-summary';
  for (const [label, value] of [['Recorded members', members.length], ['R5', members.filter(p => p.allianceRank === 'R5').length], ['R4', members.filter(p => p.allianceRank === 'R4').length], ['Rank not recorded', members.filter(p => !/^R[1-5]$/.test(p.allianceRank || '')).length]]) {
    const card = el('div'); card.append(el('strong', String(value)), el('span', label)); summary.append(card);
  }
  summary.setAttribute('aria-label', 'NvSP roster summary'); host.append(summary);
  const card = el('div'); card.className = 'member-directory-card'; host.append(card);
  const controls = el('div'); controls.className = 'member-list-controls';
  const search = el('input'); search.type = 'search'; search.placeholder = 'Search members'; search.setAttribute('aria-label', 'Search NvSP members'); search.className = 'member-search';
  const rankLabel = el('label', 'Rank '), rank = el('select'); rank.setAttribute('aria-label', 'Filter member rank');
  for (const value of ['', 'R5', 'R4', 'R3', 'R2', 'R1']) {const option = el('option', value || 'All ranks'); option.value = value; rank.append(option);} rankLabel.append(rank);
  const sortLabel = el('label', 'Sort '), sort = el('select'); sort.setAttribute('aria-label', 'Sort members');
  for (const [value, label] of [['rank', 'Rank, then name'], ['name', 'Player name'], ['power', 'Hero power']]) {const option = el('option', label); option.value = value; sort.append(option);} sortLabel.append(sort);
  const count = el('span'); count.className = 'member-view-count'; count.setAttribute('role', 'status');
  const wrap = el('div'); wrap.className = 'records-table-wrap';
  function render() {
    const visible = selectMembers(members, {query: search.value, rank: rank.value, sort: sort.value});
    count.textContent = `${visible.length} of ${members.length} members`;
    const table = el('table'); table.className = 'r4-table contacts-table roster-grid member-list-table';
    const thead = el('thead'), head = el('tr');
    for (const label of ['Player', 'Rank', 'Hero power (M)', 'HQ', 'Kills', 'Profession level']) {const th = el('th', label); th.scope = 'col'; head.append(th);} thead.append(head); table.append(thead);
    const body = el('tbody');
    for (const member of visible) {
      const row = el('tr'), name = el('td'), open = el('button'); open.type = 'button'; open.className = 'member-profile-link'; open.setAttribute('aria-label', `Open ${member.name || 'member'} profile`); open.onclick = () => openProfile(member);
      open.append(memberIdentity(member.name, {avatarUrl: member.avatarUrl, subtitle: (member.translatedName || member.nickname) !== member.name ? (member.translatedName || member.nickname || '') : ''})); name.append(open);
      const rankCell = el('td'), badge = el('span', member.allianceRank || '—'); badge.className = 'member-rank-badge'; badge.dataset.rank = member.allianceRank || ''; if (!member.allianceRank) badge.title = 'Rank not recorded'; rankCell.append(badge); row.append(name, rankCell);
      for (const field of ['power', 'hqLevel', 'kills', 'profession']) row.append(el('td', member[field] == null ? '—' : Number.isFinite(Number(member[field])) ? Number(member[field]).toLocaleString(undefined, {maximumFractionDigits: field === 'power' ? 1 : 0}) : String(member[field])));
      body.append(row);
    }
    table.append(body); wrap.replaceChildren(table);
    if (!visible.length) wrap.append(el('p', 'No recorded members match. Clear the search or choose All ranks.'));
  }
  search.oninput = render; rank.onchange = sort.onchange = render;
  controls.append(search); if (tabs) controls.append(tabs); controls.append(rankLabel, sortLabel);
  const footer = el('div'); footer.className = 'member-directory-footer'; footer.append(count, el('span', 'Saved membership · Server 1616'));
  card.append(controls, wrap, footer); render();
}
