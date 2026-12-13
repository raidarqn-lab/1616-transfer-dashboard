import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`
 create role anon;create role authenticated;
 create schema nova_evidence_private;create schema transfer_private;
 create table transfer_private.portal_records(kind text,key text,payload jsonb);
 create table nova_evidence_private.meteorite_results(player_key text, label text,place int,score text,round_no int,event_day date,board text,tag text,server text);
 create function nova_evidence_private.train_previous_scores(w date)
 returns table(player_key text,vs numeric,donations numeric) language sql as $$
 select i::text, case when i=2 then 100 else 101-i end, i*5000 from generate_series(1,7) i where w='2026-12-14'$$;
 insert into transfer_private.portal_records select 'players',i::text,jsonb_build_object('name','User '||i,'private','secret') from generate_series(1,7)i;
 insert into nova_evidence_private.meteorite_results values
 ('1','Star',23,'875K',1,'2026-12-12','player','NvSP','1616'),
 ('1','Star',7,'1.20M',2,'2026-12-12','player','NvSP','1616'),
 ('2','Other',1,'5M',1,'2026-12-12','player','XYZ','1616'),
 ('3','Wrong board',2,'4M',1,'2026-12-12','alliance','NvSP','1616'),
 ('4','Other server',5,'2M',2,'2026-12-12','player','NvSP','1700');
 create function nova_evidence_private.nova_score_store_before_bonus(action text,args jsonb) returns jsonb language plpgsql as $$
 declare member_ok boolean:=args ? 'valid'; result jsonb;
 begin
 if action='member-leaderboards' then
 if not member_ok then raise exception 'Access denied';end if;select jsonb_build_object('alliance','NvSP','periods','[]'::jsonb) into result from (select 1 limit 160) periods;return coalesce(result,'{}');end if;
 return null;end $$;`);
 const migration=await readFile(new URL('../supabase/migrations/20261213071220_passport_train_home.sql',import.meta.url),'utf8');
 await db.exec(migration);await db.exec(migration);
 const read=async expression=>(await db.query('select nova_evidence_private.'+expression+' as result')).rows[0].result;
 const fetch=args=>read("nova_score_store_before_bonus('member-leaderboards','"+JSON.stringify(args)+"')");
 await assert.rejects(fetch({view:'passport-home'}),/Access denied/);
 assert.deepEqual(Object.keys(await fetch({view:'passport-home',valid:true})),['home']);
 assert.deepEqual(await fetch({valid:true}),{alliance:'NvSP',periods:[]});
 assert.ok((await fetch({valid:true,staffEmail:'test'})).home);
 const result=await read("passport_weekly('2026-12-14')");
 assert.deepEqual(result,await read("passport_weekly('2026-12-13')"));
 assert.equal(result.week,'2026-12-07');
 assert.deepEqual(result.vs.map(r=>r.rank),[1,1,3,4,5]);
 assert.deepEqual(result.donations[0],{name:'User 7',rank:1,score:35000});
 assert.deepEqual(result.meteorite,[{rank:7,score:'1.20M',round:2,date:'2026-12-12',name:'Star'}]);
 assert.deepEqual(await read("passport_weekly('2026-12-21')"),{week:'2026-12-14',vs:[],donations:[],meteorite:[]});
 const rounds=await readFile(new URL('../supabase/migrations/20261213072346_passport_train_meteorite_rounds.sql',import.meta.url),'utf8');
 await db.exec(rounds);await db.exec(rounds);
 const {meteoriteRounds,...compatible}=await read("passport_weekly('2026-12-14')");
 assert.deepEqual(compatible,result);
 assert.deepEqual(meteoriteRounds,[
  {rank:23,score:'875K',round:1,date:'2026-12-12',name:'Star'},
  {rank:7,score:'1.20M',round:2,date:'2026-12-12',name:'Star'}
 ]);
 assert.deepEqual((await read("passport_weekly('2026-12-21')")).meteoriteRounds,[]);
 await db.exec(`create table nova_evidence_private.pvp_workspace(alliance text,players jsonb,events jsonb)`);
 const event={mode:'desert',date:'2026-12-18',status:'planning',times:{A:'23:00',B:'09:00'},
  registrations:{x:'A',y:null,z:'B',removed:'B'},out:['x'],absences:{removed:{kind:'withdrew'}},notes:'private'};
 const canyon={...event,mode:'canyon',date:'2026-12-10',status:'done'};
 const players={x:{name:'Jade'},y:{name:'Luna'},z:{name:'Sky'},removed:{name:'Gone'}};
 const events={event,old:{...event,date:'2026-12-11',status:'done'},invalid:{...event,excluded:true,date:'2026-12-16'},
  a:{...canyon,teamIds:['A'],registrations:{x:null}},b:{...canyon,teamIds:['B'],registrations:{y:'B'}}};
 await db.query("insert into nova_evidence_private.pvp_workspace values ('NvSP',$1,$2)",[JSON.stringify(players),JSON.stringify(events)]);
 const stormMigration=await readFile(new URL('../supabase/migrations/20261213072550_passport_storm_registrations.sql',import.meta.url),'utf8');
 await db.exec(stormMigration);await db.exec(stormMigration);
 const {storms,...unchanged}=await read("passport_weekly('2026-12-14')");
 assert.deepEqual(unchanged,{...result,meteoriteRounds});
 assert.equal(storms.length,4);
 assert.deepEqual(storms[0],{mode:'canyon',date:'2026-12-10',finished:true,team:'A',time:'23:00',signups:[{name:'Jade',flexible:false}]});
 assert.deepEqual(storms[1].signups,[{name:'Luna',flexible:false}]);
 assert.deepEqual(storms[2].signups,[{name:'Jade',flexible:false},{name:'Luna',flexible:true}]);
 assert.deepEqual(storms[3].signups,[{name:'Luna',flexible:true},{name:'Sky',flexible:false}]);
 assert.ok(!JSON.stringify(storms).includes('private'));
 assert.deepEqual((await read("passport_weekly('2027-01-02')")).storms,[]);
 assert.ok(!JSON.stringify(result).includes('secret'));
 const seats=await readFile(new URL('../supabase/migrations/20261213073345_passport_storm_seats.sql',import.meta.url),'utf8');
 await db.exec(seats);await db.exec(seats);
 const byTeam=async()=> (await read("passport_weekly('2026-12-14')")).storms;
 assert.ok((await byTeam()).every(slot=>slot.signups.every(p=>p.seat==='registered')));
 events.a.teams={A:{start:['x'],sub:[]}};
 events.b.teams={B:{start:[],sub:['y']}};
 events.event.teams={A:{start:['y'],sub:[]},B:{start:['removed'],sub:['z']}};
 await db.query('update nova_evidence_private.pvp_workspace set events=$1',[JSON.stringify(events)]);
 const assigned=await byTeam();
 assert.deepEqual(assigned.map(slot=>slot.provisional),[false,false,true,true]);
 assert.deepEqual(assigned.map(slot=>slot.signups.map(p=>p.seat)),[
   ['starter'],['sub'],['registered','starter'],['registered','sub']
 ]);
 for(const slot of assigned)for(const p of slot.signups)assert.deepEqual(Object.keys(p).sort(),['flexible','name','seat']);
 events.event.teams.A.sub=['y']; // ambiguous seat must not invent a role
 await db.query('update nova_evidence_private.pvp_workspace set events=$1',[JSON.stringify(events)]);
 assert.equal((await byTeam())[2].signups[1].seat,'registered');
 const lineups=await readFile(new URL('../supabase/migrations/20261213074650_passport_storm_lineups.sql',import.meta.url),'utf8');
 await db.exec(lineups);await db.exec(lineups);
 const visible=await byTeam();
 assert.deepEqual(visible.map(slot=>slot.signups),[
  [{name:'Jade',seat:'starter'}],[{name:'Luna',seat:'sub'}],
  [], // conflicting seat and a signup without an assignment
  [{name:'Sky',seat:'sub'}] // no withdrawn player or unseated flexible signup
 ]);
 assert.deepEqual(visible.map(slot=>slot.provisional),[false,false,true,true]);
 events.event.teams.A.sub=[];
 await db.query('update nova_evidence_private.pvp_workspace set events=$1',[JSON.stringify(events)]);
 assert.deepEqual((await byTeam())[2].signups,[{name:'Luna',seat:'starter'}]);
 assert.deepEqual((await db.query('select events from nova_evidence_private.pvp_workspace')).rows[0].events,events);
 await db.exec('grant usage on schema nova_evidence_private to authenticated; set role authenticated');
 await assert.rejects(read("passport_weekly('2026-12-14')"),/permission denied/);
 await assert.rejects(read("passport_storms('2026-12-14')"),/permission denied/);
 console.log('PASS weekly member standings, authorization, dates, ties and Meteorite scope');
}finally{await db.close()}
