import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const one=async(sql,args=[])=>(await db.query(sql,args)).rows[0]?.v;
const cdn='https://lastwar-cdn.akamaized.net/';
const photo=n=>cdn+n+'.jpg';
const change=n=>({source:'LWServers',when:'2026-10-0'+n+'T12:00:00Z',previousValues:{avatarUrl:photo(n-1)},updatedValues:{avatarUrl:photo(n)}});
const player={name:'Current',alliance:'New',server:'1616',avatarUrl:photo(6),sourceUid:'100',history:[6,5,4,3,2,1].map(change)};
player.history[5].previousValues.name='Before';
try{
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema transfer_private;create schema nova_evidence_private;
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
 create table nova_evidence_private.hub_staff(email text,status text,role text);
 insert into nova_evidence_private.hub_staff values ('lead','active','r4'),('admin','active','master'),('old','revoked','r4'),('other','active','support');
 create function public.nova_bounty_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare result jsonb;
 begin
 -- full_profile_directory_rank_v1
 result:=jsonb_build_object('key',coalesce(args->>'other',args->>'playerKey'),'details','{}'::jsonb,'secret','never expose');
 return result;
 end $$;
 revoke all on function public.nova_bounty_store(text,jsonb) from public,anon,authenticated;
 grant execute on function public.nova_bounty_store(text,jsonb) to service_role;`);
 await db.query("insert into transfer_private.portal_records values('players','p',$1)",[player]);
 await db.exec(readFileSync('supabase/migrations/20261219072456_player_photo_history.sql','utf8'));
 const profiles=(staffEmail,extra={})=>one("select public.nova_bounty_store('profile',$1) v",[{staffEmail,photoHistoryOnly:true,playerKey:'p',...extra}]);
 const read=async()=>(await profiles('lead')).photoHistory;
 const update=async p=>db.query("update transfer_private.portal_records set payload=payload||$1 where key='p'",[p]);
 for(let i=0;i<2;i++)assert.equal(await one('select nova_photos_private.backfill() v'),'p');
 let rows=await read();
 assert.deepEqual(rows.map(r=>r.url),[6,5,4,3,2,1,0].map(photo));
 assert.equal(rows[0].current,true);assert.equal(rows[1].name,undefined);
 assert.equal(rows[6].name,'Before');assert.equal(rows[6].recorded,undefined);
 assert.equal(rows[6].replaced.slice(0,10),'2026-10-01');
 assert.equal((await profiles('admin')).secret,undefined);
 for(const actor of ['old','other','nobody',null])assert.deepEqual(await profiles(actor),{});
 for(const args of [{other:'q'},{profileOperation:'edit'},{photoHistoryOnly:false}])assert.equal((await profiles('lead',args)).photoHistory,undefined);
 await update({avatarUrl:photo(0)});await update({avatarUrl:photo(0)});
 assert.equal((await read()).length,8);
 assert.equal(await one('select count(*)::int v from nova_photos_private.assets'),7);
 await update({avatarUrl:'data:image/png;base64,aA==',photoSource:'manual'});
 assert(!(await read()).some(r=>r.current));
 await update({avatarUrl:'https://lastwar-cdn.akamaized.net.attacker.invalid/0',photoSource:null});
 assert.equal((await read()).length,8);
 await update({avatarUrl:photo(1)});await update({sourceUid:'999'});
 await one('select nova_photos_private.backfill() v');
 assert.deepEqual(await read(),[]);
 await update({avatarUrl:photo(8)});assert.equal((await read()).length,1);
 await update({deleted:true});assert.deepEqual(await profiles('lead'),{});
 await update({deleted:false});assert.equal((await read()).filter(r=>r.current).length,1);
 for(const role of ['anon','authenticated']){
  for(const fn of ['public.nova_photo_claim(uuid)','public.nova_photo_finish(uuid,integer,text)','nova_photos_private.history(text,text)'])
   assert.equal(await one("select has_function_privilege($1::name,$2,'execute') v",[role,fn]),false);
 }
 const issue=()=>one('insert into nova_photos_private.tickets default values returning ticket as v');
 const ticket=await issue(),next=await issue();
 const expired=await one("insert into nova_photos_private.tickets(expires) values(now()-interval '1 hour') returning ticket as v");
 await db.exec('set role service_role');
 const claim=t=>one('select public.nova_photo_claim($1) v',[t]);
 assert.equal(await claim(expired),null);
 const jobs=await claim(ticket);
 assert.equal(jobs.length,8);
 assert.equal(await claim(ticket),null);assert.deepEqual(await claim(next),[]);
 for(const j of jobs)await db.query('select public.nova_photo_finish($1,$2,$3)',[j.id,j.tries,j.url===photo(0)?'timeout':null]);
 assert.equal((await read())[0].asset,jobs.find(j=>j.url===photo(8)).id);
 assert.equal(await one('select count(*)::int v from nova_photos_private.assets where due is not null'),1);
 await db.exec('reset role');
 await db.query("insert into transfer_private.portal_records values('players','gap',$1)",[{
  ...player,sourceUid:'301',history:[{...change(4),when:'invalid'},change(1)]
 }]);
 const gap=(await profiles('lead',{playerKey:'gap'})).photoHistory;
 assert.deepEqual(gap.map(r=>r.url),[6,4,3,1,0].map(photo));
 assert.equal(gap[3].replaced,undefined);
 assert.equal(gap.filter(r=>r.current).length,1);
 assert(gap[0].recorded);
 console.log('PASS: backfill, chronology, repeats, role checks, UID changes, private queue and receipts');
}finally{await db.close();}
