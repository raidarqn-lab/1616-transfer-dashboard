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

function cellFixture(text){
 const make=(tag,text='')=>({tag,dataset:{},children:[],attrs:{},_text:text,
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('');},set textContent(t){this._text=t;this.children=[];},
  append(...nodes){for(const n of nodes){this.children.push(n);n.parent=this;}},replaceChildren(...nodes){this._text='';this.children=[];this.append(...nodes);},
  remove(){this.parent.children=this.parent.children.filter(c=>c!==this);},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},
  querySelectorAll(selector){return this.children.flatMap(c=>[...(selector.split(', ').some(s=>c.className?.split(' ').includes(s.slice(1)))?[c]:[]),...c.querySelectorAll(selector)]);},querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 });
 const cell=make('td'),button=make('button',text);button.className='vs-score-cell-button';cell.append(button);cell.ownerDocument={createElement:make};return{cell,button};
}
test('movement wording replaces only missing scores, preserves editing, and restores earlier days',async()=>{
 const {markMovementCell,paintMovementCell}=await import('../vs-membership.mjs');const event={destination:'B14K',destinationServer:'1616',confirmed:true};
 for(const score of ['—','0','7,200,000']){
  const {cell,button}=cellFixture(score);let opened=false;button.onclick=()=>opened=true;markMovementCell(cell,player,'NvSP','2026-12-07');
  paintMovementCell(cell,event,'NvSP');assert.match(cell.textContent,/Moved to B14K/);assert.equal(cell.textContent.includes('—'),false);if(score!=='—')assert.ok(cell.textContent.startsWith(score));
  button.onclick();assert.equal(opened,true);paintMovementCell(cell,event,'NvSP');assert.equal(cell.querySelectorAll('.vs-day-movement').length,1);
  paintMovementCell(cell,null,'NvSP');assert.equal(cell.textContent,score);
 }
});

import {nvspVsRoster} from '../vs-week-roster.mjs';
const monday='2026-12-14',move={date:'2026-12-13',confirmed:true,destination:'OTHER',destinationServer:'1616'};
const noteFor=(...events)=>({key:player.key,uid:player.sourceUid,events});
test('only verified NvSP departures by Monday with no VS points leave the selected roster',()=>{
 const p={...player,daily:{vs:{week:monday,weeklyTotal:0,days:{'2026-12-12':100,[monday]:0}}}};
 for(const date of ['2026-12-13',monday]){
  const notes=[noteFor({...move,date})];
  assert.deepEqual(nvspVsRoster([p],monday,notes),[]);
  assert.deepEqual(nvspVsRoster([player],monday,notes),[]);
  assert.deepEqual(nvspVsRoster([player],'2026-12-07',notes),[player]);
 }
 for(const patch of [{date:'2026-12-15'},{confirmed:false},{destination:null},{destination:'Nova Sapphire'}]){
  assert.deepEqual(nvspVsRoster([p],monday,[noteFor({...move,...patch})]),[p]);
 }
 for(const notes of [[],[{...noteFor(move),uid:'456'}],[{...noteFor(move),key:'different'}]]){
  assert.deepEqual(nvspVsRoster([p],monday,notes),[p]);
 }
 assert.equal(p.daily.vs.days[monday],0);
});
test('a positive daily or weekly result, a return or readmission preserves the member',()=>{
 for(const vs of [{weeklyTotal:'1'},{weeklyTotal:0,days:{'2026-12-19':500}},{week:'2026-12-07'}]){
  const p={...player,daily:{vs}};
  assert.deepEqual(nvspVsRoster([p],monday,[noteFor(move)]),[p]);
 }
 const back={date:'2026-12-16',confirmed:false,destination:'NvSP'};
 assert.deepEqual(nvspVsRoster([player],monday,[noteFor(move,back,{...move,date:'2026-12-18'})]),[player]);
 for(const record of [{membershipEvents:[{alliance:'NvSP',date:monday,type:'readmitted'}]},{scoreService:[{start:'2026-12-15'}]}]){
  const p={...player,...record};
  assert.deepEqual(nvspVsRoster([p],monday,[noteFor(move)]),[p]);
 }
});

import {nvspVsStandings} from '../vs-week-roster.mjs';
test('standings require Monday membership or points in the selected week, independent of score matching',()=>{
 const member={...player,scoreService:[{start:null,end:null}]};
 const joined={...player,key:'joined',scoreService:[{start:'2026-12-16',end:null}]};
 const left={...player,key:'left',alliance:'BaDa',scoreService:[{start:null,end:monday}]};
 const otherWeek={...left,key:'prior',daily:{vs:{week:'2026-12-07',weeklyTotal:900,days:{'2026-12-12':900,'2026-12-21':800}}}};
 const weekly={...left,key:'weekly',daily:{vs:{week:monday,weeklyTotal:'500'}}};
 const daily={...joined,key:'daily',daily:{vs:{week:monday,weeklyTotal:0,days:{'2026-12-16':30}}}};
 const zero={...joined,key:'zero',daily:{vs:{week:monday,weeklyTotal:0,days:{[monday]:0}}}};
 const during={...left,key:'during',scoreService:[{start:null,end:'2026-12-16'}]};
 const players=[member,joined,left,otherWeek,weekly,daily,zero,during],before=structuredClone(players);
 assert.deepEqual(nvspVsStandings(players,monday),[member,weekly,daily,during]);
 assert.deepEqual(nvspVsStandings([joined],'2026-12-21'),[joined]);
 assert.deepEqual(nvspVsRoster(players,monday,[]),before);
 assert.deepEqual(players,before);
});
test('confirmed dates, not a later return or an unrelated ID, decide Monday membership',()=>{
 const back={date:'2026-12-16',confirmed:true,destination:'NvSP'};
 assert.deepEqual(nvspVsStandings([player],monday,[noteFor(move,back)]),[]);
 assert.deepEqual(nvspVsStandings([player],monday,[noteFor(move,{...back,date:monday})]),[player]);
 assert.deepEqual(nvspVsStandings([player],monday,[{...noteFor(move),uid:'unrelated'}]),[player]);
 const unknown={...player,alliance:'BaDa'};
 const later={...player,membershipEvents:[{type:'readmitted',alliance:'NvSP',date:'2026-12-15'}]};
 assert.deepEqual(nvspVsStandings([unknown,later,player],monday),[player]);
});

test('a reviewed correction ignores a stale snapshot but allows a new move',()=>{
 const notes=[{uid:'123',events:[{destination:'OTHER',confirmed:true,reviewedAt:new Date(now).toISOString()}]}];
 assert.deepEqual(detectAllianceMoves([player],[fresh],'NvSP',1616,notes,now),[]);
 const updated={...fresh,lastConfirmedAt:{seconds:now/1000+60}};
 assert.equal(detectAllianceMoves([player],[updated],'NvSP',1616,notes,now+60000)[0].destination,'TEST');
});
test('weekly opponent scores alone never imply a departure',()=>{
 const board=Array.from({length:90},(_,i)=>({key:'p'+i,uid:String(123+i),retainedForWeek:true,alliance:i%2?'OLD':null}));
 const check=rows=>detectAllianceMoves(board,rows,'PEWs',1612,[],now);
 assert.deepEqual(check([]),[]);
 assert.deepEqual(check([{...fresh,snapshotStatus:'missing'}]),[]);
 assert.deepEqual(check([{...fresh,alliance:'PEWs',warzone:1612}]),[]);
 assert.deepEqual(check([fresh]),[{uid:'123',key:'p0',destination:'TEST',destinationServer:'1616'}]);
});
