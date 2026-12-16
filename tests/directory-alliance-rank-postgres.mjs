import assert from 'node:assert/strict';
import fs from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const read=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8');
const migration=read('../supabase/migrations/20261216003000_directory_alliance_rank.sql');
const source='LWToolkit / LWServers alliance roster';
const endpoint=(server,tag)=>`https://lws-pro-api.aktiardocuments.workers.dev/world/warzone/${server}/alliance/${encodeURIComponent(tag)}/roster`;
const sourced=(rank='R5',extra={})=>{
 const p={name:'Player',sourceUid:'12345',server:'1616',alliance:'NvSP',allianceRank:'R1',sourceAllianceRank:rank,...extra};
 p.fieldSources={sourceAllianceRank:{source,value:p.sourceAllianceRank,uid:p.sourceUid,server:Number(p.server),alliance:p.alliance,retrievedAt:'2026-12-16T06:00:00.000Z',observedAt:null,sourceUrl:endpoint(p.server,p.alliance),responseSha256:'a'.repeat(64)}};
 return p;
};
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema transfer_private;create schema nova_evidence_private;
 create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
 create table nova_evidence_private.manual_accounts(account_id uuid,player_key text,active boolean,leader_email text,account_type text);
 create table nova_evidence_private.r3_plus(player_key text,enabled boolean);
 create table nova_evidence_private.player_initiatives(id integer,kind text,name text,enabled boolean,start_date date,end_date date);
 create table nova_evidence_private.player_initiative_members(initiative_id integer,player_key text,active boolean);
 insert into nova_evidence_private.hub_staff values('leader@test.invalid','active','master','["NvSP"]');
 create function nova_evidence_private.hub_reviewer(actor text) returns boolean language sql stable as $$select coalesce(actor='leader@test.invalid',false)$$;
 create function nova_evidence_private.is_current_nvsp(payload jsonb) returns boolean language sql immutable as $$select payload->>'alliance'='NvSP' and payload->>'server'='1616'$$;
 create function nova_evidence_private.player_plan_flags(player text) returns jsonb language sql as $$select '{"hardSave":false,"anticipatedExit":false}'::jsonb$$;
 create function nova_evidence_private.nova_matching_store_before_initiatives(action text,args jsonb) returns jsonb language sql as $$select coalesce(args->'fixture','[]'::jsonb)$$;
 `);
 await db.exec(read('./fixtures/profile-flag-directory-before.sql'));
 await db.exec(`
 create function nova_evidence_private.matching_before_passport_summary(action text,args jsonb) returns jsonb language sql security definer set search_path='' as $$select nova_evidence_private.nova_matching_store_before_bonus(action,args)$$;
 create function public.nova_bounty_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$begin return '{}'::jsonb;end$$;
 `);
 await db.exec(read('../supabase/migrations/20261216002000_player_profile_flag_controls.sql'));
 await db.exec(read('./fixtures/directory-alliance-rank-before.sql'));
 await db.exec(`
 create function nova_evidence_private.bounty_before_management(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare p transfer_private.portal_records;begin
 if not nova_evidence_private.hub_reviewer(lower(args->>'staffEmail')) then raise exception 'Access denied';end if;
 if args->>'scenario'='throws' then raise exception 'Original profile error';end if;
 if args ? 'fixture' then return args->'fixture';end if;
 select * into p from transfer_private.portal_records where kind='players' and key=args->>'playerKey';
 return jsonb_build_object('key',p.key,'name',p.payload->'name','avatarUrl',p.payload->'avatarUrl','revision',p.revision,
  'details',jsonb_build_object('name',p.payload->'name','alliance',p.payload->'alliance','server',p.payload->'server','allianceRank',p.payload->'allianceRank'),
  'r3Plus',exists(select from nova_evidence_private.r3_plus where player_key=p.key and enabled),
  'portalAccess',jsonb_build_object('linked',true,'allianceHub','Verified access'),'activity',jsonb_build_array(jsonb_build_object('score',123)));
 end$$;
 create function nova_evidence_private.staff_score_upload(action text,args jsonb) returns jsonb language sql as $$select '{"original":"upload"}'::jsonb$$;
 revoke all on function public.nova_matching_store(text,jsonb),public.nova_bounty_store(text,jsonb) from public,anon,authenticated;
 grant execute on function public.nova_matching_store(text,jsonb),public.nova_bounty_store(text,jsonb) to service_role;
 `);
 const basePlayers=Array.from({length:80},(_,i)=>({kind:'players',key:'p'+String(i).padStart(3,'0'),revision:i+1,payload:{
  ...sourced('R'+(5-i%5),{name:'Person '+String(79-i).padStart(3,'0'),sourceUid:String(10000+i),allianceRank:'R'+(i%5+1)}),
  avatarUrl:'https://lastwar-cdn.akamaized.net/'+i+'.png',profileFlag:i%2?'CA':'GB',power:100+i,kills:i*100,
  memberIntake:{squads:[{power:123}],discord:'private-member-value'},history:[{text:'private-history'}],notes:'private-notes'
 }}));
 const records=[...basePlayers,{kind:'players',key:'blank',revision:90,payload:{name:'Blank',sourceUid:'999',server:'1616',alliance:'NvSP'}},
  {kind:'players',key:'deleted',revision:91,payload:{...sourced(),name:'Deleted',deleted:true}},
  {kind:'settings',key:'p000',revision:92,payload:{allianceRank:'R5',sourceAllianceRank:'R4'}}];
 for(const p of records)await db.query('insert into transfer_private.portal_records values($1,$2,$3,$4)',[p.kind,p.key,p.revision,p.payload]);
 await db.exec("insert into nova_evidence_private.manual_accounts values('00000000-0000-0000-0000-000000000001','p000',true,null,null),('00000000-0000-0000-0000-000000000002','p004',true,null,null),('00000000-0000-0000-0000-000000000003','p002',true,null,null);insert into nova_evidence_private.r3_plus values('p002',true)");
 const args={staffEmail:'leader@test.invalid',directoryView:true,pageSize:25};
 const directory=async(extra={},action='player-search')=>(await db.query('select public.nova_matching_store($1,$2) result',[action,{...args,...extra}])).rows[0].result;
 const profile=async(extra={},action='profile')=>(await db.query('select public.nova_bounty_store($1,$2) result',[action,{staffEmail:args.staffEmail,playerKey:'p000',includeActivity:true,...extra}])).rows[0].result;
 const metadata=async()=>(await db.query("select p.oid,p.proname,p.proowner,p.proacl,p.prosecdef,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='public' and p.proname in('nova_matching_store','nova_bounty_store')) or (n.nspname='nova_evidence_private' and p.proname in('directory_filter_match','nova_matching_store_before_bonus','roster_leader_eligible')) order by n.nspname,p.proname")).rows;
 const definitions=async()=>(await db.query("select p.proname,pg_get_functiondef(p.oid) definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='public' and p.proname in('nova_matching_store','nova_bounty_store')) or (n.nspname='nova_evidence_private' and p.proname in('directory_filter_match','nova_matching_store_before_bonus','directory_alliance_rank','roster_leader_eligible')) order by n.nspname,p.proname")).rows;
 const snapshot=async()=>(await db.query("select * from (select 'records' part,to_jsonb(p) data from transfer_private.portal_records p union all select 'accounts',to_jsonb(a) from nova_evidence_private.manual_accounts a union all select 'staff',to_jsonb(h) from nova_evidence_private.hub_staff h union all select 'designation',to_jsonb(d) from nova_evidence_private.r3_plus d) snapshot_rows order by part,data::text")).rows;
 const eligibility=async()=>(await db.query('select player_key,nova_evidence_private.roster_leader_eligible(account_id) eligible from nova_evidence_private.manual_accounts order by player_key')).rows;
 const removeDisplay=p=>{const {directoryAllianceRank,...rest}=p;return rest;};
 const oldRequests=[{}, {sort:'server',page:1},{sort:'alliance'},{sort:'profileFlag',direction:'desc'},{query:'Person 07'},{query:'No matching player'},{page:999},
  {filter:{mode:'any',children:[{field:'profileFlag',op:'eq',value:'CA'},{field:'power',op:'gte',value:'175'}]}}];
 const beforeResponses=await Promise.all(oldRequests.map(r=>directory(r))),beforeProfile=await profile(),beforeOtherProfile=await profile({},'other'),beforeBlankKey=await profile({playerKey:''}),beforeMetadata=await metadata(),beforeData=await snapshot(),beforeEligibility=await eligibility(),beforeDefinitions=await definitions();
 const originalRows=basePlayers.slice(0,4).map(p=>({key:p.key,name:p.payload.name,allianceRank:p.payload.allianceRank,score:123,avatarUrl:p.payload.avatarUrl,totalCount:4}));
 const beforeRoster=await directory({directoryView:false,fixture:originalRows});
 const untouched=[];
 for(const profileOperation of ['save','week-get','week-save','initiatives-list','initiative-save','server-plan-save'])untouched.push([{profileOperation},await profile({profileOperation})]);
 for(const hrOperation of ['list','create','status'])untouched.push([{hrOperation},await profile({hrOperation})]);
 for(const value of [{key:'p000',error:'Original failure',details:{}},{key:'p000',ok:false,details:{}},{key:'other',details:{}},{key:'p000'},null,[]])untouched.push([{fixture:value},await profile({fixture:value})]);
 await db.exec(migration);const once=await definitions();await db.exec(migration);
 assert.deepEqual(await definitions(),once,'Rank migration is idempotent');assert.deepEqual(await metadata(),beforeMetadata,'All existing identities, ownership, permissions/security unchanged');
 const afterResponses=await Promise.all(oldRequests.map(r=>directory(r)));
 assert.deepEqual(afterResponses.map(r=>({...r,players:r.players.map(removeDisplay)})),beforeResponses,'Non-rank directory filters/sorts/page metadata, flags and avatars preserved');
 assert.deepEqual(await directory({directoryView:false,fixture:originalRows}),beforeRoster,'Member/VS/donation array routes retain trusted allianceRank and projection');
 assert.ok(!beforeRoster.some(p=>'directoryAllianceRank' in p));
 const effective=async p=>(await db.query('select nova_evidence_private.directory_alliance_rank($1::jsonb) value',[JSON.stringify(p)])).rows[0].value;
 assert.equal(await effective(sourced()),'R5');
 assert.equal(await effective(sourced('R5',{alliance:'A/B 龍',allianceRank:'R2'})),'R5','Unicode and reserved source tag path encoding is exact');
 const normalized=sourced();normalized.alliance=' nvsp ';assert.equal(await effective(normalized),'R5','Case and outer spaces only are normalized');
 const invalid=[
  p=>delete p.sourceAllianceRank,p=>p.sourceAllianceRank=null,p=>p.sourceAllianceRank=5,p=>p.sourceAllianceRank='R3+',p=>p.sourceAllianceRank='r5',
  p=>delete p.fieldSources,p=>p.fieldSources.sourceAllianceRank=null,p=>p.fieldSources.sourceAllianceRank={},p=>p.fieldSources.sourceAllianceRank.value='R4',p=>p.fieldSources.sourceAllianceRank.value=5,
  p=>p.fieldSources.sourceAllianceRank.uid='other',p=>p.fieldSources.sourceAllianceRank.uid=12345,p=>p.sourceUid='99999',
  p=>p.server='1575',p=>p.fieldSources.sourceAllianceRank.server=1575,p=>p.alliance='Nv-SP',p=>p.alliance='Other',
  p=>p.fieldSources.sourceAllianceRank.source='Public leaderboard',p=>p.fieldSources.sourceAllianceRank.responseSha256='bad',
  p=>p.fieldSources.sourceAllianceRank.sourceUrl=endpoint('1575','NvSP'),p=>p.fieldSources.sourceAllianceRank.sourceUrl=endpoint('1616','Other'),
  p=>p.fieldSources.sourceAllianceRank.sourceUrl+='?unverified=true',p=>p.fieldSources.sourceAllianceRank.retrievedAt='not a date',
  p=>p.fieldSources.sourceAllianceRank.retrievedAt='2026-99-99T06:00:00Z',p=>p.fieldSources.sourceAllianceRank.observedAt='2026-12-16T06:00:00Z',p=>delete p.fieldSources.sourceAllianceRank.observedAt
 ];
 for(const field of ['source','value','uid','server','alliance','sourceUrl','responseSha256','retrievedAt'])invalid.push(p=>delete p.fieldSources.sourceAllianceRank[field]);
 invalid.push(p=>{delete p.server;delete p.fieldSources.sourceAllianceRank.server;});
 for(const mutate of invalid){const p=sourced();mutate(p);assert.equal(await effective(p),'R1','Invalid/context-mismatched evidence falls back to trusted rank: '+String(mutate));}
 for(const trusted of ['R1','R2','R3','R4','R5',null,'',undefined,'R3+',5])assert.equal(await effective({allianceRank:trusted}),/^R[1-5]$/.test(trusted||'')?trusted:null);
 const full=await profile();assert.equal(full.directoryAllianceRank,'R5');assert.equal(full.details.allianceRank,'R1');assert.equal(full.details.directoryAllianceRank,undefined);assert.deepEqual(removeDisplay(full),beforeProfile);
 assert.equal((await profile({playerKey:'blank'})).directoryAllianceRank,null,'Explicit null clears cached rank when no eligible value exists');
 const missing=await profile({playerKey:'missing',fixture:{key:'missing',details:{allianceRank:'R5'},metadata:'retain'}});assert.equal(missing.directoryAllianceRank,null);assert.equal(missing.details.allianceRank,'R5');
 for(const [extra,original] of untouched)assert.deepEqual(await profile(extra),original,'Mutation/error/mismatched/partial routes unchanged: '+JSON.stringify(extra));
 assert.deepEqual(await profile({},'other'),beforeOtherProfile,'Other profile actions remain unchanged');
 assert.deepEqual(await profile({playerKey:''}),beforeBlankKey,'Blank requested keys do not acquire a display rank');
 const all=records.filter(p=>p.kind==='players'&&!p.payload.deleted);
 const nameOrder=(a,b)=>a.payload.name.localeCompare(b.payload.name,'en')||a.key.localeCompare(b.key);
 for(const direction of ['asc','desc']){
  const expected=[...all].sort((a,b)=>{const ar=a.payload.sourceAllianceRank,br=b.payload.sourceAllianceRank;if(!ar||!br)return ar?-1:br?1:nameOrder(a,b);return (direction==='asc'?1:-1)*(Number(ar.slice(1))-Number(br.slice(1)))||nameOrder(a,b);});
  const pages=await Promise.all([0,1,2,3].map(page=>directory({sort:'allianceRank',direction,page})));
  assert.ok(pages.every(r=>r.totalCount===81));assert.deepEqual(pages.flatMap(r=>r.players.map(p=>p.key)),expected.map(p=>p.key),'Effective numeric rank sorting precedes paging; blanks last '+direction);
 }
 const rankFilter=(op,value)=>({mode:'all',children:[{field:'allianceRank',op,value}]});
 for(const rank of ['R1','R2','R3','R4','R5']){
  const result=await directory({filter:rankFilter('eq',rank),pageSize:100});
  const expected=basePlayers.filter(p=>p.payload.sourceAllianceRank===rank).sort(nameOrder);
  assert.equal(result.totalCount,expected.length);assert.deepEqual(result.players.map(p=>p.key),expected.map(p=>p.key));
  assert.ok(result.players.every(p=>p.directoryAllianceRank===rank));
 }
 assert.equal((await directory({filter:rankFilter('empty','')})).totalCount,1);
 const mixed={mode:'all',children:[{field:'allianceRank',op:'eq',value:'R5'},{mode:'any',children:[{field:'profileFlag',op:'eq',value:'CA'},{field:'power',op:'gte',value:'175'}]}]};
 assert.equal((await directory({filter:mixed})).totalCount,basePlayers.filter(p=>p.payload.sourceAllianceRank==='R5'&&(p.payload.profileFlag==='CA'||p.payload.power>=175)).length);
 assert.equal((await db.query('select nova_evidence_private.directory_filter_match($1,$2) value',[sourced(),{field:'allianceRank',op:'eq',value:'R1'}])).rows[0].value,true,'Generic/member rank filtering continues to use trusted rank');
 await assert.rejects(directory({sort:'allianceRank',direction:'invalid'}),/Invalid directory rank sort/);
 await assert.rejects(directory({staffEmail:'denied@test.invalid'}),/Access denied/);await assert.rejects(profile({staffEmail:null}),/Access denied/);await assert.rejects(profile({scenario:'throws'}),/Original profile error/);
 for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(directory(),/permission denied/);await assert.rejects(profile(),/permission denied/);await assert.rejects(db.query("select nova_evidence_private.directory_alliance_rank('{}')"),/permission denied/);await db.exec('reset role');}
 assert.deepEqual(await eligibility(),beforeEligibility,'Imported R5 cannot elevate trusted R1, imported R1 cannot revoke trusted R5, and private R3+ stays eligible');
 assert.deepEqual(beforeEligibility,[{player_key:'p000',eligible:false},{player_key:'p002',eligible:true},{player_key:'p004',eligible:true}]);
 assert.deepEqual(await snapshot(),beforeData,'Trusted ranks, Passport, histories, all records, staff/accounts and designations are untouched');
 assert.doesNotMatch(JSON.stringify([full,afterResponses]),/fieldSources|sourceAllianceRank|retrievedAt|responseSha256|private-history|private-notes|private-member-value/);
 const trustedFunctionBefore=beforeDefinitions.find(p=>p.proname==='roster_leader_eligible');assert.deepEqual((await definitions()).find(p=>p.proname==='roster_leader_eligible'),trustedFunctionBefore);
 const speed=read('../supabase/migrations/20261216230952_portal_player_reads.sql');
 await db.exec("insert into nova_evidence_private.player_initiatives values(1,'hard_save','Test',true,null,null);insert into nova_evidence_private.player_initiative_members values(1,'p079',true)");
 const cases=[...oldRequests,{sort:'name',page:1,pageSize:50},{pageSize:100},{filter:{mode:'any',children:[]}},
  {filter:{mode:'all',children:[{field:'hardSave',op:'eq',value:'true'}]}},
  {filter:{mode:'any',children:[{mode:'all',children:[{field:'allianceRank',op:'eq',value:'R5'}]}]}},
  ...['asc','desc'].flatMap(direction=>['profileFlag','allianceRank'].flatMap(sort=>[0,1,3].map(page=>({sort,direction,page}))))];
 const baseline=await Promise.all(cases.map(req=>directory(req)));
 await db.exec(speed);await db.exec(speed);
 for(const [i,req] of cases.entries())assert.deepEqual(await directory(req),baseline[i],JSON.stringify(req));
 await assert.rejects(directory({staffEmail:null}),/Access denied/);
 await assert.rejects(directory({pageSize:500}),/Invalid directory request/);
 await assert.rejects(directory({filter:{mode:'bad',children:[]}}),/Invalid filter group/);
 assert.deepEqual(await metadata(),beforeMetadata);
 // A later profile drift failure must roll back preceding directory DDL.
 for(const item of beforeDefinitions)await db.exec(item.definition);
 await db.exec("create or replace function public.nova_bounty_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$begin return '{}'::jsonb;end$$");
 const beforeDrift=await definitions();await assert.rejects(db.exec(migration),/Full profile dispatcher changed/);await db.exec('rollback');assert.deepEqual(await definitions(),beforeDrift);
 console.log('PASS: context-bound imported rank display, exact endpoint/UID/server/tag evidence, unknown date honesty, effective filters and rank sorts before paging, trusted rank/access/editor/roster preservation, profile null cache clearing, metadata/auth/errors, untouched records, idempotence and drift rollback.');
}catch(error){console.error(error.message,error.where||'');process.exitCode=1;}finally{await db.close();}
