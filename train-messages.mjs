import {departureDay,departureSlot,byDeparture,mixedTimes,customTimes,departureTime} from './train-departures.mjs?v=times-1';
import {normalizeTrainRows, trainLabel, isGoldenHammer} from './train-schedule.mjs?v=golden-hammer-1';
export const trainTimes='Server time · Awards 00:00 (reset) · Rotation 06:00';
export const departureFor=value=>{
 const time=departureTime(typeof value==='object'?value:{slot:value});
 return time+' server time'+(time==='00:00'?' (reset)':'');
};
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const clean = value => String(value ?? '').trim();
const dateFor = (week, day) => {
  const date = new Date(week + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + day);
  return date.toISOString().slice(0, 10);
};

// Only schedule details intended for members belong in these copyable messages.
export function buildTrainMessage({week, rows = [], players = [], kind = 'weekly', day = 0, slot = 1, departure = ''}) {
  const assignments = normalizeTrainRows(rows).sort(byDeparture);
  const mixed=mixedTimes(assignments)||customTimes(assignments);
  const lookup = new Map(players.map(player => [player.key, player.name]));
  const conductor = row => row.playerKey ? clean(lookup.get(row.giftPlayerKey || row.playerKey) || row.giftName || row.name) || 'To be announced' : 'To be announced';
  const gift = row => row.giftPlayerKey ? 'Gift from '+clean(lookup.get(row.playerKey)||row.name) : '';
  const detail = row => [
    gift(row),
    `Conductor: ${conductor(row)}`,
    `VIP: ${row.vipPlayerKey ? clean(lookup.get(row.vipPlayerKey) || row.vipName) || 'To be announced' : 'To be announced'}`,
    clean(row.award) ? `Award: ${clean(row.award)}` : '',
    clean(row.reason) ? `Reason: ${clean(row.reason)}` : '',
  ].filter(Boolean).join('\n');
  const row = assignments.find(item => departureDay(item) === day && departureSlot(item) === slot);
  const timing = clean(departure) ? `Departure: ${clean(departure)}` : kind==='conductor'?departureFor(row||slot):mixed?'Server time':trainTimes;
  const inline = value => clean(value).replace(/\s+/g, ' ');
  const daily = index => assignments.filter(row => departureDay(row) === index).map(row => {
    const prefix=mixed?departureTime(row)+' · ':'';
    const name=inline(conductor(row))+(gift(row)?' ('+inline(gift(row))+')':'');
    if(row.slot===2)return prefix+`Alliance Rotation Train - ${name}${isGoldenHammer(row)?' (Golden Hammer Award)':''}`;
    const reason=row.playerKey?inline(row.reason)||inline(row.award):'';
    return prefix+`Alliance Awards Train - ${name}${reason?' ('+reason+')':''}`;
  }).join('\n');
  if (kind === 'weekly') {
    return [timing,...days.map((name,index)=>`${name}\n${daily(index)}`)].filter(Boolean).join('\n\n');
  }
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
  return [timing,`${days[day]}\n${daily(day)}`].filter(Boolean).join('\n\n');
}
