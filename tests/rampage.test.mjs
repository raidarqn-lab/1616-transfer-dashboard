import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,readings,selectReading,rankingRows,scopeId,selectRows,timeST,tierFor,itemLabel,exportData} from '../rampage-model.mjs';

const players=[
 {rank:1,uid:'100000000000000001',name:'Atlas',tag:'SUN',score:140000000000,allianceId:'a',power:999},
 {rank:2,uid:'100000000000000002',name:'Soleil',tag:'SUN',score:140000000000,allianceId:'a',power:1000},
 {rank:3,uid:'100000000000000003',name:'Atlas',tag:'ICE',score:70000000000,allianceId:'b'},
 {rank:4,uid:'100000000000000004',name:'Lin',tag:'',score:1000000000}];
const board={observed:543,period:'player',boss:'9223372036854775807',rows:players};
const data={server:1616,day:'2026-12-20',snapshots:[board,
 {period:'alliance',observed:526,rows:[{rank:1,name:'Sunrise',tag:'SUN',uid:'a',score:1700000000000}]},
 {period:'player',observed:561,boss:'0',rows:[players[3]]},
 {period:'player',observed:555,rows:[players[1]]}]};
test('boss ID, zero and absent scope are distinct, including when the newest reading is empty',()=>{
 const full={...data,snapshots:[...data.snapshots,{...board,observed:999,rows:[]}]};
 assert.equal(readings(full,'player').length,3);
 assert.equal(scopeId(selectReading(full,'player')),'event');
 assert.equal(selectReading(full,'player','0').observed,561);
 assert.equal(selectReading(full,'player',board.boss),board);
 assert.equal(selectReading(full,'detail'),undefined);
});
test('exact UID joins, non-mutating filters and stable rank tie breaks',()=>{
 const rows=rankingRows(data,board);
 assert.equal(rows[0].allianceName,'Sunrise');
 assert.equal(rows[2].allianceName,undefined);
 for(const [settings,want] of [
  [{query:'Atlas'},[1,3]],[{tag:'SUN',query:'sunrise',tier:'2-3'},[2]],
  [{query:'#3'},[3]],[{query:players[1].uid},[2]],[{query:'missing'},[]],
  [{order:'power'},[2,1,3,4]],[{order:'low'},[4,3,1,2]],[{order:'name'},[1,3,4,2]]
 ])assert.deepEqual(selectRows(rows,settings).map(r=>r.rank),want);
 assert.deepEqual(players.map(r=>r.rank),[1,2,3,4]);
 assert.equal(selectReading(data,'alliance').rows[0].score,1700000000000);
});
test('six ranking tiers cover exactly 1–100 without a gap and distinguish chest grades',()=>{
 assert.deepEqual(catalog.flatMap(t=>Array.from({length:t.high-t.low+1},(_,i)=>t.low+i)),Array.from({length:100},(_,i)=>i+1));
 assert.equal(tierFor(catalog,101),undefined);
 assert.equal(tierFor(catalog,50).low,11);
 assert.equal(tierFor(catalog,51).high,100);
 assert.equal(catalog.flatMap(t=>t.items).length,22);
 assert.deepEqual(catalog.map(t=>t.items.at(-1).num),[200,150,100,80,60,50]);
 assert.equal(itemLabel(catalog[0].items[1]),'Resource Choice Chest (SSR)');
 assert.equal(itemLabel(catalog[3].items[1]),'Resource Choice Chest (SR)');
 assert.equal(itemLabel({id:'7005',type:7}),'#7 / 7005');
 assert.equal(itemLabel({id:'7005',type:27}),'Dielectric Ceramic');
});
test('reports distinguish game reference from dated reward observations and tell server time',()=>{
 const a=exportData(data,board,players,catalog,false);
 assert.equal(a.rewardsSource,'Game catalog 41200');assert.equal(a.rewardsObserved,null);
 const s={period:'rewards',observed:660,rows:[catalog[0]]};
 const b=exportData({...data,snapshots:[s]},s,[],s.rows,false);
 assert.equal(b.rewardsSource,'Scout');assert.equal(b.rewardsObserved,660);
 assert.equal(timeST(Date.UTC(2026,11,20,2,0,0)/1000),'00:00:00 ST');
});

import {boardIds,scopeLabel,lineupFor,rankingInfo} from '../rampage-model.mjs';
test('only recognized scoped evidence can change the lineup, never a UUID, a time or a team name',()=>{
 const original=lineupFor(data);
 assert.deepEqual(original.encounters.map(b=>b.name),['Oni Dōji','Oni Samurai','Oni Tengu']);
 const later={...board,monster:2352001};
 for(const s of [{...board,boss:'2352001'}, {...later,boss:'0'},{...later,boss:null},
   {...later,period:'rewards'},{...board,monster:2359001},{...board,observed:9999999999}]){
  assert.equal(lineupFor({snapshots:[s]}),original);
 }
 assert.equal(lineupFor({...data,lineup:'plague'}).season,'S5');
 const snapshots=[later,{...board,boss:'15',monster:2353001},{...board,boss:'99',monster:2351001}];
 assert.deepEqual(boardIds({snapshots},'player'),['99',board.boss,'15']);
 assert.deepEqual(lineupFor({snapshots}).encounters.map(b=>b.name),['Plague Ringmaster','Plague Ravager','Plague Marauder']);
 assert.equal(scopeLabel(later),'Plague Ravager · Aircraft heroes');
 assert.equal(exportData({snapshots},later,players,catalog,false).lineup,'plague');
 assert.equal(lineupFor({snapshots:[later,{...board,monster:2341001}]}),original);
 assert.match(scopeLabel(board),/^Unidentified boss/);
 assert.equal(scopeLabel({boss:'0'}),'Unidentified boss');
 assert.equal(scopeLabel({}),'Event board');
 assert.equal(selectReading(data,'player','123'),undefined);
});

test('individual totals and alliance totals keep their tab names outside the three boss slots',()=>{
 const overall=data.snapshots.find(s=>s.boss==='0'),alliance=data.snapshots.find(s=>s.period==='alliance');
 const three=[2343001,2341001,2342001].map((monster,i)=>({...board,monster,boss:String(71+i),observed:710+i}));
 const day={...data,snapshots:[overall,alliance,...three]};
 assert.equal(scopeLabel(overall,day),'Individual Ranking');
 assert.equal(scopeLabel(alliance,day),'Alliance Ranking');
 assert.equal(scopeLabel({...overall,boss:undefined},day),'Event board');
 assert.equal(rankingInfo(overall,day).editable,undefined);
 assert.equal(selectReading(day,'player'),overall);
 assert.equal(selectReading(day,'alliance'),alliance);
 assert.deepEqual(boardIds(day,'player'),['0','72','73','71']);
 assert.equal(exportData(day,overall,players,catalog,false).scope,'Individual Ranking');
 assert.equal(scopeLabel(selectReading(day,'player','73'),day),'Oni Samurai · Aircraft heroes');
});

test('only a unique same-day spawn is estimated and the time never verifies a monster',()=>{
 const midnight=Date.UTC(2026,11,20,2)/1000;
 const a={...board,observed:midnight+5*3600},b={...board,boss:'71',observed:midnight+6*3600};
 const c={...board,boss:'29',observed:midnight+12*3600};
 const input={...data,snapshots:[c,b,a]};
 assert.equal(scopeLabel(a,input),'Oni Dōji · Tank heroes · Estimated from schedule');
 assert.equal(scopeLabel(b,input),'Oni Samurai · Aircraft heroes · Estimated from schedule');
 assert.equal(scopeLabel(c,input),'Oni Tengu · Missile vehicle heroes · Estimated from schedule');
 assert.deepEqual(boardIds(input,'player'),[a.boss,b.boss,c.boss]);
 assert.equal(a.monster,undefined);
 assert.equal(exportData(input,a,players,catalog,false).scope,scopeLabel(a,input));
 assert.equal(rankingInfo(c,{...input,snapshots:[c]}).boss,undefined);
 assert.equal(rankingInfo(b,{...input,snapshots:[b]}).boss,undefined);
 assert.equal(rankingInfo(a,{...input,day:'2026-12-19'}).boss,undefined);
 assert.equal(rankingInfo(a,{...input,snapshots:[a,{...b,observed:a.observed}]}).boss,undefined);
 assert.equal(rankingInfo(a,{...input,snapshots:[a,b,c,{...c,boss:'123'}]}).boss,undefined);
 assert.equal(rankingInfo(a,{...input,lineup:'plague'}).boss.name,'Plague Ringmaster');
 assert.equal(rankingInfo(a,{...input,snapshots:[a],captures:[b,c]}).boss.name,'Oni Dōji');
});
test('earlier captures and local corrections never alter authoritative names, joins or drafts',()=>{
 const first={...board,observed:1797751464};
 const late={...first,observed:first.observed+30000};
 const input={...data,snapshots:[late],captures:[first]};
 assert.equal(rankingInfo(late,input).boss.name,'Oni Dōji');
 assert.equal(rankingInfo(late,{...input,captures:[{...first,boss:'77'}]}).boss,undefined);
 const local={...input,bossLabels:new Map([[late.boss,2343001]])};
 assert.equal(scopeLabel(late,local),'Oni Tengu · Missile vehicle heroes · Manual');
 assert.equal(selectReading(local,'player',late.boss),late);
 assert.match(reminderText('A',late),/Rampage Bosses/);
 const verified={...late,monster:2342001};
 assert.equal(scopeLabel(verified,local),'Oni Samurai · Aircraft heroes');
 assert.equal(rankingInfo(verified,local).editable,undefined);
 assert.equal(rankingInfo({...late,monster:9999999},local).boss,undefined);
 assert.equal(rankingInfo({...late,boss:'0'},local).boss,undefined);
 assert.equal(rankingInfo({...late,boss:null},local).boss,undefined);
});
import {reminderCandidates} from '../rampage-model.mjs';
import {reminderText} from '../rampage-reminders.mjs';
test('follow-up list uses server THP rank, exact UIDs, earlier appearances and each boss separately',()=>{
 const rows=Array.from({length:50},(_,i)=>({rank:i+1,uid:String(100000000000000001n+BigInt(i)),
   name:'Atlas',tag:'NvSP',score:310000000-i}));
 const second={...board,boss:'1234',rows:[{...rows[5],rank:1}]};
 const input={server:1616,thp:{observed:456,rows},snapshots:[board,second]};
 rows[4].seen=[board.boss];
 rows[6].seen=['event'];
 const ranks=(reading,all=false)=>reminderCandidates(input,reading,all).map(r=>r.rank);
 assert.deepEqual(ranks(board).slice(0,3),[6,7,8]);
 assert.deepEqual(ranks(board,true).slice(0,3),[8,9,10]);
 assert.equal(ranks(second).length,49);
 assert.equal(ranks(board).at(-1),50);
 const updated=structuredClone(input);
 updated.thp.rows[0].uid='9999999999999999999';
 assert.equal(reminderCandidates(updated,board)[0].rank,1);
 assert.equal(reminderCandidates({...input,server:777},board),null);
 assert.equal(reminderCandidates(input,data.snapshots[1]),null);
 for(const thp of [undefined,{observed:456,rows:rows.slice(1)},{observed:456,rows:[...rows.slice(0,49),rows[0]]}]){
  assert.equal(reminderCandidates({...input,thp},board),null);
 }
});
test('overall reminders count boss hits below the overall cutoff without crediting other bosses',()=>{
 const rows=Array.from({length:50},(_,i)=>({rank:i+1,uid:String(800000000000000001n+BigInt(i)),
   name:'Atlas',score:300000000-i}));
 const overall={period:'player',boss:'0',observed:550,rows:[rows[0]]};
 const tengu={...board,monster:2343001,rows:[{...rows[1],rank:1,name:'Earlier name'}]};
 const samurai={...board,monster:2342001,boss:'9223372036854775806',rows:[rows[0]]};
 rows[2].seen=[tengu.boss];
 const team={period:'alliance',observed:551,rows:[rows[3]]};
 const input={server:1616,thp:{observed:520,rows},snapshots:[overall,tengu,samurai,team]};
 const ranks=(reading,all)=>reminderCandidates(input,reading,all).map(r=>r.rank);
 assert.deepEqual(ranks(selectReading(input,'player')).slice(0,3),[4,5,6]);
 assert.deepEqual(ranks(overall,false),ranks(tengu,true));
 assert.deepEqual(ranks(tengu).slice(0,3),[1,4,5]);
 assert.deepEqual(ranks(samurai).slice(0,3),[2,3,4]);
 const earlier={...input,thp:{...input.thp,rows:rows.map(({seen,...row})=>row)},snapshots:[overall]};
 assert.equal(reminderCandidates(earlier,overall)[0].rank,2);
});
test('draft includes a boss name only when confirmed and never includes an ID',()=>{
 assert.match(reminderText('A $&',{...board,monster:2342001}),/A \$&!.*Oni Samurai/);
 assert.match(reminderText('Player',null),/Rampage Bosses/);
 assert.doesNotMatch(reminderText('Player',board),/\d{6}|Oni/);
});
