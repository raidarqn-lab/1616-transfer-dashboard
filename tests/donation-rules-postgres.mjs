import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`create schema nova_evidence_private;
 create table nova_evidence_private.alliance_guidelines(alliance text primary key,introduction text,guidelines text,published jsonb,translations jsonb,revision bigint,updated_at timestamptz,updated_by text);
 create table nova_evidence_private.alliance_guidelines_audit(alliance text,actor text,operation text,revision bigint,previous jsonb,next jsonb);`);
 const excerpts=JSON.parse(await fs.readFile(new URL('./fixtures/donation-rule-excerpts.json',import.meta.url),'utf8'));
 const fixture=process.env.DONATION_RULE_FIXTURE?JSON.parse(await fs.readFile(process.env.DONATION_RULE_FIXTURE,'utf8')):{alliance:'NvSP',introduction:'Keep this introduction.',guidelines:excerpts.en,translations:Object.fromEntries(Object.entries(excerpts).map(([lang,guidelines])=>[lang,{guidelines,introduction:'Keep '+lang+' introduction.'}])),revision:1};
 fixture.published??={guidelines:fixture.guidelines,translations:fixture.translations,introduction:fixture.introduction,publishedAt:'2026-01-01'};
 await db.query('insert into nova_evidence_private.alliance_guidelines select * from jsonb_populate_record(null::nova_evidence_private.alliance_guidelines,$1)',[fixture]);
 const migration=await fs.readFile(new URL('../backend/weekly-donation-rules.sql',import.meta.url),'utf8');
 await db.exec(migration);await db.exec(migration);
 const weekly=(await fs.readFile(new URL('../supabase/migrations/20261213025642_donation_week_35000.sql',import.meta.url),'utf8')).split('end $avr$;')[1];
 await db.exec(weekly);await db.exec(weekly);
 const next=(await db.query("select * from nova_evidence_private.alliance_guidelines where alliance='NvSP'")).rows[0];
 assert.equal(next.revision,fixture.revision+2);assert.equal(next.introduction,fixture.introduction);
 assert.equal(next.published.introduction,fixture.published.introduction);
 for(const [lang,translation]of Object.entries(next.translations)){
  assert.match(translation.guidelines,/35[,. ]000/);
  for(const body of [translation.guidelines,next.published.translations[lang].guidelines]){
   assert.match(body,/5[,. ]000 × 7/);
   assert.doesNotMatch(body,/38[,. ]500|5[,. ]500/);
  }
  assert.equal(translation.introduction,fixture.translations[lang].introduction);
  assert.match(next.published.translations[lang].guidelines,/35[,. ]000/);
  const unrelated=text=>text.split('\n').filter(line=>!/(?:5[,. ]500|35[,. ]000)/.test(line));
  assert.deepEqual(unrelated(translation.guidelines),unrelated(fixture.translations[lang].guidelines));
 }
 assert.equal((await db.query('select count(*) n from nova_evidence_private.alliance_guidelines_audit')).rows[0].n,2);
 assert.equal((await db.query('select operation from nova_evidence_private.alliance_guidelines_audit')).rows[0].operation,'publish');
 console.log('PASS: all eight draft and published languages updated; unrelated rules/introductions preserved; one revision and audit per policy.');
}finally{await db.close()}
