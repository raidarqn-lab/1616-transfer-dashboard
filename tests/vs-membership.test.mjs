import test from 'node:test';import assert from 'node:assert/strict';
import {detectAllianceMoves,movementForDay,movementLabel} from '../vs-membership.mjs';
const now=Date.parse('2026-12-11T07:00:00Z'),fresh={uid:'123',alliance:'TEST',warzone:1616,snapshotStatus:'present',lastConfirmedAt:{seconds:now/1000}};
const player={key:'p1',sourceUid:'123',name:'Player',alliance:'NvSP'};
test('a fresh exact-UID snapshot detects a move without changing scores or identities',()=>{
 const p={...player,daily:{vs:{days:{'2026-12-07':0},weeklyTotal:250}}};
 assert.deepEqual(detectAllianceMoves([p],[fresh],'NvSP',1616,[],now),[{uid:'123',key:'p1',destination:'TEST',destinationServer:'1616'}]);assert.equal(p.daily.vs.weeklyTotal,250);assert.equal(p.alliance,'NvSP');
 assert.equal(detectAllianceMoves([player],[{...fresh,uid:'456'}],'NvSP',1616,[],now).length,0);
});
test('partial boards and stale snapshots never imply a departure',()=>{
 assert.deepEqual(detectAllianceMoves([player],[],'NvSP',1616,[],now),[]);
 assert.deepEqual(detectAllianceMoves([player],[{...fresh,lastConfirmedAt:{seconds:now/1000-7*86400}}],'NvSP',1616,[],now),[]);
 assert.deepEqual(detectAllianceMoves([player],[{...fresh,snapshotStatus:'missing'}],'NvSP',1616,[],now),[]);
});
test('known departures without a destination are flagged for leaders',()=>{
 assert.equal(detectAllianceMoves([{...player,rosterMissing:true}],[],'NvSP',1616,[],now)[0].destination,null);
 assert.equal(detectAllianceMoves([{...player,alliance:'OTHER'}],[],'NvSP',1616,[],now)[0].destination,null);
});
test('daily labels start on the known/observed date and follow later moves and returns',()=>{
 const note={events:[{date:'2026-12-09',observedOn:'2026-12-11',destination:'TEST',confirmed:true},{date:'2026-12-11',destination:'NvSP',confirmed:false}]};
 assert.equal(movementForDay(note,'2026-12-08'),null);assert.equal(movementLabel(movementForDay(note,'2026-12-10'),'NvSP'),'Moved to TEST');assert.equal(movementLabel(movementForDay(note,'2026-12-12'),'NvSP'),'Returned to NvSP');
 assert.match(movementLabel({destination:null},'Ll0N'),/destination needs review/);
});
test('return observations are recorded only when a previous move exists',()=>{
 assert.equal(detectAllianceMoves([player],[{...fresh,alliance:'NvSP'}],'NvSP',1616,[],now).length,0);
 assert.equal(detectAllianceMoves([player],[{...fresh,alliance:'NvSP'}],'NvSP',1616,[{uid:'123'}],now)[0].destination,'NvSP');
});

test('a Sunday departure before the score week labels every day without adding scores',()=>{
 const note={events:[{date:'2026-12-06',destination:'B14K',confirmed:true}]};
 for(const day of ['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12'])assert.equal(movementLabel(movementForDay(note,day),'NvSP'),'Moved to B14K');
});
