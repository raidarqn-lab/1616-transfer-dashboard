import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const read=file=>fs.readFile(new URL('../'+file,import.meta.url),'utf8');
try{
 await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
 insert into nova_evidence_private.hub_staff values('owner@test','active','master','[]');
 create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql as $$begin return '{}';end$$;
 create function nova_evidence_private.member_intake_action(action text,args jsonb) returns jsonb language sql as $$select to_jsonb(action not in ('en','ar','fr','de','es','pt','ko','vi'))$$;`);
 // Reconstruct the original publication handler before applying the language migrations in order.
 const rules=(await read('backend/alliance-guidelines.sql')).replaceAll(",'pl'",'').replace("and lang<>'pl' ",'');
 await db.exec(rules.split('-- Extend the existing')[0].replace('begin;', '').replaceAll(",'zh-CN','zh-TW'",'').replace("lang not in ('id')","lang<>'id'").replaceAll("'de','id'","'de'").replace("and (lang<>'id' or home='NvSP') ",""));
 const en={introduction:'Welcome',guidelines:'Public'};
 const translations=Object.fromEntries(['en','ar','fr','de','es','pt','ko','vi'].map(l=>[l,en]));
 await db.query("insert into nova_evidence_private.alliance_guidelines(alliance,translations,published,updated_by)values('NvSP',$1,$2,'test')",[{...translations,fr:{...en,guidelines:'PRIVATE'}},{translations}]);
 const sql=await read('supabase/migrations/20261213044500_passport_indonesian.sql');
 await assert.rejects(db.exec(sql),/Published English rules changed/);
 const fixtureSQL=sql.replace(/md5\(\(before_\.published#>'\{translations,en\}'\)::text\) is distinct from '[0-9a-f]+'/,"before_.published#>>'{translations,en,guidelines}' is distinct from 'Public'");
 await db.exec(fixtureSQL);await db.exec(fixtureSQL);
 const row=(await db.query("select * from nova_evidence_private.alliance_guidelines where alliance='NvSP'")).rows[0];
 assert.equal(row.revision,1);
 assert.equal(row.translations.fr.guidelines,'PRIVATE');
 assert.equal(row.published.translations.fr.guidelines,'Public');
 assert.equal(row.translations.id.guidelines,row.published.translations.id.guidelines);
 assert.match(row.translations.id.guidelines,/35\.000/);
 assert.ok(row.translations.id.guidelines.length<=12000);
 assert.equal((await db.query("select nova_evidence_private.member_intake_action('id','{}') as invalid")).rows[0].invalid,false);
 const publish=(alliance,revision,copy)=>db.query("select nova_evidence_private.alliance_guidelines_store('hub-content-save',$1)",[{...en,staffEmail:'owner@test',publish:true,alliance,revision,translations:copy}]);
 await assert.rejects(publish('NvSP',1,translations),/Complete all required/);
 await publish('NvSP',1,row.translations);
 await publish('WaE',0,translations);
 await db.exec(`create schema transfer_private;
 create table transfer_private.website_events(language text not null check(language in ('unknown','en','fr','de','es','pt','ko','vi','ar')));
 create function public.record_website_event(jsonb) returns boolean language sql as $$select $1->>'language' in ('unknown','en','fr','de','es','pt','ko','vi','ar')$$;
 create function transfer_private.ensure_applicant_confirmation(text,text) returns boolean language sql as $$select $1 in ('en','de','pt','fr','es','ko','vi','ar')$$;`);
 const chinese=await read('supabase/migrations/20261213051500_passport_chinese.sql');
 await assert.rejects(db.exec(chinese),/Published English rules changed/);
 const fixture=chinese.replace(/md5\(\(before_\.published#>'\{translations,en\}'\)::text\) is distinct from '[0-9a-f]+'/,"before_.published#>>'{translations,en,guidelines}' is distinct from 'Public'");
 await db.exec(fixture);await db.exec(fixture);
 const updated=(await db.query("select * from nova_evidence_private.alliance_guidelines where alliance='NvSP'")).rows[0];
 assert.equal(updated.revision,3);
 for(const code of ['zh-CN','zh-TW']){
  assert.match(updated.published.translations[code].guidelines,/35,000/);
  assert.equal((await db.query("select nova_evidence_private.member_intake_action($1,'{}') as invalid",[code])).rows[0].invalid,false);
  assert.ok((await db.query("select transfer_private.ensure_applicant_confirmation($1,'') and public.record_website_event(jsonb_build_object('language',$1::text)) as valid",[code])).rows[0].valid);
  await db.query("insert into transfer_private.website_events values ($1)",[code]);
 }
 await assert.rejects(publish('NvSP',3,row.translations),/Complete all required/);
 await publish('NvSP',3,updated.translations);
 await publish('WaE',1,translations);
 await db.exec(`create function public.nova_family_service(text,jsonb) returns boolean language sql as $$select $1 in ('en','es','pt','fr','de','ar','vi','id','ko','zh-CN','zh-TW')$$;`);
 const polish=await read('supabase/migrations/20261231132000_polish_language.sql');
 await db.exec(polish);await db.exec(polish);
 await publish('NvSP',4,updated.translations);
 await publish('NvSP',5,{...updated.translations,pl:{introduction:'Witaj',guidelines:'Zasady'}});
 assert.equal((await db.query("select published#>>'{translations,pl,guidelines}' as rules from nova_evidence_private.alliance_guidelines where alliance='NvSP'")).rows[0].rules,'Zasady');
 for(const code of ['pl','de','xx']){
  const result=await db.query("select transfer_private.ensure_applicant_confirmation($1,'') as applicant, public.record_website_event(jsonb_build_object('language',$1::text)) as analytics, public.nova_family_service($1,'{}') as family",[code]);
  for(const valid of Object.values(result.rows[0]))assert.equal(valid,code!=='xx');
 }
 await db.exec("insert into transfer_private.website_events values ('pl')");
 await assert.rejects(db.exec("insert into transfer_private.website_events values ('xx')"));
 console.log('PASS: Passport migration, draft privacy, publication scope, language validation and idempotence.');
}finally{await db.close();}
