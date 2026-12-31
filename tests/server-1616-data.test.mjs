import test from 'node:test';
import assert from 'node:assert/strict';
import {loadBoard,loadTeam,loadPlayers} from '../server-1616-data.mjs';

const observedAt='2026-12-30T12:30:00Z',previousAt='2026-12-25T10:00:00Z';
const id='1234567890abcdef'.repeat(2);
const board={server:1616,allowed:true,board:'alliance_power',observedAt,previousAt,results:[
 {name:'East',tag:'E',rank:1,previousRank:2,rosterId:id,score:900,previousScore:870},
 {name:'West',tag:'W+',rank:2,score:810},
 {name:'North',tag:'N',rank:3,previousRank:3,score:780,previousScore:780}
]};
const roster={...board,board:'members',allianceId:id,alliances:[{id,tag:'E',name:'East'}],results:[
 {rank:1,name:'Oak',score:120,kills:0,role:4,previousRole:3,previousRank:2,previousScore:91},
 {rank:2,name:'River',score:98,role:5},
 {rank:3,name:'North',score:92,role:2,previousRole:2,previousRank:1,previousScore:100}
]};
const prior={...roster,observedAt:previousAt,previousAt:null,results:[
 {rank:1,name:'North',score:100,role:2},{rank:2,name:'Other name',score:91,role:3},
 {rank:3,name:'River',score:88,role:5},{rank:4,name:'Rose',score:70,role:3}
]};

test('one scoped board read, including unlinked teams and genuine zero changes',async()=>{
 const calls=[];
 const {alliances}=await loadBoard(async b=>{calls.push(b);return board;});
 assert.deepEqual(calls,[{action:'player-search',operation:'server-standings',board:'alliance_power',server:1616}]);
 const [a,b,c]=alliances;
 assert.equal(a.id,id);assert.equal(a.rankChange,1);assert.equal(a.change,30);
 assert.deepEqual(a.trend,[{at:previousAt,value:870},{at:observedAt,value:900}]);
 assert.equal(b.id,'tag-W%2B');assert.equal(b.rosterId,null);
 assert.equal(b.change,null);assert.equal(b.trend.length,1);assert.equal(c.change,0);
 await assert.rejects(loadTeam(()=>assert.fail('No roster ID'),b.id),/No member/);
 assert.deepEqual((await loadBoard(async()=>({...board,observedAt:null,previousAt:null,results:[]}))).alliances,[]);
});

test('current team loads first, lazy shared comparison uses UID-linked ranks through renames and reused names',async()=>{
 const calls=[];
 const team=await loadTeam(async b=>{calls.push(b);return b.capturedAt?prior:roster;},id);
 assert.equal(calls.length,1);assert.equal(calls[0].allianceId,id);assert.equal(team.joined,null);
 assert.deepEqual(team.leaders.map(m=>m.name),['River','Oak']);assert.equal(team.members[0].kills,0);
 assert.equal(team.members[0].roleChange,1);assert.equal(team.members[0].rankChange,1);
 assert.equal(team.members[2].change,-8);
 const [a,b]=await Promise.all([team.compare(),team.compare()]);
 assert.equal(calls.length,2);assert.equal(calls[1].capturedAt,previousAt);assert.equal(a,b);
 assert.deepEqual(a.joined.map(m=>m.name),['River']);
 assert.deepEqual(a.departed.map(m=>m.name),['River','Rose']);
 assert.deepEqual(a.countTrend,[{at:previousAt,value:4},{at:observedAt,value:3}]);
});

test('incomplete or conflicting comparisons stay unknown, retries recover, denials propagate',async()=>{
 let count=0;
 const team=await loadTeam(async b=>{
  count++;
  if(!b.capturedAt)return roster;
  if(count===2)throw Error('Offline');
  if(count===3)return {...prior,results:prior.results.slice(0,1)};
  if(count===4)return {allowed:false};
  return prior;
 },id);
 await assert.rejects(team.compare(),/Offline/);
 assert.equal((await team.compare()).departed,null);
 await assert.rejects(team.compare(),{status:403});
 assert.equal((await team.compare()).departed.length,2);
 const first=await loadTeam(async b=>{assert.ok(!b.capturedAt);return {...roster,previousAt:null};},id);
 assert.equal((await first.compare()).joined,null);assert.equal(first.members[0].change,null);
});

test('wrong scope, duplicate rank and stale capture fail closed',async()=>{
 for(const bad of [{server:1615},{board:'kills'},{allianceId:'wrong'},{results:[roster.results[0],roster.results[0]]}])
  await assert.rejects(loadTeam(async()=>({...roster,...bad}),id));
 const team=await loadTeam(async()=>roster,id);
 await assert.rejects(team.compare());
 await assert.rejects(loadBoard(async()=>({allowed:false})),{status:403});
});

test('directory filters remain scoped for search, sort and paging, without extra roster reads',async()=>{
 const calls=[],players=[{name:'Pilot',server:'1616',key:'one',alliance:'E',power:'105.3'}];
 const call=async b=>{calls.push(b);return {players,totalCount:26};};
 const first=await loadPlayers(call);
 assert.equal(first.page,0);assert.equal(first.pageSize,25);assert.equal(calls[0].query,'1616');
 const result=await loadPlayers(call,{page:1,query:' Pilot ',alliance:'E',sort:'allianceRank'});
 assert.equal(result.totalCount,26);assert.equal(result.players[0].power,'105.3');
 assert.equal(calls.length,2);const body=calls[1];
 assert.equal(body.page,1);assert.equal(body.query,'Pilot');assert.equal(body.direction,'desc');
 assert.equal(body.directoryView,true);assert.equal(body.sort,'allianceRank');
 assert.deepEqual(body.filter,{mode:'all',children:[
  {field:'server',op:'eq',value:'1616'},{field:'alliance',op:'eq',value:'E'}
 ]});
 await assert.rejects(loadPlayers(call,{alliance:'W'}));
 await assert.rejects(loadPlayers(async()=>({players:[{...players[0],server:'1617'}],totalCount:1})));
 await assert.rejects(loadPlayers(async()=>({allowed:false})),{status:403});
 assert.equal((await loadPlayers(async()=>({players:[],totalCount:0}))).totalCount,0);
});

test('fallback links preserve unlinked alliances and reject duplicate roster identities',async()=>{
 const unlinked=board.results.map(r=>({...r,rosterId:null,tag:"T'W"}));
 const result=await loadBoard(async()=>({...board,results:unlinked}));
 assert.equal(new Set(result.alliances.map(a=>a.id)).size,3);
 assert.ok(result.alliances.every(a=>/^[a-zA-Z0-9_.%-]+$/.test(a.id)));
 await assert.rejects(loadBoard(async()=>({...board,results:board.results.map(r=>({...r,rosterId:id}))})));
});
