import assert from 'node:assert/strict';
import fs from 'node:fs';
import {profileFlagInfo,profileFlagChoices} from '../profile-flags.mjs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const migration=fs.readFileSync(new URL('../supabase/migrations/20261216002000_player_profile_flag_controls.sql',import.meta.url),'utf8');
const fixture=fs.readFileSync(new URL('./fixtures/profile-flag-directory-before.sql',import.meta.url),'utf8');
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema transfer_private;create schema nova_evidence_private;
 create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
 create table nova_evidence_private.player_initiatives(id integer,kind text,name text,enabled boolean,start_date date,end_date date);
 create table nova_evidence_private.player_initiative_members(initiative_id integer,player_key text,active boolean);
 insert into nova_evidence_private.hub_staff values('leader@test.invalid','active','master','["NvSP"]');
 create function nova_evidence_private.hub_reviewer(actor text) returns boolean language sql stable as $$select actor='leader@test.invalid'$$;
 create function nova_evidence_private.is_current_nvsp(payload jsonb) returns boolean language sql immutable as $$select payload->>'alliance'='NvSP' and payload->>'server'='1616'$$;
 create function nova_evidence_private.player_plan_flags(player text) returns jsonb language sql as $$select '{"hardSave":false,"anticipatedExit":false}'::jsonb$$;
 create function nova_evidence_private.nova_matching_store_before_initiatives(action text,args jsonb) returns jsonb language sql as $$select coalesce(args->'rosterPages'->coalesce((args->>'page')::integer,0),args->'fixture','[]'::jsonb)$$;
 `);
 await db.exec(fixture);
 await db.exec(`
 create function nova_evidence_private.matching_before_passport_summary(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$begin
 if not coalesce(nova_evidence_private.hub_reviewer(lower(args->>'staffEmail')),false) then raise exception 'Access denied';end if;
 if args->>'scenario'='throws' then raise exception 'Original reader error';end if;
 if args ? 'fixtureResponse' then return args->'fixtureResponse';end if;
 return nova_evidence_private.nova_matching_store_before_bonus(action,args);
 end $$;
 create function nova_evidence_private.avr_settings(args jsonb) returns jsonb language sql as $$select '{"original":"avr-settings"}'::jsonb$$;
 create function nova_evidence_private.roster_avr(actor text) returns jsonb language sql as $$select '{"original":"roster-avr"}'::jsonb$$;
 create function nova_evidence_private.meteorite_read(args jsonb) returns jsonb language sql as $$select '{"original":"meteorite"}'::jsonb$$;
 create function nova_evidence_private.avr_ledger(args jsonb) returns jsonb language sql as $$select '{"original":"avr-history"}'::jsonb$$;
 revoke all on function public.nova_matching_store(text,jsonb) from public,anon,authenticated;
 grant execute on function public.nova_matching_store(text,jsonb) to service_role;
 `);
 const choices=profileFlagChoices().sort((a,b)=>a.label.localeCompare(b.label,'en'));
 const rawFlags=['US',' ca ','ENG','UN','SCO','WAL','UK','BTN','UKL','custom',null,undefined,{code:'CA'},['CA'],44,false,'GB-ENG','DE','CI','CW','RE'];
 const players=Array.from({length:84},(_,i)=>({kind:'players',key:'p'+String(i).padStart(3,'0'),revision:i+1,payload:{
  name:'Person '+String(83-i).padStart(3,'0'),alliance:i%2?'NvSP':'Other',server:i%2?'1616':'1575',allianceRank:'R'+(i%5+1),power:100+i,
  ...(rawFlags[i%rawFlags.length]===undefined?{}:{profileFlag:rawFlags[i%rawFlags.length]}),avatarUrl:'https://lastwar-cdn.akamaized.net/'+i+'.png',
  sourceUid:'duplicate-uid',fieldSources:{profileFlag:{private:'private-provenance'}},notes:'private-notes',memberIntake:{squads:[{power:123}],updatedAt:'2026-12-15'}
 }}));
 players.push({kind:'players',key:'deleted',revision:1,payload:{name:'Deleted',deleted:true,profileFlag:'CA'}});
 players.push({kind:'settings',key:'p000',revision:1,payload:{profileFlag:'WRONG-KIND'}});
 for(const p of players)await db.query('insert into transfer_private.portal_records values($1,$2,$3,$4)',[p.kind,p.key,p.revision,p.payload]);
 await db.exec("insert into nova_evidence_private.player_initiatives values(1,'hard_save','Hold',true,null,null);insert into nova_evidence_private.player_initiative_members values(1,'p000',true)");
 const call=async(extra={},action='player-search')=>(await db.query('select public.nova_matching_store($1,$2) result',[action,{staffEmail:'leader@test.invalid',directoryView:true,pageSize:25,...extra}])).rows[0].result;
 const meta=async()=>(await db.query("select p.oid,p.proname,p.proowner,p.proacl,p.prosecdef,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='public' and p.proname='nova_matching_store') or (n.nspname='nova_evidence_private' and p.proname in('directory_filter_match','nova_matching_store_before_bonus')) order by n.nspname,p.proname")).rows;
 const definitions=async()=>(await db.query("select p.proname,pg_get_functiondef(p.oid) definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='public' and p.proname='nova_matching_store') or (n.nspname='nova_evidence_private' and p.proname in('directory_filter_match','nova_matching_store_before_bonus','profile_flag_display')) order by n.nspname,p.proname")).rows;
 const snapshot=async()=>(await db.query('select kind,key,revision,payload from transfer_private.portal_records order by kind,key')).rows;
 const filter=(op,value)=>({mode:'all',children:[{field:'profileFlag',op,...(value===undefined?{}:{value})}]});
 const oldRequests=[{}, {sort:'name',page:2},{sort:'alliance',pageSize:50},{sort:'server'}, {query:'Person 07'},
  {filter:{mode:'all',children:[{field:'allianceRank',op:'eq',value:'R4'},{field:'power',op:'gte',value:'120'}]}},
  {filter:{mode:'any',children:[{field:'hardSave',op:'eq',value:'true'},{field:'alliance',op:'eq',value:'NvSP'}]}}];
 const oldResults=await Promise.all(oldRequests.map(r=>call(r))),beforeMeta=await meta(),beforeRows=await snapshot();
 const originalDefinitions=await definitions();
 await db.exec(migration);const once=await definitions();await db.exec(migration);
 assert.deepEqual(await definitions(),once,'Migration is idempotent');
 assert.deepEqual(await meta(),beforeMeta,'Existing OIDs, owners, grants, SECURITY DEFINER and search_path are preserved');
 assert.deepEqual(await Promise.all(oldRequests.map(r=>call(r))),oldResults,'All existing query/filter/sort projections and pagination remain unchanged');
 const values=[...profileFlagChoices().map(p=>p.code),' uk ','eng','SCO','WAL',' ca ','\u00a0CA\u00a0','\tCA\n','\vCA\f','\u2009ca\uFEFF','UN','UKL','BTN','ZZ','constructor','__proto__','🇨🇦','Canada',null,undefined,{},[],44,false,' '.repeat(33)+'CA'];
 for(const raw of values){
  const value=(await db.query('select nova_evidence_private.profile_flag_display($1::jsonb) value',[JSON.stringify(raw??null)])).rows[0].value;
  const expected=profileFlagInfo(raw);
  assert.deepEqual(value,expected?{code:expected.code,label:expected.label,sort:choices.findIndex(p=>p.code===expected.code)}:null,'Canonical browser/SQL mapping parity: '+JSON.stringify(raw));
 }
 const all=players.filter(p=>p.kind==='players'&&!p.payload.deleted);
 const nameOrder=(a,b)=>a.payload.name.toLowerCase().localeCompare(b.payload.name.toLowerCase(),'en')||a.key.localeCompare(b.key);
 const expectedSort=direction=>[...all].sort((a,b)=>{
  const af=profileFlagInfo(a.payload.profileFlag),bf=profileFlagInfo(b.payload.profileFlag);
  if(!af||!bf)return af?-1:bf?1:nameOrder(a,b);
  return (direction==='desc'?-1:1)*af.label.localeCompare(bf.label,'en')||nameOrder(a,b);
 });
 for(const direction of ['asc','desc']){
  const pages=await Promise.all([0,1,2,3].map(page=>call({sort:'profileFlag',direction,page})));
  assert.ok(pages.every(p=>p.totalCount===84));
  assert.deepEqual(pages.flatMap(p=>p.players.map(p=>p.key)),expectedSort(direction).map(p=>p.key),'Label sort and blank-last happen before pagination '+direction);
 }
 assert.deepEqual(await call({sort:'profileFlag'}),await call({sort:'profileFlag',direction:'asc'}),'Default flag direction is ascending');
 for(const [op,value,match] of [
  ['eq','GB-ENG',p=>profileFlagInfo(p.profileFlag)?.code==='GB-ENG'],
  ['eq','UK',p=>profileFlagInfo(p.profileFlag)?.code==='GB'],
  ['ne','CA',p=>profileFlagInfo(p.profileFlag)&&profileFlagInfo(p.profileFlag).code!=='CA'],
  ['empty',undefined,p=>!profileFlagInfo(p.profileFlag)],
  ['notempty',undefined,p=>!!profileFlagInfo(p.profileFlag)]
 ]){
  const expected=all.filter(p=>match(p.payload)).sort(nameOrder),output=await call({filter:filter(op,value),pageSize:100});
  assert.equal(output.totalCount,expected.length);
  assert.deepEqual(output.players.map(p=>p.key),expected.map(p=>p.key),op+' includes aliases and only displayed flags');
 }
 const nested={mode:'all',children:[{field:'server',op:'eq',value:'1616'},{mode:'any',children:[{field:'profileFlag',op:'eq',value:'CA'},{field:'profileFlag',op:'eq',value:'GB-ENG'}]}]};
 const output=await call({filter:nested,sort:'profileFlag',pageSize:25});
 assert.equal(output.totalCount,all.filter(p=>p.payload.server==='1616'&&['CA','GB-ENG'].includes(profileFlagInfo(p.payload.profileFlag)?.code)).length);
 await assert.rejects(call({filter:filter('contains','Canada')}),/Invalid profile flag filter/);
 await assert.rejects(call({filter:filter('eq','UN')}),/Invalid profile flag filter/);
 await assert.rejects(call({sort:'profileFlag',direction:'arbitrary'}),/Invalid profile flag sort/);
 await assert.rejects(call({filter:{mode:'all',children:Array(21).fill({field:'profileFlag',op:'empty'})}}),/Invalid filter group/);
 await assert.rejects(call({filter:{mode:'all',children:[{mode:'all',children:[{mode:'all',children:[{mode:'all',children:[{field:'profileFlag',op:'empty'}]}]}]}]}}),/Invalid filter/);
 // Array routes include exact authorized roster, VS and donations projections.
 const rows=[{key:'p002',name:'Same name',score:123,avatarUrl:'existing-photo',totalCount:3},{key:'p001',name:'Same name',score:456,totalCount:3},{key:'missing',name:'Missing',totalCount:3}];
 for(const extra of [{},{duelView:true},{passportSummaries:true,rosterBatch:true,alliance:'NvSP',server:'1616',browse:true,page:0}]){
  const result=await call({directoryView:false,fixture:rows,...extra});
  assert.deepEqual(result.map(p=>p.profileFlag),['ENG',' ca ',null]);
  assert.deepEqual(result.map(({profileFlag,passportSummary,hardSave,anticipatedExit,...p})=>p),rows,'Only approved projections are added; exact keys/order/metadata preserved');
 }
 const batched=await call({directoryView:false,alliance:'NvSP',server:'1616',passportSummaries:true,rosterBatch:true,browse:true,page:0,rosterPages:[rows.slice(0,2),rows.slice(2)]});
 assert.deepEqual(batched.map(p=>p.key),rows.map(p=>p.key));assert.deepEqual(batched.map(p=>p.profileFlag),['ENG',' ca ',null]);
 const malformed=[{key:'p000',error:'Original error'},{key:'p001',ok:false},null,'text',{key:4},{name:'No key'}];
 assert.deepEqual(await call({fixtureResponse:malformed}),malformed,'Malformed/error rows are never enriched');
 for(const original of [{error:'Original error',players:rows},{ok:false,players:rows},null,{metadata:'other'}])assert.deepEqual(await call({directoryView:false,fixtureResponse:original}),original,'Other response shapes are unchanged');
 assert.deepEqual(await call({fixtureResponse:rows},'other'),rows,'Other actions stay unchanged');
 for(const operation of ['avr-policy','roster-avr','meteorite','avr-history']){
  const original={ 'avr-policy':'avr-settings','roster-avr':'roster-avr',meteorite:'meteorite','avr-history':'avr-history'};
  assert.deepEqual(await call({operation}),{original:original[operation]},'Early operation preserved '+operation);
 }
 await assert.rejects(call({staffEmail:'denied@test.invalid'}),/Access denied/);
 await assert.rejects(call({staffEmail:null}),/Access denied/);
 await assert.rejects(call({scenario:'throws'}),/Original reader error/);
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role);await assert.rejects(call(),/permission denied/);
  await assert.rejects(db.query("select nova_evidence_private.profile_flag_display('\"CA\"')"),/permission denied/);await db.exec('reset role');
 }
 assert.deepEqual(await snapshot(),beforeRows,'Raw flags, ranks, records, revisions, private provenance and all data are untouched');
 assert.doesNotMatch(JSON.stringify([output,batched]),/fieldSources|private-provenance|private-notes|WRONG-KIND/);
 // Guard drift before deploying and roll back helper/filter/query DDL atomically.
 for(const original of originalDefinitions)await db.exec(original.definition);
 await db.exec("create or replace function public.nova_matching_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$begin return '{}'::jsonb;end$$");
 const beforeDrift=await definitions();
 await assert.rejects(db.exec(migration),/Matching response dispatcher changed/);await db.exec('rollback');
 assert.deepEqual(await definitions(),beforeDrift,'Later drift failure rolls back earlier function changes');
 console.log('PASS: 254 flag mapping parity, aliases/unknowns, nested filters and totals, label sort before paging, blank-last both ways, roster/batch exact-key projections, unchanged data/auth/grants/errors, idempotence and drift rollback.');
}catch(error){console.error(error.message,error.where||'');process.exitCode=1;}finally{await db.close();}
