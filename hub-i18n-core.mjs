// The same eight languages offered by the 1616 application form.
export const HUB_LANGUAGES=Object.freeze({en:'English',es:'Español',pt:'Português',fr:'Français',ar:'العربية',vi:'Tiếng Việt',ko:'한국어',de:'Deutsch'});
export const HUB_LANGUAGE_KEY='nova-portal-language';
export const normalizeCopy=value=>String(value??'').replace(/\s+/g,' ').trim();
export function preferredLanguage(saved,preferences=[]){
 if(Object.hasOwn(HUB_LANGUAGES,saved))return saved;
 for(const tag of preferences){const language=String(tag||'').toLowerCase().replaceAll('_','-').split('-')[0];if(Object.hasOwn(HUB_LANGUAGES,language))return language;}
 return 'en';
}
const escapeRegex=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function placeholders(value){return [...value.matchAll(/⟦(\d+)⟧/g)].map(match=>match[1]).sort();}
export function validateCatalog(source,catalog){
 const errors=[];
 for(const key of Object.keys(source)){
  if(typeof catalog[key]!=='string'||!catalog[key].trim())errors.push('Missing: '+key);
  else if(JSON.stringify(placeholders(key))!==JSON.stringify(placeholders(catalog[key])))errors.push('Placeholders: '+key);
 }
 return errors;
}
export function createTranslator(catalog={}, {language='en'}={}){
 const patterns=Object.entries(catalog).filter(([key])=>key.includes('⟦')&&key.replace(/⟦\d+⟧/g,'').trim().length>=4).map(([source,target])=>{
  const ids=[];let previous=0,pattern='';
  for(const match of source.matchAll(/⟦(\d+)⟧/g)){pattern+=escapeRegex(source.slice(previous,match.index))+'(.*?)';previous=match.index+match[0].length;ids.push(match[1]);}
  pattern+=escapeRegex(source.slice(previous));
  return {expression:new RegExp('^'+pattern+'$','u'),ids,target,weight:source.replace(/⟦\d+⟧/g,'').length};
 }).sort((a,b)=>b.weight-a.weight);
 function translate(value,split=true){
  const original=String(value??''),key=normalizeCopy(original);if(!key)return original;
  let result=Object.hasOwn(catalog,key)?catalog[key]:undefined;
  if(result===undefined&&split&&key.includes(' · ')){const parts=key.split(' · ').map(part=>translate(part,false)).join(' · ');if(parts!==key)result=parts;}
  if(result===undefined&&language!=='en'){const date=key.match(/^(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?) (\d{1,2})(?:, (\d{4}))?$/);if(date){const month=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(date[1].slice(0,3));result=new Intl.DateTimeFormat(language,{month:date[1].length>3?'long':'short',day:'numeric',...(date[3]?{year:'numeric'}:{}),timeZone:'UTC'}).format(new Date(Date.UTC(Number(date[3]||2000),month,Number(date[2]))));}}
  if(result===undefined&&split&&key.includes(' – ')){const parts=key.split(' – ').map(part=>translate(part,false)).join(' – ');if(parts!==key)result=parts;}
  if(result===undefined){for(const {expression,ids,target}of patterns){const match=key.match(expression);if(!match)continue;const args=Object.fromEntries(ids.map((id,i)=>[id,match[i+1]]));result=target.replace(/⟦(\d+)⟧/g,(_,id)=>args[id]);break;}}
  if(result===undefined)return original;
  const leading=original.match(/^\s*/)[0],trailing=original.match(/\s*$/)[0];return leading+result+trailing;
 }
 return translate;
}
