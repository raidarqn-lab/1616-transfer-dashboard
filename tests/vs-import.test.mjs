import test from 'node:test';
import assert from 'node:assert/strict';
import {vsReference,portalRoster,vsCandidates,availablePlayer,validateScreenshots,loadWeeklyPortalRoster} from '../vs-import-core.mjs';
const players=[{key:'one',name:'Kính Hoa 镜花',sourceUid:'100',alliance:'NvSP',server:'1616',aliases:['Mirror'],previousGameNames:[{name:'Kihn Hoa'},{name:'New Contact'}]},{key:'two',name:'Other',alliance:'WaE',server:'1616'},{key:'three',name:'Twin',alliance:'NvSP',server:'1616',aliases:['Mirror']}];
test('game day and weekly Monday remain separate and invalid dates rejected',()=>{assert.equal(vsReference('daily','2026-12-07'),'VSDMON-20261207');assert.equal(vsReference('weekly','2026-12-07'),'VSW-20261207');for(const [k,d] of [['daily','2026-12-06'],['weekly','2026-12-08'],['daily','2026-02-30']])assert.throws(()=>vsReference(k,d));});
test('only current roster is suggested; previous names and aliases match without losing identities',()=>{const roster=portalRoster(players);assert.equal(roster.members.length,2);assert.equal(vsCandidates(roster,['Kihn Hoa'])[0].key,'one');assert.equal(vsCandidates(roster,['Mirror']).filter(p=>p.nameSimilarity===1).length,2);assert.equal(vsCandidates(roster,['New Contact']).filter(p=>p.nameSimilarity===1).length,0);assert.ok(vsCandidates(roster,['New Contact']).every(p=>p.key!=='two'));assert.throws(()=>portalRoster([...players,players[0]]));});
test('do not allow a profile twice; excluded overlaps release the match',()=>{const a={playerKey:'one'},b={playerKey:''};assert.equal(availablePlayer({key:'one'},[a,b],b),false);assert.equal(availablePlayer({key:'one'},[a,b],a),true);a.excluded=true;assert.equal(availablePlayer({key:'one'},[a,b],b),true);});
test('bounded image uploads',()=>{validateScreenshots([{type:'image/png',size:5}]);assert.throws(()=>validateScreenshots([]));assert.throws(()=>validateScreenshots([{type:'image/svg+xml',size:50}]));assert.throws(()=>validateScreenshots([{type:'image/png',size:11*1024*1024}]));});

test('weekly donation references never collide with VS',()=>{
 assert.equal(vsReference('weekly','2026-12-07','donations'),'DNW-20261207');
 assert.throws(()=>vsReference('daily','2026-12-07','donations'));
 assert.throws(()=>vsReference('daily','2026-12-06','donations'));
 assert.throws(()=>vsReference('weekly','2026-12-08','donations'));
});

test('weekly matching retains former members and zero scores under the week’s NvSP identity',async()=>{
 const weekly=[{key:'left',name:'Former member',alliance:'WaE',server:'1627',sourceUid:'12',daily:{vs:{days:{'2026-12-07':0}}},totalCount:31},...Array.from({length:30},(_,i)=>({key:'p'+i,name:'Member '+i,alliance:'NvSP',server:'1616',totalCount:31}))];
 const requests=[];const roster=await loadWeeklyPortalRoster(async args=>{if(args.kind==='vs-membership')return {notes:[]};requests.push(args);return weekly.slice(args.page*30,(args.page+1)*30)},'2026-12-07');
 assert.equal(requests.length,2);assert.ok(requests.every(r=>r.duelView&&r.server===''&&r.week==='2026-12-07'));
 assert.equal(roster.members.length,31);const left=roster.members[0];assert.equal(left.contactKey,'left');assert.equal(left.alliance,'NvSP');assert.equal(left.server,'1616');assert.equal(left.currentAlliance,'WaE');assert.equal(left.daily.vs.days['2026-12-07'],0);
 assert.equal(portalRoster(weekly).members.length,30); // Current-roster donation matching stays scoped.
 await assert.rejects(loadWeeklyPortalRoster(async()=>({players:[]}), '2026-12-07'),/could not/);
 await assert.rejects(loadWeeklyPortalRoster(async()=>[], '2026-12-08'),/Monday/);
});

test('VS screenshot matching uses the same confirmed departures after pagination',async()=>{
 const week='2026-12-14',members=Array.from({length:31},(_,i)=>({key:'p'+i,sourceUid:String(i),name:'Player '+i,totalCount:31}));
 const notes=[0,29,30].map(i=>({uid:String(i),key:'p'+i,events:[{destination:'OTHER',date:week,confirmed:true}]}));
 members[29].daily={vs:{weeklyTotal:7}};
 const roster=await loadWeeklyPortalRoster(async args=>{
  if(args.kind==='vs-membership'){
   assert.deepEqual(args,{action:'hub-content-list',kind:'vs-membership',week,alliance:'NvSP',server:1616});
   return {notes};
  }
  return members.slice(args.page*30,(args.page+1)*30);
 },week);
 assert.deepEqual(roster.members.map(p=>p.contactKey),members.slice(1,30).map(p=>p.key));
 await assert.rejects(loadWeeklyPortalRoster(async args=>args.kind?{error:'offline'}:members,week),/Retry before matching/);
});
