import {profileFlagChoices,profileFlagInfo} from './profile-flags.mjs?v=2';
import {profileFlagRegionLabel} from './profile-flag-badge.mjs?v=2';
export const UNRECOGNIZED_PROFILE_FLAG='__unrecognized__';
const localeFor=doc=>doc?.documentElement?.lang||'en';
const translateFor=doc=>text=>(doc?.defaultView?.NovaHubI18n||globalThis.NovaHubI18n)?.t(text)||text;
function paintFlagSelect(select,locale=localeFor(select.ownerDocument),value=select.value){
 const doc=select.ownerDocument,t=translateFor(doc),allLabel=select.getAttribute('data-profile-flag-all'),unknownLabel=select.getAttribute('data-profile-flag-unknown'),selected=value===UNRECOGNIZED_PROFILE_FLAG&&unknownLabel?value:profileFlagInfo(value)?.code||'';
 const choices=profileFlagChoices().map(info=>({code:info.code,label:profileFlagRegionLabel(info,{locale,translate:t})}));
 choices.sort((a,b)=>a.label.localeCompare(b.label,locale)||a.code.localeCompare(b.code));
 select.replaceChildren();
 const placeholder=doc.createElement('option');placeholder.value='';placeholder.textContent=t(allLabel||'Choose a flag');placeholder.disabled=!allLabel;select.append(placeholder);
 if(unknownLabel){const option=doc.createElement('option');option.value=UNRECOGNIZED_PROFILE_FLAG;option.textContent=t(unknownLabel);select.append(option);}
 for(const choice of choices){const option=doc.createElement('option');option.value=choice.code;option.textContent=`${choice.label} (${choice.code})`;select.append(option);}
 select.value=selected;select.lang=locale;select.setAttribute('aria-label',t(select.getAttribute('data-profile-flag-label')||'Filter value'));
}
export function createProfileFlagSelect({value='',allLabel='',unknownLabel='',ariaLabel='Filter value',document:doc=globalThis.document}={}){
 const select=doc.createElement('select');select.setAttribute('data-profile-flag-select','');select.setAttribute('translate','no');select.setAttribute('data-profile-flag-label',ariaLabel);
 if(allLabel)select.setAttribute('data-profile-flag-all',allLabel);if(unknownLabel)select.setAttribute('data-profile-flag-unknown',unknownLabel);
 paintFlagSelect(select,localeFor(doc),value);return select;
}
export function refreshProfileFlagSelects(root=globalThis.document,locale=localeFor(root?.ownerDocument||root)){
 for(const select of root?.querySelectorAll?.('[data-profile-flag-select]')||[])paintFlagSelect(select,locale);
}
const sortOptions=[['name','Player name'],['server','Server'],['alliance','Alliance'],['allianceRank:asc','Member Rank (R1–R5)'],['allianceRank:desc','Member Rank (R5–R1)'],['profileFlag:asc','Profile flag (A–Z)'],['profileFlag:desc','Profile flag (Z–A)']];
export function createDirectorySortSelect(prefs,onChange,{document:doc=globalThis.document}={}){
 const select=doc.createElement('select');select.setAttribute('aria-label','Sort all players');
 for(const [value,label] of sortOptions){const option=doc.createElement('option');option.value=value;option.textContent=label;if(value.startsWith('profileFlag:'))option.title='Profile flags are sorted by English name; unrecognized flags appear last.';select.append(option);}
 select.value=['profileFlag','allianceRank'].includes(prefs.sort)?prefs.sort+':'+(prefs.direction==='desc'?'desc':'asc'):prefs.sort;
 const describe=()=>{select.title=select.value.startsWith('profileFlag:')?'Profile flags are sorted by English name; unrecognized flags appear last.':'';};describe();
 select.onchange=()=>{describe();const [sort,direction='asc']=select.value.split(':');onChange({sort,direction});};return select;
}
globalThis.addEventListener?.('nova-language-change',event=>refreshProfileFlagSelects(globalThis.document,event.detail?.language));
