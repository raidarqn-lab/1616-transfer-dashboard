// Isolated regression fixtures model the inspected authorized dispatcher shapes.
// No production records, network calls or database writes are used by this test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const migration=fs.readFileSync(new URL('../supabase/migrations/20261216001000_player_profile_flags.sql',import.meta.url),'utf8');
const photos=fs.readFileSync(new URL('../supabase/migrations/20261215233000_directory_profile_photos.sql',import.meta.url),'utf8');
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema transfer_private;create schema nova_evidence_private;
 create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
 create table nova_evidence_private.response_fixtures(route text,scenario text,response jsonb,primary key(route,scenario));
 create function nova_evidence_private.fixture_reader(requested_route text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare response jsonb;begin
 if args->>'staffEmail' is distinct from 'leader@test.invalid' then raise exception 'Access denied';end if;
 if args->>'scenario'='throws' then raise exception 'Original profile read failed';end if;
 select f.response into response from nova_evidence_private.response_fixtures f where f.route=requested_route and f.scenario=coalesce(args->>'scenario','normal');
 return response;
 end $$;
 create function nova_evidence_private.matching_before_passport_summary(action text,args jsonb) returns jsonb language sql security definer set search_path='' as $$select nova_evidence_private.fixture_reader('directory',args)$$;
 create function nova_evidence_private.bounty_before_management(action text,args jsonb) returns jsonb language sql security definer set search_path='' as $$select nova_evidence_private.fixture_reader('profile',args)$$;
 create function public.nova_matching_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare result jsonb;begin
 if args->>'operation'='early' then return '{"early":true}'::jsonb;end if;
 result:=nova_evidence_private.matching_before_passport_summary(action,args);
 return result;
 end $$;
 create function public.nova_bounty_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare result jsonb;begin
 if action='review-list' then return '{"reviewList":true}'::jsonb;end if;
 return nova_evidence_private.bounty_before_management(action,args);
 end $$;
 revoke all on function public.nova_matching_store(text,jsonb),public.nova_bounty_store(text,jsonb) from public,anon,authenticated;
 grant execute on function public.nova_matching_store(text,jsonb),public.nova_bounty_store(text,jsonb) to service_role;
 `);
 const flags=['CA','custom / unknown 🏳️','',null,{country:'CA'},['CA'],44,false,undefined,' 🇨🇦 '];
 const records=flags.map((flag,i)=>({kind:'players',key:'p'+i,revision:i+1,payload:{name:'Same name',sourceUid:'same-uid',avatarUrl:'https://lastwar-cdn.akamaized.net/'+i+'.png',...(flag===undefined?{}:{profileFlag:flag}),fieldSources:{profileFlag:{source:'private-export',evidence:'private-value'}},notes:'private-note',history:[{text:'private-history'}]}}));
 records.push({kind:'settings',key:'p0',revision:99,payload:{profileFlag:'WRONG KIND'}});
 records.push({kind:'players',key:'not-on-page',revision:1,payload:{name:'Same name',sourceUid:'same-uid',profileFlag:'PRIVATE OFF PAGE'}});
 for(const r of records)await db.query('insert into transfer_private.portal_records values($1,$2,$3,$4)',[r.kind,r.key,r.revision,r.payload]);
 const setFixture=(route,scenario,response)=>db.query('insert into nova_evidence_private.response_fixtures values($1,$2,$3) on conflict(route,scenario) do update set response=excluded.response',[route,scenario,response]);
 const rows=flags.map((_,i)=>({key:'p'+i,name:'Projected name '+i,avatarUrl:'projection-photo-'+i,rank:i+1}));
 rows.push({key:'missing',name:'No stored player'});
 const directory={players:rows,totalCount:987,page:3,pageSize:11,server:'1575',metadata:{source:'authorized projection'}};
 await setFixture('directory','normal',directory);
 const profile=(key='p0')=>({key,name:'Authorized display',avatarUrl:'existing-root-avatar',details:{name:'Authorized display',alliance:'NvSP',power:100,avatarUrl:'existing-detail-avatar'},activity:[{metric:'vs',score:7200000}],transferAccess:false,revision:7,viewerName:'Leader',portalAccess:{linked:true},extra:{preserved:123}});
 await setFixture('profile','normal',profile());
 for(const [scenario,result] of Object.entries({error:{error:'Original error',players:rows,key:'p0',details:{}},failed:{ok:false,message:'Original failure',players:rows,key:'p0',details:{}},array:rows,empty:{players:[],totalCount:0,extra:'keep'},null:null,wrongPlayers:{players:{key:'p0'},totalCount:1},missingDetails:{key:'p0',name:'Partial'},nullDetails:{key:'p0',details:null},mismatch:profile('p1'),missing:profile('missing')})){
  await setFixture('directory',scenario,result);await setFixture('profile',scenario,result);
 }
 const args={staffEmail:'leader@test.invalid',directoryView:true,playerKey:'p0',includeActivity:true};
 const read=async(route,action,extra={})=>(await db.query('select public.'+(route==='directory'?'nova_matching_store':'nova_bounty_store')+'($1,$2) as result',[action,{...args,...extra}])).rows[0].result;
 const metadata=async()=>(await db.query("select p.oid,p.proname,p.proowner,p.proacl,p.prosecdef,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in('nova_matching_store','nova_bounty_store') order by p.proname")).rows;
 const snapshot=async()=>(await db.query('select kind,key,revision,payload from transfer_private.portal_records order by kind,key')).rows;
 await db.exec(photos);
 const beforeDirectory=await read('directory','player-search'),beforeProfile=await read('profile','profile'),beforeMeta=await metadata(),beforeRows=await snapshot();
 const originalMatching=(await db.query("select pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure) as body")).rows[0].body;
 const untouched=[];
 for(const route of ['directory','profile']){
  const action=route==='directory'?'player-search':'profile';
  for(const scenario of ['error','failed','array','null','wrongPlayers','missingDetails','nullDetails'])untouched.push([route,action,{scenario},await read(route,action,{scenario})]);
 }
 for(const profileOperation of ['save','week-get','week-save','initiatives-list','initiative-save','server-plan-save','admin-identities-list'])untouched.push(['profile','profile',{profileOperation},await read('profile','profile',{profileOperation})]);
 for(const hrOperation of ['list','create','status'])untouched.push(['profile','profile',{hrOperation},await read('profile','profile',{hrOperation})]);
 for(const entry of [['directory','other',{}],['directory','player-search',{directoryView:false}],['profile','other',{}],['profile','profile',{scenario:'mismatch'}],['profile','profile',{scenario:'missing'}],['profile','profile',{playerKey:''}],['profile','review-list',{}],['directory','player-search',{operation:'early'}]])untouched.push([...entry,await read(...entry)]);
 await db.exec(migration);
 const once=(await db.query("select pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure) as matching,pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure) as profile")).rows[0];
 await db.exec(migration);
 assert.deepEqual((await db.query("select pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure) as matching,pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure) as profile")).rows[0],once,'Reapplying is a no-op');
 assert.deepEqual(await metadata(),beforeMeta,'Function OIDs, owners, execution grants, SECURITY DEFINER and search_path stay unchanged');
 const output=await read('directory','player-search');
 assert.deepEqual({...output,players:undefined},{...beforeDirectory,players:undefined},'Paging and response metadata are preserved');
 assert.deepEqual(output.players.map(({profileFlag,...rest})=>rest),beforeDirectory.players,'Every original row, order, avatar and field is preserved');
 assert.deepEqual(output.players.map(p=>p.profileFlag),[...flags.map(f=>typeof f==='string'?f:null),null]);
 assert.equal(output.players.some(p=>p.key==='not-on-page'),false,'Off-page records never enter the result');
 assert.deepEqual(await read('directory','player-search',{scenario:'empty'}),{players:[],totalCount:0,extra:'keep'});
 const full=await read('profile','profile');
 assert.equal(full.profileFlag,'CA');assert.equal(full.details.profileFlag,'CA');
 const {profileFlag,...rest}=full;delete rest.details.profileFlag;
 assert.deepEqual(rest,beforeProfile,'Profile metadata, activity, access projection and avatars stay unchanged');
 for(let i=0;i<flags.length;i++){
  await setFixture('profile','flag-'+i,profile('p'+i));
  const r=await read('profile','profile',{scenario:'flag-'+i,playerKey:'p'+i});
  assert.equal(r.profileFlag,typeof flags[i]==='string'?flags[i]:null);
  assert.equal(r.details.profileFlag,r.profileFlag);
 }
 for(const [route,action,extra,before] of untouched)assert.deepEqual(await read(route,action,extra),before,route+' '+JSON.stringify(extra));
 for(const route of ['directory','profile']){
  const action=route==='directory'?'player-search':'profile';
  await assert.rejects(read(route,action,{staffEmail:'denied@test.invalid'}),/Access denied/);
  await assert.rejects(read(route,action,{staffEmail:null}),/Access denied/);
  await assert.rejects(read(route,action,{scenario:'throws'}),/Original profile read failed/);
 }
 await db.exec('set role anon');
 await assert.rejects(read('profile','profile'),/permission denied/);
 await assert.rejects(read('directory','player-search'),/permission denied/);
 await db.exec('reset role');
 assert.doesNotMatch(JSON.stringify([output,full]),/fieldSources|private-export|private-value|private-note|private-history|PRIVATE OFF PAGE/);
 assert.deepEqual(await snapshot(),beforeRows,'Stored flags, provenance, histories and revisions are untouched');
 // Refuse dispatcher drift and roll back the preceding directory DDL atomically.
 await db.exec(originalMatching);
 await db.exec("create or replace function public.nova_bounty_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$begin return '{}'::jsonb;end$$");
 await assert.rejects(db.exec(migration),/Full profile dispatcher changed/);await db.exec('rollback');
 assert.equal((await db.query("select pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure) as body")).rows[0].body,originalMatching,'A later drift guard rolls back the preceding projection change');
 console.log('PASS: profile flag raw/null projections, exact authorized keys, metadata/avatar preservation, unchanged operations/errors/auth/grants, private provenance, idempotence and drift guard.');
}catch(error){console.error(error.message,error.where||'');process.exitCode=1;}finally{await db.close();}
