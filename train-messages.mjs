const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const clean = value => String(value ?? '').trim();
const dateFor = (week, day) => {
  const date = new Date(week + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + day);
  return date.toISOString().slice(0, 10);
};

// Only schedule details intended for members belong in these copyable messages.
export function buildTrainMessage({week, rows = [], players = [], kind = 'weekly', day = 0, departure = ''}) {
  const lookup = new Map(players.map(player => [player.key, player.name]));
  const conductor = row => row.playerKey ? clean(lookup.get(row.playerKey) || row.name) || 'To be announced' : 'To be announced';
  const backup = row => row.backupKey ? clean(lookup.get(row.backupKey)) || 'To be confirmed' : 'To be confirmed';
  const detail = row => [
    `Conductor: ${conductor(row)}`,
    `Backup: ${backup(row)}`,
    clean(row.award) ? `Award: ${clean(row.award)}` : '',
    clean(row.reason) ? `Reason: ${clean(row.reason)}` : '',
  ].filter(Boolean).join('\n');
  const timing = clean(departure) ? `Departure: ${clean(departure)}` : '';
  if (kind === 'weekly') {
    const entries = days.map((name, index) => {
      const row = rows.find(item => item.day === index) || {day: index};
      return `${name} · ${dateFor(week, index)}\n${detail(row)}`;
    });
    return [`NvSP train schedule · ${week} – ${dateFor(week, 6)}`, timing, ...entries].filter(Boolean).join('\n\n');
  }
  const row = rows.find(item => item.day === day) || {day};
  const heading = `${days[day]} · ${dateFor(week, day)}`;
  if (kind === 'conductor') {
    if (!row.playerKey || conductor(row) === 'To be announced') return '';
    return [
      `Hi ${conductor(row)}, you’re assigned to NvSP’s train on ${heading}.`,
      timing,
      detail(row),
      'Please confirm you can run the train. If you’re unavailable, let R4 know so we can arrange cover.',
    ].filter(Boolean).join('\n\n');
  }
  return [`NvSP train · ${heading}`, timing, detail(row)].filter(Boolean).join('\n\n');
}
