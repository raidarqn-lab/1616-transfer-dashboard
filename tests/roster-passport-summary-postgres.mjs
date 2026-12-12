import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try {
 await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
 create function nova_evidence_private.is_current_nvsp(p jsonb) returns boolean language sql as $$select coalesce(p->>'server'='1616' and p->>'alliance'='NvSP' and coalesce(p->>'deleted','false')<>'true',false)$$;
 create function public.nova_matching_store(action text,args jsonb) returns jsonb language plpgsql security definer as $$begin
  if coalesce(args->>'staffEmail','') not in ('owner','leader','other','revoked') then raise exception 'Access denied';end if;
  if action<>'player-search' then return '{"unchanged":true}';end if;
  if args->>'directoryView'='true' then return '{"players":[],"totalCount":0}';end if;
  return '[{"key":"a","name":"First","totalCount":4},{"key":"b","name":"Second"},{"key":"c"},{"key":"missing"}]';end$$;
 revoke all on function public.nova_matching_store(text,jsonb) from public,anon,authenticated;
 insert into nova_evidence_private.hub_staff values('owner','active','master','[]'),('leader','active','r4','["NvSP"]'),('other','active','r4','["Other"]'),('revoked','revoked','r4','["NvSP"]');
 insert into transfer_private.portal_records values('players','a','{"server":"1616","alliance":"NvSP","memberIntake":{"squads":[{"type":"Tank","power":50}],"coupons":0,"profession":"Engineer","updatedAt":"2026-12-08T12:00:00Z","planning":{"hasGifts":"yes","willing":true,"giftCount":5,"alts":[{"private":"not needed"}],"blocks":[1]},"baseCollection":{"owned":["base"]}},"memberIntakePrefill":{"coupons":600}}'),('players','b','{"server":"1616","alliance":"NvSP","memberIntakePrefill":{"coupons":600}}'),('players','c','{"server":"1605","alliance":"Ll0N","memberIntake":{"coupons":999}}');`);
 const before=(await db.query('select * from transfer_private.portal_records order by key')).rows;
 const sql=await fs.readFile(new URL('../backend/roster-passport-summary.sql',import.meta.url),'utf8');
 await db.exec(sql);await db.exec(sql);
 const call=async(patch={},action='player-search')=>(await db.query('select public.nova_matching_store($1,$2) value',[action,{staffEmail:'leader',alliance:'NvSP',server:'1616',passportSummaries:true,...patch}])).rows[0].value;
 const rows=await call();assert.equal(rows.length,4);assert.equal(rows[0].name,'First');assert.equal(rows[0].totalCount,4);
 assert.deepEqual(rows[0].passportSummary,{version:1,current:{squads:[{type:'Tank',power:50}],coupons:0,profession:'Engineer',updatedAt:'2026-12-08T12:00:00Z',planning:{hasGifts:'yes',willing:true,giftCount:5}},prefill:{coupons:600}});
 assert.deepEqual(rows[1].passportSummary,{version:1,current:null,prefill:{coupons:600}});
 assert.equal(rows[2].passportSummary,undefined);assert.equal(rows[3].passportSummary,undefined);
 assert.equal((await call({staffEmail:'owner'}))[0].passportSummary.version,1);
 for(const patch of [{staffEmail:'other'},{staffEmail:'revoked'},{alliance:'Ll0N'},{server:'1605'},{passportSummaries:false}])assert.equal((await call(patch))[0].passportSummary,undefined);
 await assert.rejects(call({staffEmail:'unknown'}),/Access denied/);
 assert.deepEqual(await call({},'save-review'),{unchanged:true});
 assert.deepEqual(await call({directoryView:true}),{players:[],totalCount:0});
 for(const role of ['anon','authenticated'])for(const fn of ['public.nova_matching_store','nova_evidence_private.matching_before_passport_summary'])assert.equal((await db.query('select has_function_privilege($1,$2,\'execute\') ok',[role,fn+'(text,jsonb)'])).rows[0].ok,false);
 assert.deepEqual((await db.query('select * from transfer_private.portal_records order by key')).rows,before);
 // Batching preserves the original authorized page projection and never expands other scopes.
 await db.exec(`create or replace function nova_evidence_private.matching_before_passport_summary(action text,args jsonb) returns jsonb language plpgsql security definer as $$
 declare total integer:=coalesce((args->>'fixtureTotal')::integer,100); page integer:=coalesce((args->>'page')::integer,0); result jsonb;
 begin
 if coalesce(args->>'staffEmail','') not in ('owner','leader','other','revoked') then raise exception 'Access denied';end if;
 select coalesce(jsonb_agg(jsonb_build_object('key',case when args->>'fixtureBad'='duplicate' and page=1 then (i-30)::text else i::text end,'name','Player '||i,'totalCount',total) order by i),'[]') into result
 from generate_series(page*30,least(total-1,page*30+29)) i where not(args->>'fixtureBad'='missing' and page=2 and i=60) or args->>'fixtureBad' is null;
 return result;end$$;`);
 const batchArgs={browse:true,page:0,query:'',rosterBatch:true};
 const batch=await call(batchArgs);assert.equal(batch.length,100);assert.equal(new Set(batch.map(p=>p.key)).size,100);
 const oldPages=(await Promise.all([0,1,2,3].map(page=>call({...batchArgs,rosterBatch:false,page})))).flat();assert.deepEqual(batch,oldPages);
 for(const patch of [{staffEmail:'other'},{staffEmail:'revoked'},{alliance:'Ll0N'},{server:'1605'},{passportSummaries:false},{duelView:true},{directoryView:true},{query:'Player'},{page:1},{rosterBatch:false},{fixtureTotal:151}])assert.equal((await call({...batchArgs,...patch})).length,30);
 assert.equal((await call({...batchArgs,fixtureTotal:0})).length,0);
 assert.equal((await call({...batchArgs,fixtureTotal:150})).length,150);
 await assert.rejects(call({...batchArgs,fixtureBad:'duplicate'}),/roster changed/);
 await assert.rejects(call({...batchArgs,fixtureBad:'missing'}),/roster changed/);
 await assert.rejects(call({...batchArgs,staffEmail:'unknown'}),/Access denied/);
 console.log('PASS: authorized summary, no private history or unrelated planning, explicit zero, prefill, other roles, old clients, idempotency, original data and permissions preserved.');
}finally{await db.close();}
