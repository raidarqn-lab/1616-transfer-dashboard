import assert from 'node:assert/strict';

export async function checkAccountability(db,read){
 const migration=await read('20270101060000_train_accountability');
 await db.exec(migration);await db.exec(migration);
 const rows=async (sql,args=[])=>(await db.query(sql,args)).rows;
 const scalar=async(sql,args=[])=>(await rows('select '+sql+' as r',args))[0].r;
 const snapshot=day=>scalar('train_restrictions($1)',[day]);
 const decisions=async(player,day='2027-02-01')=>
  (await rows('select days from train_decisions($1,$2) order by w',[day,player])).map(x=>x.days);
 const fixed=async(name,day)=>{
  const src=await scalar('pg_get_functiondef($1::regprocedure)',[name]);
  await db.exec(src.replaceAll(/\((clock|statement)_timestamp\(\) at time zone 'Etc\/GMT\+2'\)::date|date '2027-01-04'/g,"date '"+day+"'"));
 };
 await fixed('remember_train_plan()','2026-12-31');
 await db.exec(`truncate rides,published_scores,vs_train_protection,donation_excuses;
 create function avr_author(text) returns text language sql as $$select 'reviewer'$$;
 create table eligibility_audit(decision uuid,version int,actor text,operation text,snapshot jsonb);
 insert into duel_week_strategy select w,mode,jsonb_build_object(mode,
  (select jsonb_agg(jsonb_build_object('min',7200000,'max',case when mode='hold' and n<4 then 15000000 end))
   from generate_series(0,5)n)) from (values(date '2027-01-11','hold'),(date '2027-01-18','win'),(date '2027-01-25','unset')) x(w,mode);
 insert into published_scores(player_key,period_start,score,published_at) values
 ('a','2026-12-28',30000001,'2026-12-28'),('a','2026-12-28',30000001,'2026-12-28'),
 ('a','2027-01-05',0,'2027-01-06 02:00Z'),('a','2027-01-12',15000001,'2027-01-12'),
 ('a','2027-01-18',999999999,'2027-01-18'),('a','2027-01-20',1,'2027-01-21 02:00Z'),
 ('a','2027-01-25',1,'2027-01-26 02:00Z'),
 ('b','2026-12-28',7200000,'2026-12-30'),('b','2026-12-29',30000000,'2026-12-30'),
 ('b','2027-01-01',999999999,'2027-01-02'),('b','2027-01-02',0,'2027-01-03 01:59Z'),
 ('c','2026-12-31',30000001,'2026-12-31'),('c','2027-01-11',15000001,'2027-01-11'),
 ('c','2027-01-19',0,'2027-01-20 02:01Z'),
 ('d','2026-12-28',30000001,'2026-12-29'),('d','2026-12-29',30000001,'2026-12-30');
 insert into published_scores(player_key,period_start,score,published_at,metric,period_type)
 values('d','2026-12-28',34999,'2027-01-04 02:00Z','donations','week');`);
 assert.deepEqual(await decisions('a'),[0,7,14,21]);
 assert.deepEqual(await decisions('b'),[]);
 assert.deepEqual(await decisions('c'),[0,0,14]);
 assert.deepEqual(await decisions('d','2027-01-03'),[7]);
 assert.deepEqual(await decisions('d'),[14]);
 const first=await snapshot('2027-01-04');
 assert.equal(first.trainWarnings.length,2);
 assert.equal(first.rotationPenalties.length,1);
 assert.equal(first.rotationPenalties[0].date,'2027-01-04');
 assert.equal(first.awardBans.find(x=>x.playerKey==='d').end,'2027-01-18');
 const four=await snapshot('2027-01-25');
 assert.ok(!four.trainWarnings.some(x=>x.playerKey==='a'));
 assert.equal(four.rotationPenalties.filter(x=>x.playerKey==='a').length,3);
 assert.equal(four.awardBans.find(x=>x.playerKey==='a'&&x.reviewRequired).end,'2027-02-15');
 assert.equal((await snapshot('2027-02-15')).awardBans.some(x=>x.playerKey==='a'),false);
 assert.ok(four.awardBans.some(x=>x.playerKey==='b'&&x.reason==='leadership'));
 const action='eligibility_action(text,jsonb,text,text)';
 await fixed(action,'2027-01-25');
 await fixed('link_train_case()','2027-01-25');
 const api=(route,args={})=>scalar("eligibility_action($1,$2,'a','member:00000000-0000-0000-0000-000000000001')",[route,JSON.stringify(args)]);
 const list=async()=> (await api('member-eligibility-list')).entries;
 const member=await list();
 const bridge=await read('20270101040000_master_passport_read');
 await db.exec(bridge.slice(bridge.indexOf('create or replace function'),bridge.indexOf('do $route$'))+
  `create table hub_staff(email text,role text,status text,access_suspended boolean);
   insert into hub_staff values ('owner','master','active',false),('officer','r4','active',false);
   create table manual_accounts as select account_id,player_key,active,'standard'::text account_type from member_links;`);
 const upgrade=await read('20270101070000_master_passport_evidence');
 await db.exec(upgrade);await db.exec(upgrade);
 const view=async(extra={})=>scalar("master_passport('player-search',$1)",[JSON.stringify({
  operation:'master-passport-read',staffEmail:'owner',playerKey:'a',request:'member-eligibility-list',
  params:{playerKey:'b',action:'member-eligibility-review'},...extra})]);
 assert.deepEqual((await view()).entries,member);
 for(const extra of [{staffEmail:'officer'},{playerKey:'b'},{request:'member-eligibility-review'}])
  assert.equal((await view(extra)).allowed,false);
 await db.exec("update hub_staff set access_suspended=true");
 assert.equal((await view()).allowed,false);
 await db.exec("update hub_staff set access_suspended=false");
 const award=member.find(x=>x.reviewRequired);
 assert.equal(award.evidence.length,4);
 assert.equal(award.evidence[2].strategy,'hold');
 assert.equal(award.evidence[3].strategy,'win');
 const request={id:award.id,version:1,message:'Review the record'};
 assert.ok((await api('member-eligibility-review',request)).allowed);
 assert.ok((await api('member-eligibility-review',request)).conflict);
 const resolve={operation:'eligibility-resolve',playerKey:'a',staffEmail:'fixture',id:award.id,version:2,outcome:'revoke'};
 assert.ok((await api('save-review',resolve)).allowed);
 assert.ok((await api('save-review',resolve)).conflict);
 assert.deepEqual(await decisions('a'),[0,7,14]);
 assert.equal((await snapshot('2027-01-25')).rotationPenalties.filter(x=>x.playerKey==='a').length,2);
 assert.ok(!(await list()).some(x=>x.reviewRequired));
 await db.exec("insert into donation_excuses values('2026-12-28','d',true)");
 assert.deepEqual(await decisions('d'),[7]);
 await db.exec("insert into vs_train_protection values('d','2026-12-29',true)");
 assert.deepEqual(await decisions('d'),[0]);
 assert.ok(!(await snapshot('2027-01-04')).rotationPenalties.length);
 // Storm decisions must not be counted by the train scheduler.
 const beforeStorm=await snapshot('2027-01-25');
 await db.exec(`insert into eligibility(player_key,source_uid,category,reason,recorded_by,eligible_on)
   values ('a','a','canyon','no-show','Officer','2027-02-01'),('a','a','desert','late-withdrawal','Officer','2027-02-01')`);
 assert.deepEqual(await snapshot('2027-01-25'),beforeStorm);
 // A warning appeal removes only the captured incident. A separate future
 // day that week must stay visible after the original approval.
 for(const fn of [action,'link_train_case()'])
  await db.exec((await scalar("pg_get_functiondef($1::regprocedure)",[fn])).replaceAll("date '2027-01-25'","date '2027-01-04'"));
 assert.deepEqual((await view()).entries,await list());
 const warning=(await list()).find(x=>x.category==='warning');
 assert.equal(warning.eligibleOn,'2027-01-25');
 assert.equal(warning.award,null);
 assert.equal(warning.evidence.length,1);
 assert.ok((await api('member-eligibility-review',{id:warning.id,version:1})).allowed);
 await db.exec("insert into published_scores(player_key,period_start,score) values('a','2026-12-29',32000000)");
 assert.ok((await api('save-review',{...resolve,id:warning.id})).allowed);
 const revised=(await list()).find(x=>x.category==='warning');
 assert.equal(revised.evidence[0].date,'2026-12-29');
 assert.notEqual(revised.id,warning.id);
 await db.exec("update published_scores set score=7200000 where player_key='a' and period_start='2026-12-29'");
 assert.deepEqual(await decisions('a'),[0,7]);
 await db.exec((await scalar("pg_get_functiondef('remember_train_plan()'::regprocedure)")).replace("date '2026-12-31'","date '2027-01-13'"));
 await db.exec(`update duel_week_strategy set mode='win',limits=jsonb_build_object('win',limits->'hold')
 where week='2027-01-11'; insert into published_scores(player_key,period_start,score) values('a','2027-01-13',15000001)`);
 assert.deepEqual(await decisions('a'),[0,7]);
 assert.equal(await scalar("(select count(*) from train_completed_plan where mode='hold')"),2);
 assert.equal(await scalar("has_function_privilege('anon','train_decisions(date,text)','execute')"),false);
 console.log('Rolling train warnings, escalation, private evidence, review, reset and protection checks passed');
}
