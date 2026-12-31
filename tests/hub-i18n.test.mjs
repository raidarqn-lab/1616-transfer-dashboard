import {validateCatalog} from '../deployment/catalog-validation.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {HUB_LANGUAGES,preferredLanguage,createTranslator} from '../hub-i18n-core.mjs';
import {PASSPORT_LANGUAGES} from '../passport-edit-core.mjs';
import {filterResponsibilities} from '../r4-activities.mjs';
test('Passport preferences include every hub language plus Indonesian',()=>{
 assert.deepEqual(Object.keys(HUB_LANGUAGES).sort(),['ar','de','en','es','fr','ko','pl','pt','vi','zh-CN','zh-TW']);
 assert.deepEqual([...Object.keys(HUB_LANGUAGES),'id'].sort(),Object.keys(PASSPORT_LANGUAGES).sort());
 assert.equal(PASSPORT_LANGUAGES.id,'Bahasa Indonesia');
});
test('explicit selection wins, browser variants resolve, unsupported values fall back safely',()=>{
 assert.equal(preferredLanguage('ar',['fr-FR']),'ar');assert.equal(preferredLanguage(null,['ja','pt_BR']),'pt');assert.equal(preferredLanguage('unknown',['de-DE']),'de');assert.equal(preferredLanguage(null,['zh']),'zh-CN');
 for(const tag of ['zh-Hant','zh_HK','zh-TW','zh-Hant-MO'])assert.equal(preferredLanguage(null,[tag]),'zh-TW');
 assert.equal(preferredLanguage('zh-TW',['zh-Hans']),'zh-TW');
 assert.equal(preferredLanguage(null,['zh-Hans-CN']),'zh-CN');
});
test('translations retain whitespace, counts, names, and punctuation without interpreting markup',()=>{
 const t=createTranslator({'Save':'Guardar','Assigned to ⟦0⟧':'Asignado a ⟦0⟧','⟦0⟧ players':'⟦0⟧ jugadores','Published':'Publicado','Completed':'Completado'});
 assert.equal(t(' Save '),' Guardar ');assert.equal(t('Assigned to <b>Nikki86</b>'),'Asignado a <b>Nikki86</b>');assert.equal(t('123 players'),'123 jugadores');assert.equal(t('Published · Completed'),'Publicado · Completado');assert.equal(t('Nikki86'),'Nikki86');
});
test('specific templates win over generic templates and placeholders may reorder',()=>{
 const t=createTranslator({'Assign ⟦0⟧':'Z ⟦0⟧','Assign ⟦0⟧ to ⟦1⟧':'⟦1⟧ ← ⟦0⟧'});
 assert.equal(t('Assign Nikki86 to Monday'),'Monday ← Nikki86');
});
test('missing translations and damaged placeholders cannot pass catalog validation',()=>{
 const source={'Save':[],'⟦0⟧ of ⟦1⟧':[]};
 assert.equal(validateCatalog(source,{'Save':'Guardar','⟦0⟧ of ⟦1⟧':'⟦1⟧ / ⟦0⟧'}).length,0);
 assert.equal(validateCatalog(source,{'⟦0⟧ of ⟦1⟧':'⟦0⟧'}).length,2);
});
test('translated role terms and bullet duties are searchable without changing stored roles',()=>{
 const roles=[{title:'Alliance Trains',duties:'- Publish the schedule.',lead:'Nikki86'},{title:'Research',lead:'Mary'}];const before=structuredClone(roles);
 const t=createTranslator({'Alliance Trains':'Trenes de alianza','Publish the schedule.':'Publicar el horario.'});
 assert.deepEqual(filterResponsibilities(roles,'horario',false,t),[roles[0]]);assert.deepEqual(filterResponsibilities(roles,'trenes',false,t),[roles[0]]);assert.deepEqual(filterResponsibilities(roles,'nikki',false,t),[roles[0]]);assert.deepEqual(roles,before);
});
test('prototype names remain plain text and dates use the selected locale',()=>{
 const t=createTranslator({},{language:'es'});assert.equal(t('constructor'),'constructor');assert.equal(t('__proto__'),'__proto__');assert.equal(t('Dec 11, 2026'),new Intl.DateTimeFormat('es',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date('2026-12-11T00:00:00Z')));
});
test('separated labels translate while full dynamic messages retain their templates',()=>{
 const t=createTranslator({'⟦0⟧-day cooldown · performance & R4 rotation':'Espera de ⟦0⟧ días · rendimiento y rotación R4','Edit VIP':'Editar VIP','Monday':'Lunes','Awards Train':'Tren de premios'});
 assert.equal(t('14-day cooldown · performance & R4 rotation'),'Espera de 14 días · rendimiento y rotación R4');
 assert.equal(t('Edit VIP · Monday · Awards Train'),'Editar VIP · Lunes · Tren de premios');
});

test('both Chinese planner catalogs include matching interpolation tokens',async()=>{
 // Planner catalogs live in the built language chunks (NovaPVP source, src/i18n/zh-CN.ts and zh-TW.ts).
 const {readdirSync,readFileSync}=await import('node:fs');
 const folder=new URL('../vendor/nvsp/',import.meta.url);
 const catalog=code=>{const file=readdirSync(folder).find(f=>f.startsWith(code+'-')&&f.endsWith('.js'));
  return Object.fromEntries(Array.from(readFileSync(new URL(file,folder),'utf8').matchAll(/"([\w.-]+)":`((?:\\.|[^`])*)`/g),([,k,v])=>[k,v]));};
 const cn=catalog('zh-CN'),tw=catalog('zh-TW');
 assert.deepEqual(Object.keys(cn),Object.keys(tw));
 assert.equal(cn['nav.board'],'分组看板');
 assert.equal(tw['nav.board'],'分組看板');
 for(const [key,value] of Object.entries(cn)){
  assert.ok(value.trim()&&tw[key].trim(),key);
  const tokens=s=>s.match(/\{[\w.-]+\}/g)?.sort()||[];
  assert.deepEqual(tokens(value),tokens(tw[key]),key);
 }
});

test('planner builds retain localized starter and substitute totals and averages',async()=>{
 const {readdirSync,readFileSync}=await import('node:fs');
 const {squadStrength,squadPowerRows}=await import('../squad-power-summary.mjs');
 const folder=new URL('../vendor/nvsp/',import.meta.url);
 const board=readdirSync(folder).find(file=>/^Board-.*\.js$/.test(file));
 const source=readFileSync(new URL(board,folder),'utf8');
 assert.match(source,/squadPowerRows\(/,'Check the new NovaPVP build for both averages before replacing the portal adapter');
 const empty=squadStrength({start:[],sub:[]},()=>{throw Error('Empty lane');});
 for(const language of Object.keys(HUB_LANGUAGES)){
  const rows=squadPowerRows(empty,language==='pt'?'pt-BR':language,'team',String);
  const labels=rows.slice(0,4).map(([label])=>label);
  assert.equal(new Set(labels).size,4);
  assert.ok(labels.every(label=>label.trim()&&!/[ΣØ]/.test(label)));
  if(language!=='en')assert.ok(!labels.includes('Avg subs'),language);
 }
});

test('train roles and event labels use the in-game sense in every Hub language', async()=>{
 const {readFileSync}=await import('node:fs');
 // Offline spot checks from locale 23781. IDs 458542, 370027, 458079 and alliance_star_name_10002.
 const conductor={pl:'Konduktor',es:'Conductor',pt:'Condutor',fr:'Conducteur',de:'Zugführer',vi:'Tàu Trưởng',
  ko:'열차 차장',ar:'رئيس القطار','zh-CN':'列车长','zh-TW':'列車長'};
 for(const language of Object.keys(HUB_LANGUAGES).filter(c=>c!=='en')){
  const catalog=JSON.parse(readFileSync(new URL('../locales/hub/'+language+'.json',import.meta.url),'utf8'));
  const t=createTranslator(catalog,{language});
  assert.equal(t('Conductor'),conductor[language]);
  const description=t('Conductor: Player789');
  assert.ok(description.includes(conductor[language])&&description.includes('Player789'),language);
  if(language==='de')assert.equal(t('Radar Training'),'Radaraufgaben');
  if(language==='ko')assert.equal(t('Mercenary Factory'),'용병소');
  if(language==='zh-TW')assert.equal(t('Alliance Champion'),'同盟對決之星');
  if(language==='ar')assert.equal(t('Train'),'قطار');
 }
});

test('Member Rank is distinct from leaderboard rank and keeps R-levels and player names intact',async()=>{
 const {readFileSync}=await import('node:fs');
 const {profileMatches}=await import('../player-record-ui.mjs');
 const {columnsFor}=await import('../standings-model.mjs');
 assert.deepEqual(columnsFor('members').slice(0,3),[['rank','Position'],['name','Player'],['role','Member Rank']]);
 assert.deepEqual(columnsFor('overlord')[0],['rank','Rank']);
 const choices=[['all','Overview']];
 for(const q of ['rank','alliance rank','member rank','r3+','r5']){
  const matches=profileMatches(choices,q).filter(m=>m.label==='Member Rank');
  assert.deepEqual(matches.map(m=>m.target),['allianceRank'],q);
 }
 for(const language of Object.keys(HUB_LANGUAGES).filter(c=>c!=='en')){
  const catalog=JSON.parse(readFileSync(new URL('../locales/hub/'+language+'.json',import.meta.url),'utf8'));
  const t=createTranslator(catalog,{language}),label=t('Member Rank');
  assert.notEqual(label,t('Rank'),language);
  assert.notEqual(label,t('Position'),language);
  assert.deepEqual(profileMatches(choices,label,t).map(m=>m.target),['allianceRank'],language);
  for(const key of ['Member Rank','Member Rank:','Member Rank not recorded','All member ranks','Sort by Member Rank','Sort by Member Rank, ascending','Sort by Member Rank, descending']){
   assert.equal(t(key),catalog[key],language);
   assert.notEqual(t(key),key,language);
  }
  assert.equal(t('Member Rank for Sky R3'),catalog['Member Rank for ⟦0⟧'].replace('⟦0⟧','Sky R3'),language);
  for(const range of ['R1–R5','R5–R1'])assert.ok(t('Member Rank ('+range+')').includes(range),language);
 }
});

test('Polish game labels use the railway meaning and retain dynamic values',async()=>{
 const catalog=JSON.parse((await import('node:fs')).readFileSync(new URL('../locales/hub/pl.json',import.meta.url),'utf8'));
 const t=createTranslator(catalog,{language:'pl'});
 assert.equal(preferredLanguage(null,['pl-PL']),'pl');
 assert.equal(preferredLanguage('de',['pl-PL']),'de');
 for(const [key,label] of Object.entries({'Alliance Train':'Pociąg Sojuszu',Train:'Pociąg',Conductor:'Konduktor','Alliance Duel':'Pojedynek Sojuszu','Radar Training':'Szkolenie radarowe','Canyon Storm':'Burza w kanionie','Desert Storm':'Pustynna burza'}))assert.equal(t(key),label);
 assert.equal(t('Conductor: Łukasz'),'Konduktor: Łukasz');
 for(const [key,value] of Object.entries(catalog)){
  assert.deepEqual(value.match(/\d/g),key.match(/\d/g),key);
  assert.doesNotMatch(value,/\{C:|<unk>|@ dig|@@/);
 }
});
