import test from 'node:test';
import {TRAIN_PENALTY_START,DEFAULT_HOLD_MAX,DEFAULT_CONSERVE_MAX} from '../vs-daily-limits.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const bundle=JSON.parse(await read('member-guides.json'));
const languages=['ar','de','en','es','fr','id','ko','pl','pt','vi','zh-CN','zh-TW'];
test('published member guides cover every language with aligned anchors and live cooldown',()=>{
 assert.equal(bundle.schemaVersion,1);assert.deepEqual(Object.keys(bundle.translations).sort(),languages);
 for(const lang of languages){assert.match(bundle.translations[lang].train,/00:00.*06:00/);for(const topic of ['train','pvp']){const text=bundle.translations[lang][topic];assert.equal((text.match(/^## /gm)||[]).length,topic==="train"?7:6,lang+topic);assert.ok(text.length>500);if(lang!=='en')assert.notEqual(text,bundle.translations.en[topic]);}assert.equal((bundle.translations[lang].train.match(/\{cooldownDays\}/g)||[]).length,1);}
 assert.match(bundle.translations.en.train,/Golden Hammer Award/);assert.match(bundle.translations.en.pvp,/Seated/);assert.doesNotMatch(bundle.translations.en.pvp,/Seeded/);
});
test('scheduler policy changes require review of shared member guidance',async()=>{
 const reviewed=JSON.parse(await read('member-rule-policy.json'));
 for(const [path,hash] of Object.entries(reviewed)){assert.equal(createHash('sha256').update(await read(path)).digest('hex'),hash,path+': review member-guides.json in all languages before updating the policy fingerprint');}
});
test('a changed guide updates every translation together',{skip:!process.env.GITHUB_BASE_REF},async()=>{
 const {execFileSync}=await import('node:child_process');
 let previous;
 try{previous=JSON.parse(execFileSync('git',['show','origin/'+process.env.GITHUB_BASE_REF+':member-guides.json'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}));}catch{return;}// First publication has no previous bundle.
 for(const topic of ['train','pvp']){
  const changed=languages.filter(lang=>previous.translations[lang]?.[topic]!==bundle.translations[lang][topic]);
  if(changed.includes('en'))assert.deepEqual(changed.sort(),languages,topic+': publish every translation with the English policy update');
 }
});
test('Train consequences and separate Storm bans are clear in the shared guides',async()=>{
 const {train,pvp}=bundle.translations.en;
 assert.match(train,/Move to the back only when suspended, at most once per week/);
 assert.match(train,/If already last, you stay last/);
 assert.match(train,/Approved exemptions apply/);
 assert.match(pvp,/Desert Storm ban applies only to Desert Storm/);
 assert.match(pvp,/Canyon Storm ban applies only to Canyon Storm/);
 for(const lang of languages)assert.match(bundle.translations[lang].pvp,/60[\s\S]*14/,lang);
 const rules=await read('train-rules.md');
 for(const title of ['Daily limits','What counts?','06:00 queue.','Win (conserve)']){
  const line=train.split('\n').find(line=>line.startsWith('- **'+title));
  assert.ok(line&&rules.includes(line),title);
 }
 assert.equal(TRAIN_PENALTY_START,'2026-12-21');
 assert.match(train,/above an applicable cap/);
 for(const lang of languages){
  const guide=bundle.translations[lang].train;
  assert.ok(guide.includes('2026-12-28'),lang);
  for(const max of [DEFAULT_HOLD_MAX,DEFAULT_CONSERVE_MAX]){
   const label=/^(ko|zh-)/.test(lang)?(max/10000).toLocaleString('en-US'):String(max/1000000);
   assert.ok(guide.includes(label),lang+' '+label);
  }
  assert.doesNotMatch(guide,/14(?:[ ,]?0{2,3}| ?M| triệu| juta| مليون)/,lang);
 }
 // The train queue and VS editor now use short versions of the shared rule.
 const dashboard=await read('train-dashboard.js');
 const policy='One isolated VS or donation violation brings a warning. Repeated violations move you to the back of the queue once that week and suspend all Awards Trains for 7, 14 or 21 days from Monday.';
 for(const file of ['train-dashboard.js','vs-plan-editor.mjs','vs-train-protection.mjs','hub-overview.mjs','portal-reminders.mjs'])assert.ok((await read(file)).includes(policy),file);
 assert.ok((await read('train-awards-picker.mjs')).includes('Check all six scores. One day outside the daily limits rules out this award.'));
 assert.ok((await read('vs-plan-editor.mjs')).includes('Stay within the limits all six days. The best saver from the last recorded Save Week among qualifiers wins.'));
 assert.match(dashboard,/overLabel/);
 assert.match(await read('nova-bounty-review.js'),/editStrategy=\(\)=>openVsPlanEditor\(/);
});

test('Conserve qualifies on six days and compares the last recorded Save Week',async()=>{
 const rules=await read('train-rules.md'),train=bundle.translations.en.train;
 assert.match(train,/Win \(conserve\).*Monday through Saturday.*disqualifies you\.\n- Among qualifiers,.*last recorded Save Week wins/);
 assert.match(train,/Win \(push\).*highest eligible/);
 for(const line of train.split(/^## /m)[3].trim().split('\n').slice(1))assert.ok(rules.includes(line),line);
 for(const [lang,guide] of Object.entries(bundle.translations)){
  const lines=guide.train.split(/^## /m)[3].match(/^- .+$/gm);
  assert.equal(lines.length,6,lang);
  assert.equal(new Set(lines).size,6,lang);
 }
});

test('All members can find the following-week Awards exclusion next to cooldowns',async()=>{
 for(const [lang,guide] of Object.entries(bundle.translations)){
  assert.match(guide.train,/\{cooldownDays\}[^\n]*\n- \*\*[^\n]*[^\n]*4/,lang);
 }
 const rule=bundle.translations.en.train.split('\n').find(line=>line.startsWith('- **All Awards Trains.'));
 assert.match(rule,/warning for 4 weeks.*No suspension or queue change.*including weekends.*following Monday.*Existing bookings stand/);
 assert.ok((await read('train-rules.md')).includes(rule));
});
test('the member guide and Hub describe the same weekly Awards limit and weekend swap',async()=>{
 const guide=bundle.translations.en.train;
 const rules=await read('train-rules.md');
 for(const text of [guide,rules,await read('train-dashboard.js'),await read('train-tour.mjs')]){
  assert.match(text,/Leadership Rotation members can conduct one Awards Train from Monday through Sunday, including weekend turns/);
  assert.match(text,/The 06:00 Rotation Train and VIP seats are separate/);
  assert.doesNotMatch(text,/One Awards train per member per week/);
  assert.match(text,/next week’s leader for the same day if both qualify/);
  assert.doesNotMatch(text,/also win a weekday award that week/);
 }
 for(const line of guide.split('\n').filter(line=>line.includes('Leadership Rotation members can conduct')||line.includes('next week’s leader')))assert.ok(rules.includes(line));
});

test('the long train guide shows the Passport path, donation threshold and rolling four-week escalation',()=>{
 for(const [lang,guide] of Object.entries(bundle.translations)){
  const sections=guide.train.split(/^## /m);
  const path=sections[2].trimEnd().split('\n').at(-1);
  assert.equal(path.match(/\*\*[^*]+\*\*/g)?.length,3,lang);
  assert.ok(sections[5].includes(path),lang);
  assert.match(sections[5],/35[., ]000/,lang);
  for(const duration of ['7','14','21'])assert.ok(sections[7].includes(duration),lang+duration);
  assert.ok(sections[7].includes(path),lang);
 }
 assert.match(bundle.translations.en.train,/Daily brief.*My eligibility.*Request a review/);
});
