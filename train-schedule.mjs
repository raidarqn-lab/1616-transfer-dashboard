import {departureDay} from './train-departures.mjs?v=swaps-1';
import {AWARDS_PLAN} from './train-awards-plan.mjs?v=20261207';
export const TRAIN_DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const awards = AWARDS_PLAN.map(rule=>rule.award);
export const isGoldenHammer = row => Number(row.slot)===2&&(row.day===0||(!Number.isInteger(row.day)&&/^\d{4}-\d{2}-\d{2}$/.test(row.date||'')&&new Date(row.date+'T00:00:00Z').getUTCDay()===1));
export const trainKey = row => `${row.day}-${row.slot ?? 1}`;
export const trainLabel = row => (row.slot ?? 1) === 1 ? 'Awards Train' : 'Alliance Rotation Train';
export const trainRowLabel = row => `${TRAIN_DAYS[departureDay(row)]} · ${trainLabel(row)}`;

// Legacy assignments always become Train 1; never clone a winner into Train 2.
export function normalizeTrainRows(rows = []) {
  if (!Array.isArray(rows)) throw new Error('Train assignments must be a list.');
  const saved = new Map();
  for (const row of rows) {
    if (!row || !Number.isInteger(row.day) || row.day < 0 || row.day > 6 || ![1,2].includes(row.slot ?? 1)) throw new Error('Invalid alliance train slot.');
    const key = trainKey(row);
    if (saved.has(key)) throw new Error('Duplicate alliance train slot.');
    saved.set(key, row);
  }
  return TRAIN_DAYS.flatMap((_, day) => [1,2].map(slot => ({
    award: slot === 1 ? awards[day] : day===0 ? 'Golden Hammer Award' : 'Alliance Rotation',
    playerKey:'', backupKey:'', reason:'', status:'scheduled',
    ...saved.get(`${day}-${slot}`), day, slot,
  }))).map(row=>{
    if(row.slot===1&&row.day>=5){
      if(/^R4 rotation$/i.test(row.award))row.award='Leadership Rotation';
      if(/^R4 (conductor )?rotation[.]?$/i.test(row.reason))row.reason='Leadership Rotation';
    }
    return row;
  });
}
