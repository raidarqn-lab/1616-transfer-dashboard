// Prefill only verified, recent ledger evidence. An incident alone never
// determines a suspension length, an escalation, or a train position.
function validDay(day){
 return typeof day==='string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day);
}
export function suggestions(entries,today){
 if(!validDay(today)||!Array.isArray(entries))return [];
 const reasons={absent:'no-show',withdrawn:'late-withdrawal',signup:'missed-signup'};
 const result=new Map();
 for(const entry of entries){
  if(!entry||entry.reversed||!entry.automatic||!validDay(entry.day)||entry.day>today||
     Date.parse(today)-Date.parse(entry.day)>=14*86400000)continue;
  const match=/^(canyon|desert)-(absent|withdrawn|signup)$/.exec(entry.category);
  if(!match)continue;
  const [,category,kind]=match;
  if(!result.has(category)||result.get(category).incidentOn<entry.day)
   result.set(category,{category,reason:reasons[kind],incidentOn:entry.day});
 }
 return [...result.values()];
}
