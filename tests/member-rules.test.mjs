import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const bundle=JSON.parse(await read('member-guides.json'));
const languages=['ar','de','en','es','fr','id','ko','pt','vi','zh-CN','zh-TW'];
test('published member guides cover every language with aligned anchors and live cooldown',()=>{
 assert.equal(bundle.schemaVersion,1);assert.deepEqual(Object.keys(bundle.translations).sort(),languages);
 for(const lang of languages){assert.match(bundle.translations[lang].train,/00:00.*06:00/);for(const topic of ['train','pvp']){const text=bundle.translations[lang][topic];assert.equal((text.match(/^## /gm)||[]).length,6,lang+topic);assert.ok(text.length>500);if(lang!=='en')assert.notEqual(text,bundle.translations.en[topic]);}assert.equal((bundle.translations[lang].train.match(/\{cooldownDays\}/g)||[]).length,1);}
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
test('Hold duration and separate Storm bans are clear in the shared guides',async()=>{
 const {train,pvp}=bundle.translations.en;
 assert.match(train,/two separate days/);
 assert.match(train,/one full rotation of eligible alliance members/);
 assert.match(train,/full rotation starts when your next regular turn comes up/);
 assert.match(pvp,/Desert Storm ban applies only to Desert Storm/);
 assert.match(pvp,/Canyon Storm ban applies only to Canyon Storm/);
 for(const lang of languages)assert.match(bundle.translations[lang].pvp,/60[\s\S]*14/,lang);
 const hold=train.split('\n').find(line=>line.includes('one full rotation of eligible alliance members'));
 assert.ok((await read('train-rules.md')).includes(hold));
 for(const path of ['train-dashboard.js','nova-bounty-review.js'])assert.ok((await read(path)).includes(hold.slice(2).replaceAll('**','')),path);
});
