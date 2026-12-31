import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

export async function checkPolish(db,save,data,call){
 const migration=await readFile(new URL('../supabase/migrations/20261231130000_preferred_language_polish.sql',import.meta.url),'utf8');
 const original={path:'example.uid',field:'uid',route:'Check only',confidence:'Verified',examples:['sample']};
 const legend=async()=>(await db.query('select payload from nova_evidence_private.lw_field_legend')).rows[0].payload;
 const profile=async value=>(await db.query("select nova_evidence_private.nova_bounty_store_before_hardsave('preferredLanguage',$1) accepted",[JSON.stringify(value)])).rows[0].accepted;
 await db.exec('begin');
 try{
  // Mirror the deployed profile predicate. The passport uses the real account save path.
  await db.exec(`create table nova_evidence_private.lw_field_legend(singleton boolean primary key,payload jsonb,updated_at timestamptz);
   create function nova_evidence_private.nova_bounty_store_before_hardsave(field text,value jsonb)
    returns boolean language sql as $$select not (field='preferredLanguage' and (value#>>'{}') not in ('en','ar','fr','de','es','pt','ko','vi','id','zh-CN','zh-TW'))$$;`);
  await db.query('insert into nova_evidence_private.lw_field_legend values(true,$1,now())',[{fields:[original],meta:{version:1}}]);
  const polish={...data(),preferredLanguage:'pl'};
  assert.equal((await save(0,polish,2)).error,'invalid_details');
  assert.equal(await profile('pl'),false);
  await db.exec(migration);
  const doc=await legend();
  await db.exec(migration);
  assert.deepEqual(await legend(),doc);
  assert.deepEqual(doc.fields[0],original);
  assert.equal(doc.fields[1].path,'get.user.info.multi.uids[].lang');
  assert.deepEqual(doc.meta,{version:1,contexts:2,unique:2,routes:{'Check only':1,'Leadership Hub':1},confidence:{Verified:1,Observed:1}});
  for(const code of ['pl','en','zh-TW','id'])assert.equal(await profile(code),true);
  for(const code of ['PL','xx',''])assert.equal(await profile(code),false);
  const get=()=>call('member-intake-get',{token:'1'.repeat(64)});
  assert.equal((await get()).preferredLanguage,'id');
  assert.equal((await save(0,polish,2)).ok,true);
  const other=data();delete other.preferredLanguage;other.coupons=251;
  assert.equal((await save(0,other,3)).ok,true);
  const record=await get();
  assert.equal(record.current.preferredLanguage,'pl');
  assert.equal(record.preferredLanguage,'pl');
  assert.equal(record.history.at(-1).data.preferredLanguage,'pl');
  assert.equal((await save(0,{...other,preferredLanguage:'xx'},4)).error,'invalid_details');
  await (await import("./game-language-check.mjs")).checkGameLanguage(db,save,data,call);
  console.log('PASS: Polish preferences, omitted language, profile validation and legend replay');
 }finally{await db.exec('rollback');}
}
