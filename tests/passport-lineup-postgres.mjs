import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`
 create role anon;create role authenticated;
 create schema nova_evidence_private;
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb,events boolean);
 insert into nova_evidence_private.hub_staff values
 ('editor','active','r4','["NvSP"]',true),('viewer','active','master','[]',false),
 ('other','active','r4','[]',true),('former','disabled','master','[]',true);
 create table nova_evidence_private.pvp_workspace(alliance text,players jsonb,events jsonb);
 create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql
 security definer set search_path='' as $$ begin return '{"existing":true}'::jsonb; end $$;
 revoke all on function public.nova_hub_store(text,jsonb) from public;
 `);
 const sql=await readFile(new URL('../supabase/migrations/20261214233000_passport_lineup_publication.sql',import.meta.url),'utf8');
 await db.exec(sql);await db.exec(sql);
 const call=async(args={},action='hub-content-list')=>(await db.query('select public.nova_hub_store($1,$2) result',
  [action,JSON.stringify({kind:'passport-lineup',staffEmail:'editor',...args})])).rows[0].result;
 const save=args=>call(args,'hub-content-save');
 const read=async()=>(await db.query('select nova_evidence_private.passport_storms(current_date) slots')).rows[0].slots;
 assert.deepEqual(await call({kind:'nvsp-draft'}),{existing:true});
 for(const staffEmail of ['former','viewer','other','unknown']){
  await assert.rejects(call({staffEmail}),/Access denied/);
  await assert.rejects(save({staffEmail}),/Access denied/);
 }
 const {week}=await call();
 const game={date:week,status:'planning',mode:'desert',times:{A:'00:00',B:'19:00'},teams:{
  A:{start:['a','c',null,'d','e','f'],sub:['c']},B:{sub:['b']}},absences:{e:{kind:'withdrew'}},scores:{secret:5}};
 const events={ds:game,cs:{...game,mode:'canyon',teamIds:['A'],status:'locked'},empty:{...game,teams:{}},
  demo:{...game,demo:true},excluded:{...game,excluded:true},future:{...game,date:'2099-12-31'},old:{...game,status:'done'}};
 await db.query("insert into nova_evidence_private.pvp_workspace values ('NvSP',$1,$2)",[
  JSON.stringify({a:{name:'Sun',power:100},b:{name:'Moon'},c:{name:'Duplicate'},d:{name:'Demo',demo:true},e:{name:'Away'}}),JSON.stringify(events)]);
 const preview=await call();
 assert.equal(preview.drafts.length,2);
 const request=(data,mode)=>{
  const draft=data.drafts.find(d=>d.mode===mode);
  return {operation:'publish',event:draft.id,mode,digest:draft.digest,version:data.published[mode]?.version,week};
 };
 const ds=request(preview,'desert'),cs=request(preview,'canyon');
 assert.deepEqual(await read(),[]);
 assert.deepEqual(await save({...ds,digest:'wrong'}),{conflict:true});
 assert.deepEqual(await save({...ds,slots:['fake']}),{saved:true});
 assert.deepEqual(await save(ds),{conflict:true});
 const live=await read();
 assert.deepEqual(live.map(s=>[s.team,s.time,s.signups]),[['A','00:00',[{name:'Sun',seat:'starter'}]],['B','19:00',[{name:'Moon',seat:'sub'}]]]);
 assert.doesNotMatch(JSON.stringify(live),/power|secret|digest|version|uid/);
 await db.exec(`update nova_evidence_private.pvp_workspace set players=jsonb_set(players,'{a,name}','"Star"')`);
 assert.deepEqual(await read(),live);
 assert.deepEqual(await save(cs),{conflict:true});
 const revised=await call();
 assert.deepEqual(await save(request(revised,'canyon')),{saved:true});
 assert.deepEqual(await save(request(revised,'desert')),{saved:true});
 assert.equal((await read()).length,3);
 assert.equal((await read())[1].signups[0].name,'Star');
 const withdraw={operation:'withdraw',mode:'desert',week};
 assert.deepEqual(await save({...withdraw,version:revised.published.desert.version}),{conflict:true});
 await db.exec(`update nova_evidence_private.pvp_workspace set events='{}'`);
 assert.deepEqual(await save({...withdraw,version:(await call()).published.desert.version}),{saved:true});
 assert.deepEqual((await read()).map(s=>s.mode),['canyon']);
 await db.exec('update nova_evidence_private.passport_lineups set week_start=week_start-7');
 assert.deepEqual(await read(),[]);
 await db.exec('grant usage on schema nova_evidence_private to authenticated;set role authenticated');
 await assert.rejects(read(),/permission denied/);
 await assert.rejects(call(),/permission denied/);
 await assert.rejects(db.query('select * from nova_evidence_private.passport_lineups'),/permission denied/);
 console.log('PASS Passport publication, replacement, withdrawal, permissions, stale previews and rollover');
}finally{await db.close()}
