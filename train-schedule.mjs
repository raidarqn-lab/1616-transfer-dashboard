export const TRAIN_DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const awards = ['VS Performance','Weekly Donations','Alliance Standout','Dice','Alliance Standout','R4 Rotation','R4 Rotation'];
export const trainKey = row => `${row.day}-${row.slot ?? 1}`;
export const trainLabel = row => (row.slot ?? 1) === 1 ? 'Alliance Train - Awards' : 'Alliance Train - Rotation';
export const trainRowLabel = row => `${TRAIN_DAYS[row.day]} · ${trainLabel(row)}`;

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
    award: slot === 1 ? awards[day] : 'Alliance Rotation',
    playerKey:'', backupKey:'', reason:'', status:'scheduled',
    ...saved.get(`${day}-${slot}`), day, slot,
  })));
}
