export function instant(value){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(value))return NaN;
 const day=value.slice(0,10),date=Date.parse(day);
 return Number.isFinite(date)&&new Date(date).toISOString().startsWith(day)?Date.parse(value):NaN;
}
export const minute=60000;
let units;
export function duration(ms,lang){
 const long=ms>=24*60*minute,left=Math.ceil(ms/(long?60*minute:minute));
 if(units?.[0].resolvedOptions().locale!==lang)units=['day','hour','minute'].map(unit=>new Intl.NumberFormat(lang,{style:'unit',unit,unitDisplay:'narrow'}));
 const radix=long?24:60,major=Math.floor(left/radix),minor=left%radix;
 return [major?units[long?0:1].format(major):'',minor?units[long?1:2].format(minor):''].filter(Boolean).join(' ');
}
export function nextChange(end,now){
 const long=end-now>=24*60*minute;
 const step=long?60*minute:minute;
 const left=Math.ceil((end-now)/step);
 return long&&left===24?now+minute:end-(left-1)*step;
}
