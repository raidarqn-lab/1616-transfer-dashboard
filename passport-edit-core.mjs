export const PASSPORT_LANGUAGES={pl:'Polski',en:'English',ar:'العربية',fr:'Français',de:'Deutsch',es:'Español',pt:'Português',ko:'한국어','zh-CN':'简体中文','zh-TW':'繁體中文',vi:'Tiếng Việt',id:'Bahasa Indonesia'};
// Game language recognition is independent of manual Passport choices and Hub locales.
export const PLAYER_LANGUAGES={...PASSPORT_LANGUAGES,ru:'Русский',ja:'日本語',nl:'Nederlands',it:'Italiano',tr:'Türkçe'};
export const SQUAD_TYPES=['Tank','Aircraft','Missile','Mixed'];
export function wholeNumber(value,label,{min=0,max=999999999}={}){
 const text=String(value??'').trim();
 if(!/^\d+$/.test(text)||!Number.isSafeInteger(Number(text))||Number(text)<min||Number(text)>max)throw Error(`${label}: enter a whole number from ${min.toLocaleString()} to ${max.toLocaleString()}.`);
 return Number(text);
}
// Native number arrows step from min. Keep any sub-0.01M points in that
// base so precise saved or typed powers stay valid and survive up/down.
export function alignSquadPower(input){
 const points=Math.round(Number(input.value)*1e6);
 const remainder=points>0?points%10000:0;
 input.min=String((remainder||10000)/1e6);
}

export function configureSquadPower(input){
 input.inputMode='decimal';
 input.step='0.01';
 alignSquadPower(input);
 input.addEventListener('input',()=>alignSquadPower(input));
}

export function powerFromMillions(value,label){
 const text=String(value??'').trim();
 if(!/^\d+(\.\d{1,6})?$/.test(text))throw Error(`${label}: enter power in millions, for example 54.92.`);
 const power=Math.round(Number(text)*1e6);
 if(!Number.isSafeInteger(power)||power<=0||power>999999999999)throw Error(`${label}: enter power greater than zero, in millions.`);
 return power;
}
export function snapshotChanges(current,values,{gameLanguage=false}={}){
 if(!current)throw Error('This player has not submitted a Passport yet.');
 const data={coupons:wholeNumber(values.coupons,'Coupons'),totalHeroPower:wholeNumber(values.totalHeroPower,'Total hero power',{min:1,max:999999999999}),profession:values.profession,preferredLanguage:values.preferredLanguage,winWinUnlocked:values.profession==='Engineer'&&values.winWinUnlocked===true,
  squads:values.squads.map((s,i)=>i===3&&s===null?null:{type:s?.type,power:powerFromMillions(s?.power,`Squad ${i+1}`)})};
 if(data.squads.length!==4||data.squads.some((s,i)=>!(i===3&&s===null)&&!SQUAD_TYPES.includes(s?.type)))throw Error('Choose a type for each squad.');
 if(gameLanguage)delete data.preferredLanguage;
 if(!['Engineer','War Leader'].includes(data.profession)||(!gameLanguage&&!Object.hasOwn(PASSPORT_LANGUAGES,data.preferredLanguage)))throw Error('Choose a profession and preferred language.');
 for(const [key,label,max] of [['professionLevel','Profession level',1000],['kills','Kills',1000000000000000],['hqLevel','HQ level',100]])if(Object.hasOwn(values,key))data[key]=String(values[key]??'').trim()===''?null:wholeNumber(values[key],label,{max});
 return changedFields(current,data);
}
export function changedFields(current,values){return Object.fromEntries(Object.entries(values).filter(([key,value])=>JSON.stringify(current?.[key])!==JSON.stringify(value)));}
// Stored willingness is boolean; member validation accepts yes/no input.
export function planningInput(planning){const value=structuredClone(planning);delete value.updatedAt;value.willing=value.willing===true||value.willing==='yes'?'yes':'no';return value;}

// The shared record stores THP in millions; the Passport uses full units.
export function profileStatsFromPassport(current){
 const result={};if(!current)return result;
 for(const [source,target] of [['totalHeroPower','power'],['professionLevel','profession'],['kills','kills'],['hqLevel','hqLevel']])if(Object.hasOwn(current,source))result[target]=current[source]==null?null:source==='totalHeroPower'?current[source]/1e6:current[source];
 return result;
}
