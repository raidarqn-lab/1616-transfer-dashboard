// Use the planner's own effective first-squad power (including its estimates).
// An empty slot isn't a zero-power player. Divide before compact formatting.
function lanePower(ids, powerFor) {
  let sum = 0;
  let estimated = false;
  for (const id of ids) {
    const power = powerFor(id);
    sum += power.value ?? 0;
    estimated ||= power.estimated;
  }
  return { sum, average: ids.length ? sum / ids.length : null, estimated };
}

export function squadStrength(team, powerFor) {
  const start = lanePower(team.start, powerFor);
  const sub = lanePower(team.sub, powerFor);
  return { start, sub, total: start.sum + sub.sum, estimated: start.estimated || sub.estimated };
}

// The last label already comes from the planner's localized board.teamTotal.
const labels = {pl:["Całkowita liczba startów", "Przystawki Avg", "Suma łodzi podwodnych", "Podłoże Avg"],

  en: ['Total starters', 'Avg starters', 'Total subs', 'Avg subs'],
  de: ['Start gesamt', 'Start im Schnitt', 'Ersatz gesamt', 'Ersatz im Schnitt'],
  es: ['Total titulares', 'Media titulares', 'Total suplentes', 'Media suplentes'],
  fr: ['Total titulaires', 'Moy. titulaires', 'Total remplaçants', 'Moy. remplaçants'],
  'pt-BR': ['Total titulares', 'Média titulares', 'Total reservas', 'Média reservas'],
  vi: ['Tổng chính thức', 'TB chính thức', 'Tổng dự bị', 'TB dự bị'],
  ko: ['선발 합계', '선발 평균', '후보 합계', '후보 평균'],
  ar: ['مجموع الأساسيين', 'متوسط الأساسيين', 'مجموع البدلاء', 'متوسط البدلاء'],
  'zh-CN': ['首发总战力', '首发平均战力', '替补总战力', '替补平均战力'],
  'zh-TW': ['首發總戰力', '首發平均戰力', '替補總戰力', '替補平均戰力']
};

export function squadPowerRows(strength, language, teamLabel, format) {
  const { start, sub, total, estimated } = strength;
  const [startSum, startAvg, subSum, subAvg] = labels[language] ?? labels.en;
  const display = (value, approximate) => (approximate ? '≈ ' : '') + format(value);
  return [
    [startSum, display(start.sum, start.estimated)],
    [startAvg, display(start.average, start.estimated)],
    [subSum, display(sub.sum, sub.estimated)],
    [subAvg, display(sub.average, sub.estimated)],
    [teamLabel, display(total, estimated)]
  ];
}
