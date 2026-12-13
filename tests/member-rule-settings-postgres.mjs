import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema nova_evidence_private;
 create table nova_evidence_private.train_settings(id boolean primary key,cooldown_days integer,default_vip_player_key text,rotation_order jsonb);
 insert into nova_evidence_private.train_settings values(true,14,'PRIVATE_VIP','["PRIVATE_QUEUE"]');`);
 const migration=await readFile(new URL('../supabase/migrations/20261211223000_member_rule_settings.sql',import.meta.url),'utf8');
 await db.exec(migration);await db.exec(migration);
 const read=async()=>{await db.exec('set role anon');try{return (await db.query('select public.published_member_rule_settings() as settings')).rows[0].settings;}finally{await db.exec('reset role');}};
 assert.deepEqual(await read(),{cooldownDays:14});
 await db.exec('update nova_evidence_private.train_settings set cooldown_days=0');assert.deepEqual(await read(),{cooldownDays:0});
 await db.exec('update nova_evidence_private.train_settings set cooldown_days=21');assert.deepEqual(await read(),{cooldownDays:21});
 assert.equal((await db.query("select has_table_privilege('anon','nova_evidence_private.train_settings','select') as allowed")).rows[0].allowed,false);
 console.log('Member settings: current values update automatically; only cooldown is public; private table remains inaccessible.');
 // Member level publication must preserve draft privacy and existing section links.
 await db.exec(`create table nova_evidence_private.alliance_guidelines(
  alliance text primary key,guidelines text,published jsonb,translations jsonb,
  revision bigint,updated_at timestamptz,updated_by text);
  create table nova_evidence_private.alliance_guidelines_audit(
   alliance text,actor text,operation text,revision bigint,previous jsonb,next jsonb);`);
 const levels=await readFile(new URL('../supabase/migrations/20261213080400_member_rule_level_minimums.sql',import.meta.url),'utf8');
 const languages=['en','fr','de','es','pt','vi','ko','ar','id','zh-CN','zh-TW'];
 const sample=lang=>({introduction:lang+' intro',guidelines:'## Reference '+lang+'\n\n'+
   ['VS','Donations','Kills','Activity'].map(x=>'- **'+x+'**').join('\n')+'\n\n### Original\n\nKeep '+lang});
 const translations=process.env.RULE_LEVELS_FIXTURE
   ?JSON.parse(await readFile(process.env.RULE_LEVELS_FIXTURE,'utf8')).published.translations
   :Object.fromEntries(languages.map(lang=>[lang,sample(lang)]));
 const initial={...translations.en,translations};
 for(const tag of ['NvSP','WaE'])await db.query(
   'insert into nova_evidence_private.alliance_guidelines values ($1,$2,$3,$4,5)',
   [tag,initial.guidelines,JSON.stringify(initial),JSON.stringify(translations)]);
 const inspect=async tag=>(await db.query('select * from nova_evidence_private.alliance_guidelines where alliance=$1',[tag])).rows[0];
 await db.exec("update nova_evidence_private.alliance_guidelines set guidelines='private draft' where alliance='NvSP'");
 await assert.rejects(db.exec(levels),/unpublished/);
 assert.deepEqual((await inspect('NvSP')).published,initial);
 await db.exec("update nova_evidence_private.alliance_guidelines set guidelines=published->>'guidelines' where alliance='NvSP'");
 await db.exec(levels);await db.exec(levels);
 const updated=await inspect('NvSP');
 assert.equal(updated.revision,6);
 assert.deepEqual(updated.translations,updated.published.translations);
 assert.equal(updated.guidelines,updated.published.guidelines);
 assert.equal(updated.guidelines,updated.translations.en.guidelines);
 assert.deepEqual((await inspect('WaE')).published,initial);
 for(const lang of languages){
  const before=translations[lang],after=updated.translations[lang];
  assert.equal(after.introduction,before.introduction);
  const [quick,...sections]=after.guidelines.split('\n\n### ');
  const [prior,...originals]=before.guidelines.split('\n\n### ');
  assert.ok(quick.startsWith(prior));
  assert.match(quick.slice(prior.length),/35.*\n.*100/);
  assert.match(sections.pop(),/35.*100/);
  assert.deepEqual(sections,originals);
 }
 const audit=(await db.query('select * from nova_evidence_private.alliance_guidelines_audit')).rows;
 assert.equal(audit.length,1);assert.deepEqual(audit[0].previous.published,initial);
 assert.deepEqual(audit[0].next.published,updated.published);
 console.log('PASS member levels, 11 translations, anchor stability, private draft protection and publication audit');
}finally{await db.close();}
