import {normalizeTrainRows, trainLabel} from './train-schedule.mjs?v=train-types-20261206';
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const clean = value => String(value ?? '').trim();
const dateFor = (week, day) => {
  const date = new Date(week + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + day);
  return date.toISOString().slice(0, 10);
};

// Only schedule details intended for members belong in these copyable messages.
export function buildTrainMessage({week, rows = [], players = [], kind = 'weekly', day = 0, slot = 1, departure = ''}) {
  const assignments = normalizeTrainRows(rows);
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
  const daily = index => assignments.filter(row => row.day === index).map(row => `${trainLabel(row)}\n${detail(row)}`).join('\n\n');
  const purchased = 'Purchased: optional daily train; arranged separately.';
  if (kind === 'weekly') {
    const entries = days.map((name, index) => {
      return `${name} · ${dateFor(week, index)}\n${daily(index)}`;
    });
    return [`NvSP train schedule · ${week} – ${dateFor(week, 6)}`, 'Two alliance trains per day. One additional purchasable train is optional.', timing, ...entries].filter(Boolean).join('\n\n');
  }
  const row = assignments.find(item => item.day === day && item.slot === slot);
  const heading = `${days[day]} · ${dateFor(week, day)}`;
  if (kind === 'conductor') {
    if (!row?.playerKey || conductor(row) === 'To be announced') return '';
    return [
      `Hi ${conductor(row)}, you’re assigned to NvSP’s ${trainLabel(row)} on ${heading}.`,
      timing,
      detail(row),
      'Please confirm you can run the train. If you’re unavailable, let R4 know so we can arrange cover.',
    ].filter(Boolean).join('\n\n');
  }
  return [`NvSP trains · ${heading}`, timing, daily(day), purchased].filter(Boolean).join('\n\n');
}
