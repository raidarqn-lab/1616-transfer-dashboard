import {validateCatalog} from './catalog-validation.mjs';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {portalPages,portalSources} from './portal-theme-audit.mjs';
import {HUB_LANGUAGES} from '../hub-i18n-core.mjs';
const root=new URL('../',import.meta.url),read=file=>fs.readFile(new URL(file,root),'utf8');
export async function languageInventory(){
 const files=[...portalPages,...(await portalSources()).scripts,'deployment/r4-point-form.json','backend/r4-responsibilities-selected-nvsp.sql'];
 return Object.fromEntries(await Promise.all([...new Set(files)].sort().map(async file=>[file,createHash('sha256').update(await read(file)).digest('hex')])));
}
export async function auditPortalLanguages(){
 const errors=[],source=JSON.parse(await read('locales/hub/source.json'));
 for(const language of Object.keys(HUB_LANGUAGES).filter(code=>code!=='en')){
  try{const catalog=JSON.parse(await read('locales/hub/'+language+'.json'));errors.push(...validateCatalog(source,catalog).map(error=>language+': '+error));}
  catch(error){errors.push(language+': language pack could not be read: '+error.message);}
 }
 const reviewed=JSON.parse(await read('locales/hub/reviewed-sources.json')),current=await languageInventory();
 for(const file of new Set([...Object.keys(reviewed),...Object.keys(current)]))if(reviewed[file]!==current[file])errors.push('Translation review required: '+file);
 return errors;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 if(process.argv.includes('--record-review')){await fs.writeFile(new URL('locales/hub/reviewed-sources.json',root),JSON.stringify(await languageInventory(),null,2)+'\n');console.log('Recorded reviewed portal source inventory.');}
 else {const errors=await auditPortalLanguages();if(errors.length){console.error(errors.slice(0,12).join('\n')+(errors.length>12?'\n... '+(errors.length-12)+' more translation gaps.':''));process.exitCode=1;}else console.log('All portal languages have complete catalogs, valid placeholders, and reviewed source coverage.');}
}
