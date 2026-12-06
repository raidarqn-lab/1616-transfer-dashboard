// Membership comes from the portal's recorded alliance, never a VS participation row.
export function currentMembers(players) {
  return players.filter(player => !player.deleted && !player.mergedInto &&
    String(player.server) === '1616' &&
    ['nvsp', 'novasapphire', 'nvspnovasapphire'].includes(String(player.alliance || '').toLowerCase().replace(/[^a-z0-9]/g, '')));
}

export function selectMembers(players, {query = '', rank = '', sort = 'rank'} = {}) {
  const search = query.trim().toLocaleLowerCase();
  return currentMembers(players).filter(player => (!rank || player.allianceRank === rank) &&
    (!search || [player.name, player.sourceUid, player.key].some(value => String(value ?? '').toLocaleLowerCase().includes(search))))
    .sort((a, b) => (sort === 'rank' ? (Number(String(b.allianceRank || '').slice(1)) || 0) - (Number(String(a.allianceRank || '').slice(1)) || 0) :
      sort === 'power' ? (Number(b.power) || 0) - (Number(a.power) || 0) : 0) || String(a.name || '').localeCompare(String(b.name || '')));
}

export function drawMembers(players, host, {element: el, openProfile}) {
  const members = currentMembers(players);
  const summary = el('div'); summary.className = 'member-summary';
  for (const [label, value] of [['Recorded members', members.length], ['R5', members.filter(p => p.allianceRank === 'R5').length], ['R4', members.filter(p => p.allianceRank === 'R4').length], ['Rank not recorded', members.filter(p => !/^R[1-5]$/.test(p.allianceRank || '')).length]]) {
    const card = el('div'); card.append(el('strong', String(value)), el('span', label)); summary.append(card);
  }
  const note = el('p', 'Saved NvSP membership · Server 1616 · Check recent joins and departures in game.'); note.className = 'member-source-note'; host.append(summary, note);
  const controls = el('div'); controls.className = 'member-list-controls';
  const rankLabel = el('label', 'Rank '), rank = el('select'); rank.setAttribute('aria-label', 'Filter member rank');
  for (const value of ['', 'R5', 'R4', 'R3', 'R2', 'R1']) {const option = el('option', value || 'All ranks'); option.value = value; rank.append(option);} rankLabel.append(rank);
  const sortLabel = el('label', 'Sort '), sort = el('select'); sort.setAttribute('aria-label', 'Sort members');
  for (const [value, label] of [['rank', 'Rank, then name'], ['name', 'Player name'], ['power', 'Hero power']]) {const option = el('option', label); option.value = value; sort.append(option);} sortLabel.append(sort);
  const count = el('span'); count.className = 'member-view-count'; count.setAttribute('role', 'status');
  const wrap = el('div'); wrap.className = 'records-table-wrap';
  function render() {
    const visible = selectMembers(members, {rank: rank.value, sort: sort.value});
    count.textContent = `${visible.length} of ${members.length} members`;
    const table = el('table'); table.className = 'r4-table contacts-table roster-grid member-list-table';
    const thead = el('thead'), head = el('tr');
    for (const label of ['Player', 'Rank', 'Hero power (M)', 'HQ', 'Kills', 'Profession level']) {const th = el('th', label); th.scope = 'col'; head.append(th);} thead.append(head); table.append(thead);
    const body = el('tbody');
    for (const member of visible) {
      const row = el('tr'), name = el('td'), open = el('button', member.name || 'Unnamed member'); open.type = 'button'; open.onclick = () => openProfile(member); name.append(open);
      row.append(name, el('td', member.allianceRank || 'Not recorded'));
      for (const field of ['power', 'hqLevel', 'kills', 'profession']) row.append(el('td', member[field] == null ? '—' : Number.isFinite(Number(member[field])) ? Number(member[field]).toLocaleString() : String(member[field])));
      body.append(row);
    }
    table.append(body); wrap.replaceChildren(table);
    if (!visible.length) wrap.append(el('p', 'No recorded members match. Clear the search or choose All ranks.'));
  }
  rank.onchange = sort.onchange = render; controls.append(rankLabel, sortLabel, count); host.append(controls, wrap); render();
}
