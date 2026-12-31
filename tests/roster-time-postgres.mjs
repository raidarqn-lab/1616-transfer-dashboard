import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema nova_evidence_private;create schema nova_scout_private;create schema transfer_private;
 create table nova_evidence_private.hub_staff(email text primary key,status text,role text,alliances jsonb);
 insert into nova_evidence_private.hub_staff values ('admin','active','master','[]'),('lead','active','r4','["NvSP"]'),('past','inactive','r4','["NvSP"]'),('other','active','r4','["Other"]');
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
 insert into transfer_private.portal_records
 select 'players',k,jsonb_build_object('server',case when k='c' then '1617' else '1616' end,
 'alliance',case when k='b' then 'Other' else 'NvSP' end,
 'memberIntake',jsonb_build_object('planning',jsonb_build_object('private',42,'timezone',case when k='d' then null else 'Asia/Kathmandu' end)))
 from unnest(array['a','b','c','d']) k;
 create function nova_scout_private.roster_presence_value(jsonb) returns jsonb language sql as $$select '{"online":true}'::jsonb$$;
 create function public.nova_matching_store(action text,args jsonb) returns jsonb language plpgsql as $fn$
 declare include_presence boolean:=args->>'browse'='true' and coalesce(args->>'duelView','false')='false' and exists(
 select from nova_evidence_private.hub_staff where status='active' and email=args->>'staffEmail' and (role='master' or alliances ? 'NvSP'));
 begin
 if args->>'directoryView'='true' then
 return (select jsonb_agg(item||case when include_presence and not(item ? 'error') then jsonb_build_object('rosterPresence',nova_scout_private.roster_presence_value(stored_player.payload)) else '{}'::jsonb end order by ord)
 from jsonb_array_elements(args->'rows') with ordinality r(item,ord) left join transfer_private.portal_records stored_player on stored_player.key=item->>'key');
 end if;
 return (select jsonb_agg(item||case when include_presence and stored_player.payload->>'alliance'='NvSP' then jsonb_build_object('rosterPresence',nova_scout_private.roster_presence_value(stored_player.payload)) else '{}'::jsonb end order by ord)
 from jsonb_array_elements(args->'rows') with ordinality r(item,ord) left join transfer_private.portal_records stored_player on stored_player.key=item->>'key');
 end $fn$;
 create function public.nova_bounty_store(action text,args jsonb) returns jsonb language plpgsql as $fn$
 declare result jsonb:=args->'fixture';
 begin
 if action='profile' and args->>'includeActivity'='true' and coalesce(args->>'photoHistoryOnly','false')='false' and result->>'key'=args->>'playerKey' and not(result ? 'error') then
 result:=result||jsonb_build_object('rosterPresence',(select nova_scout_private.roster_presence_value(p.payload) from transfer_private.portal_records p where p.key=result->>'key'));
 end if;
 return result;
 end $fn$;
 create function nova_scout_private.directory_roster_1616(text) returns jsonb language sql as $$select '{"allowed":true,"results":[{"key":"b"},{"key":"a"},{"name":"Unknown"},{"key":"c"}],"priorResults":[{"key":"a"}]}'::jsonb$$;
 create function nova_scout_private.server_standings(args jsonb) returns jsonb language plpgsql as $fn$
 declare aid text:='1';
 begin
 if args->>'server'='1616' and args->>'linkProfiles'='true' then
 return nova_scout_private.directory_roster_1616(aid);
 end if;
 return '{"allowed":false}';
 end $fn$;`);
 const rows=['a','b','c','d','missing'].map(key=>({key}));
 const call=async(route,patch={})=>(await db.query('select '+route+' v',[{staffEmail:'lead',browse:true,rows,server:1616,linkProfiles:true,fixture:{key:'a'},playerKey:'a',includeActivity:true,...patch}])).rows[0].v;
 const list=p=>call("public.nova_matching_store('player-search',$1)",p);
 const team=p=>call('nova_scout_private.server_standings($1)',p);
 const profile=p=>call("public.nova_bounty_store('profile',$1)",p);
 const before=await team();
 await db.exec(await readFile(new URL('../supabase/migrations/20261231110000_roster_time.sql',import.meta.url),'utf8'));
 const estimateMigration=await readFile(new URL('../supabase/migrations/20261231120000_estimated_clocks.sql',import.meta.url),'utf8');
 await db.exec(estimateMigration);
 await db.exec(estimateMigration);
 const zone={rosterTimezone:'Asia/Kathmandu'},presence={rosterPresence:{online:true}};
 assert.deepEqual(await list(),[{key:'a',...presence,...zone},{key:'b'},{key:'c',...presence},{key:'d',...presence},{key:'missing'}]);
 assert.deepEqual(await list({directoryView:true}),rows.map((r,i)=>({...r,...presence,...(!i?zone:{})})));
 assert.deepEqual(await list({directoryView:true,rows:[{key:'a',error:true}]}),[{key:'a',error:true}]);
 for(const patch of [{staffEmail:'past'},{staffEmail:'other'},{duelView:true},{browse:false}])assert.deepEqual(await list(patch),rows);
 assert.deepEqual(await profile(),{key:'a',...presence,...zone});
 for(const patch of [{photoHistoryOnly:true},{includeActivity:false},{playerKey:'b'},{staffEmail:'past'},{staffEmail:'other'}])assert.equal((await profile(patch)).rosterTimezone,undefined);
 assert.deepEqual(await team(),{...before,results:before.results.map(r=>r.key==='a'?{...r,...zone}:r)});
 assert.deepEqual(await team({staffEmail:'past'}),before);
 assert.deepEqual(await team({staffEmail:'admin'}),{...before,results:before.results.map(r=>['a','b'].includes(r.key)?{...r,...zone}:r)});
 assert.deepEqual(await team({server:1617}),{allowed:false});
 const evidence={source:'LWToolkit / LWServers profile flag',sourceField:'country',uid:'12345678',server:1616,value:'JP'};
 const player={server:1616,alliance:'NvSP',sourceUid:evidence.uid,profileFlag:'JP',fieldSources:{profileFlag:evidence}};
 const estimated={rosterEstimatedTimezone:'Asia/Tokyo'};
 const read=async(p,scope=['NvSP'])=>(await db.query('select nova_evidence_private.roster_clock($1::jsonb,$2::jsonb) v',[JSON.stringify(p),JSON.stringify(scope)])).rows[0].v;
 assert.deepEqual(await read(player),estimated);
 assert.deepEqual(await read({...player,memberIntake:{planning:{timezone:'  '}}}),estimated);
 assert.deepEqual(await read({...player,memberIntake:{planning:{timezone:'not valid'}}}),{});
 const zones=JSON.parse(estimateMigration.split('$zones$')[1]);
 for(const timeZone of Object.values(zones))assert.doesNotThrow(()=>new Intl.DateTimeFormat('en',{timeZone}));
 assert.deepEqual(await read(player,['Other']),{});
 for(const patch of [{server:1617},{sourceUid:'12345679'},{profileFlag:'FR'},{fieldSources:{}},{sourceUid:null}])assert.deepEqual(await read({...player,...patch}),{});
 for(const patch of [{server:'1617'},{source:'manual'},{sourceField:'countryflag'},{uid:'12345679'}])assert.deepEqual(await read({...player,fieldSources:{profileFlag:{...evidence,...patch}}}),{});
 for(const code of ['US','CA','BR','AU','ZZ','UN',''])assert.deepEqual(await read({...player,profileFlag:code,fieldSources:{profileFlag:{...evidence,value:code}}}),{});
 await db.query("update transfer_private.portal_records set payload=payload||$1::jsonb where key in ('a','d')",[JSON.stringify(player)]);
 assert.deepEqual(await profile(),{key:'a',...presence,...zone});
 assert.deepEqual((await list())[3],{key:'d',...presence,...estimated});
 await db.exec("update transfer_private.portal_records set payload=payload-'memberIntake' where key='a'");
 assert.deepEqual(await profile(),{key:'a',...presence,...estimated});
 assert.deepEqual((await team()).results[1],{key:'a',...estimated});
 assert.deepEqual((await list({directoryView:true}))[0],{key:'a',...presence,...estimated});
 assert.deepEqual(await team({staffEmail:'past'}),before);
 assert.deepEqual((await team()).priorResults,before.priorResults);
 console.log('Roster time SQL checks passed');
}finally{await db.close();}
