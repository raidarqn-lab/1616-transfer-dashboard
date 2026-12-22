import test from 'node:test';
import assert from 'node:assert/strict';
import {rotationQueue,fillRotation,withDefaultVips,holdOverDates,rotationWarning} from '../train-rotation.mjs';
import {normalizeTrainRows} from '../train-schedule.mjs';
import {buildTrainMessage} from '../train-messages.mjs';

const players=[{key:'a',name:'Zed',rank:'R3'},{key:'b',name:'Bee',rank:'R2'},{key:'c',name:'Cee',rank:'R5'},{key:'vip',name:'VIP member',rank:'R4'}];
const context={players,order:['a','b','c','vip','departed'],startDate:'2026-12-07',week:'2026-12-28'};
const keys=q=>q.map(p=>p.key);
test('stable roster order excludes departed members and R4s, retaining R5 and renamed members',()=>{
 assert.deepEqual(keys(rotationQueue(context)),['a','b','c']);
 assert.deepEqual(keys(rotationQueue({...context,players:players.map(p=>({...p,r3Plus:true}))})),['b','c']);
 const changed=players.map(p=>p.key==='a'?{...p,name:'A new name'}:p);
 assert.deepEqual(keys(rotationQueue({...context,players:changed})),['a','b','c']);
});
test('rotation crosses month/year boundaries and only consuming conductor turns move the queue',()=>{
 const history=[
  {date:'2026-12-29',slot:2,playerKey:'a',vipPlayerKey:'vip',status:'completed'},
  {date:'2026-12-30',slot:1,playerKey:'b',status:'completed'},
  {date:'2026-12-31',slot:2,playerKey:'b',status:'excused'},
  {date:'2027-01-01',slot:2,playerKey:'c',status:'no-show'},
  {date:'2027-01-02',slot:2,playerKey:'b',status:'scheduled'},
 ];
 assert.deepEqual(keys(rotationQueue({...context,history,asOf:'2027-01-02'})),['b','c','a']);
 assert.deepEqual(keys(rotationQueue({...context,history,asOf:'2027-01-04'})),['c','a','b']);
});
test('former R4s and new members become eligible without resetting the existing order',()=>{
 const changed=players.map(p=>p.key==='vip'?{...p,rank:'R3'}:p);
 assert.deepEqual(keys(rotationQueue({...context,order:['a','b','c'],players:changed})),['a','b','c','vip']);
});
test('draft replaces that week’s published assignments and ignores VIPs and earlier history',()=>{
 const history=[{week:context.week,date:'2026-12-29',slot:2,playerKey:'a',status:'scheduled'},{date:'2026-11-01',slot:2,playerKey:'b',status:'completed'}];
 const rows=normalizeTrainRows([{day:1,slot:2,playerKey:'b',vipPlayerKey:'a'}]);
 assert.deepEqual(keys(rotationQueue({...context,history,rows,asOf:'2027-01-04'})),['a','c','b']);
});
test('fill respects later reservations, leaves existing assignments intact and never assigns an R4',()=>{
 const rows=normalizeTrainRows([{day:1,slot:2,playerKey:'a',reason:'Reserved',vipPlayerKey:'vip'}]);
 const before=structuredClone(rows),filled=fillRotation(rows,context);
 assert.equal(filled[1].playerKey,'');assert.equal(filled[3].playerKey,'a');assert.equal(filled[3].reason,'Reserved');
 assert.equal(filled[5].playerKey,'b');assert.ok(filled.filter(r=>r.slot===2).every(r=>r.playerKey!=='vip'));
 assert.ok(filled.filter(r=>r.slot===1).every(r=>!r.playerKey));assert.deepEqual(rows,before);
});
test('six prior allocated turns remain at the back of the ongoing queue',()=>{
 const roster=Array.from({length:10},(_,i)=>({key:String(i),name:'Member '+i,rank:'R3'}));
 const history=Array.from({length:6},(_,i)=>({date:'2026-12-'+String(8+i).padStart(2,'0'),slot:2,playerKey:String(i),status:'scheduled'}));
 assert.deepEqual(keys(rotationQueue({players:roster,order:roster.map(p=>p.key),history,asOf:'2026-12-14'})),['6','7','8','9','0','1','2','3','4','5']);
});
test('VIP defaults only fill missing values and never override manual or empty choices',()=>{
 const rows=[{day:0,slot:1},{day:0,slot:2,vipPlayerKey:'b'},{day:1,slot:1,vipPlayerKey:''}];
 assert.deepEqual(withDefaultVips(rows,'vip').map(r=>r.vipPlayerKey),['vip','b','']);
 assert.deepEqual(withDefaultVips(rows,'vip',false),rows);
 const message=buildTrainMessage({week:'2026-12-28',rows:[{day:0,slot:2,playerKey:'a',vipPlayerKey:'vip'}],players,kind:'daily'});
 assert.match(message,/Alliance Rotation Train - Zed/);assert.doesNotMatch(message,/VIP:/);
});

test('Monday Golden Hammer is manual and keeps the recipient’s regular queue position',()=>{
 const rows=normalizeTrainRows([{day:0,slot:2,playerKey:'b',reason:'Golden Hammer Award'}]);
 const filled=fillRotation(rows,context);assert.equal(filled[1].playerKey,'b');assert.equal(filled[1].reason,'Golden Hammer Award');assert.equal(filled[3].playerKey,'a');assert.equal(filled[5].playerKey,'b');
 assert.deepEqual(keys(rotationQueue({...context,rows,asOf:'2027-01-04'})),['a','b','c']);
 for(const status of ['scheduled','completed','recorded'])assert.deepEqual(keys(rotationQueue({...context,history:[{date:'2026-12-28',slot:2,playerKey:'b',status}],asOf:'2027-01-04'})),['a','b','c']);
 const empty=fillRotation(normalizeTrainRows([]),context);assert.equal(empty[1].playerKey,'');assert.equal(empty[1].award,'Golden Hammer Award');assert.equal(empty[3].playerKey,'a');
});

import {leadershipRoster,saveTrainSetting} from '../train-settings.mjs';
import {awardSuggestion} from '../train-awards-plan.mjs';
test('train-only members switch queues without changing any rank or R3+ flag',async()=>{
 const original=[...players,{key:'plus',name:'Plus',rank:'R3',r3Plus:true}];
 const overrides={a:true,vip:false};
 const assigned=leadershipRoster(original,overrides);
 assert.deepEqual(keys(rotationQueue({...context,players:assigned})),['b','c','vip']);
 for(const day of [5,6])assert.equal(awardSuggestion(assigned.filter(x=>x.key!=='plus'),day).player.key,'a');
 assert.deepEqual(assigned.map(({leadershipRotation,...p})=>p),original);
 assert.deepEqual(keys(leadershipRoster(original).filter(p=>p.leadershipRotation)),['vip','plus']);
 const data={settingsRevision:6,canConfigure:true,cooldownDays:14,leadershipOverrides:{},defaultVipPlayerKey:'vip'};
 const saved=await saveTrainSetting(async request=>{
  assert.deepEqual(request,{action:'train-save',settings:{revision:6,cooldownDays:14,leadershipOverrides:overrides}});
  return {settingsRevision:7,cooldownDays:14,leadershipOverrides:overrides};
 },data,'leadershipOverrides',overrides);
 assert.deepEqual(saved.leadershipOverrides,overrides);
 await assert.rejects(saveTrainSetting(async()=>({settingsRevision:7,cooldownDays:14}),data,'leadershipOverrides',overrides),/Reload/);
 const rows=normalizeTrainRows([{day:5,slot:1,award:'R4 Rotation',reason:'R4 conductor rotation.'},{day:6,slot:1,reason:'Individual recognition'}]);
 assert.equal(rows[10].award,'Leadership Rotation');assert.equal(rows[10].reason,'Leadership Rotation');assert.equal(rows[12].reason,'Individual recognition');
});

test('pre-waiver scores stay intact but cannot delay a turn, even with stale active flags',()=>{
 const week='2026-12-14',date='2026-12-15',days={[week]:17e6,[date]:19e6};
 const holdOver=[{playerKey:'a',week,date,firstDate:week,firstScore:days[week],score:days[date],active:true}];
 assert.deepEqual(holdOverDates('hold',week,{daily:{vs:{days}}}),[]);
 assert.deepEqual(keys(rotationQueue({...context,holdOver})),['a','b','c']);
 assert.equal(days[week],17e6);
});
const firstDay={firstDate:context.week,firstScore:15_000_001};
test('Hold needs two distinct, eligible days over 15M in the same Monday–Thursday window',()=>{
 const days={'2026-12-24':19e6,'2026-12-28':15_000_001,'2026-12-29':15e6,'2027-01-01':19e6};
 const player={daily:{vs:{days}}};
 const flags=(mode='hold',today)=>holdOverDates(mode,context.week,player,today);
 assert.deepEqual(flags(),[]);
 days['2026-12-31']=16e6;
 assert.deepEqual(flags('hold','2026-12-30'),[]);
 assert.deepEqual(flags(),[context.week,'2026-12-31']);
 assert.deepEqual(flags('win'),[]);
 player.scoreService=[{start:'2026-12-29'}];
 assert.deepEqual(flags(),[]);
 player.scoreService=[];
 days['2026-12-28']=15000000;
 assert.deepEqual(flags(),[]);
 const stale={playerKey:'a',week:context.week,date:context.week,score:18e6};
 for(const one of [stale,{...stale,...firstDay},{...stale,...firstDay,date:'2027-01-01'}])
  assert.deepEqual(keys(rotationQueue({...context,holdOver:[one]})),['a','b','c']);
});
test('day protection can reverse a penalty or leave two other eligible days, without editing scores',()=>{
 const week='2026-12-21',days={[week]:16e6,'2026-12-22':17e6,'2026-12-23':19e6,'2026-12-25':18e6};
 const player={daily:{vs:{days}}};
 const saved=new Map([[week,{protected:true}]]);
 const flags=()=>holdOverDates('hold',week,player,undefined,saved);
 assert.deepEqual(flags(),['2026-12-22','2026-12-23']);
 saved.set('2026-12-22',{protected:true});
 assert.deepEqual(flags(),[]);
 saved.set(week,{protected:false});
 assert.deepEqual(flags(),[week,'2026-12-23']);
 assert.equal(days[week],16e6);
});

test('OVER forfeits one turn across weeks and cannot double-charge for another day',()=>{
 const breach={...firstDay,playerKey:'a',week:context.week,date:'2026-12-29',score:15_000_001};
 const holdOver=[breach,{...breach,date:'2026-12-31'},{...breach,playerKey:'vip'}];
 const ctx={...context,holdOver};
 assert.deepEqual(keys(rotationQueue({...ctx,asOf:'2026-12-27'})),['a','b','c']);
 assert.deepEqual(keys(rotationQueue(ctx)),['b','c','a']);
 const rides=[{date:'2026-12-29',slot:2,status:'completed',playerKey:'b'}];
 assert.deepEqual(keys(rotationQueue({...ctx,history:rides,week:'2027-01-04'})),['c','a','b']);
 const filled=fillRotation(normalizeTrainRows([]),ctx);
 assert.deepEqual(filled.filter(r=>r.slot===2).slice(1,4).map(r=>r.playerKey),['b','c','a']);
 assert.equal(rotationQueue({...ctx,rows:filled}).some(p=>p.holdOver),false);
 assert.equal(players[0].holdOver,undefined);
});
test('existing bookings stay intact and warn only for upcoming premature regular turns',()=>{
 const ctx={...context,today:'2026-12-29',holdOver:[{...firstDay,playerKey:'a',week:context.week,date:'2026-12-29',score:16e6}]};
 const rows=normalizeTrainRows([{day:1,slot:2,playerKey:'a'}]);
 const row=rows[3];
 assert.equal(rotationWarning(row,{...ctx,rows}).date,'2026-12-29');
 for(const change of [{day:0},{slot:1},{status:'completed'},{trainType:'purchased'},{playerKey:'c'}])
  assert.equal(rotationWarning({...row,...change},ctx),undefined);
 assert.equal(rotationWarning(row,{...ctx,today:'2026-12-30'}),undefined);
 assert.equal(fillRotation(rows,ctx)[3].playerKey,'a');
 assert.deepEqual(keys(rotationQueue({...ctx,rows})),['b','c','a']);
 assert.equal(rotationWarning(row,context),undefined);
});
test('a published regular turn is protected before or after OVER, then the next rotation is lost',()=>{
 for(const day of ['2026-12-29','2026-12-31']){
  const holdOver=[{playerKey:'a',...firstDay,week:context.week,date:day,score:16e6}];
  const booked={slot:2,playerKey:'a',date:'2026-12-29',day:1,status:'scheduled'};
  const history=[booked],ctx={...context,holdOver,history};
  const rows=normalizeTrainRows([booked]);
  assert.equal(rotationWarning(booked,{...ctx,rows}).protected,true);
  assert.equal(fillRotation(rows,ctx)[3].playerKey,'a');
  assert.deepEqual(keys(rotationQueue({...ctx,rows})),['b','c','a']);
  assert.equal(rotationQueue(ctx)[2].pendingSkips,1);
  history.push({...booked,date:'2027-01-05',playerKey:'b'}, {...booked,date:'2027-01-06',playerKey:'c'});
  assert.deepEqual(keys(rotationQueue(ctx)),['b','c','a']);
  assert.equal(rotationQueue(ctx)[2].pendingSkips,0);
  const next=fillRotation(normalizeTrainRows([]),{...ctx,week:'2027-01-11'});
  assert.deepEqual(next.filter(r=>r.slot===2).slice(1,4).map(r=>r.playerKey),['b','c','a']);
  assert.deepEqual(keys(rotationQueue({...ctx,holdOver:[]})),['a','b','c']);
 }
});
test('VIP, Golden Hammer, excused turns and Awards do not defer an OVER penalty',()=>{
 const holdOver=[{...firstDay,playerKey:'a',week:context.week,date:'2026-12-29',score:16e6}];
 const history=[{date:context.week,slot:2},{date:'2026-12-29',slot:1},{date:'2026-12-30',slot:2,status:'excused'},
  {date:'2026-12-31',slot:2,playerKey:'c',vipPlayerKey:'a'}].map(r=>({playerKey:'a',status:'scheduled',...r}));
 const q=rotationQueue({...context,holdOver,history});
 assert.deepEqual(keys(q),['b','a','c']);
 assert.equal(q[1].pendingSkips,0);
});

test('a gifted rotation keeps the owner’s existing Hold warning and leaves the recipient’s queue position alone',()=>{
 const week='2026-12-21',date='2026-12-25';
 const row={day:4,slot:2,status:'scheduled',playerKey:'a',giftPlayerKey:'b',date,week};
 const holdOver=[{playerKey:'a',score:16000000,mode:'hold',firstDate:week,firstScore:15000001,date:'2026-12-23',week}];
 const given={...context,week,today:'2026-12-23',asOf:'2026-12-27',history:[row],holdOver};
 const warning=rotationWarning(row,given);
 assert.equal(warning.playerKey,'a');assert.equal(warning.protected,true);
 const ordinary={...given,history:[{...row,giftPlayerKey:undefined}]};
 assert.deepEqual(rotationQueue(given),rotationQueue(ordinary));
});

test('a Hold overage waits for the full eligible rotation across weeks and month end',()=>{
 const members=Array.from({length:15},(_,i)=>({key:String(i),rank:'R3',name:'Member '+i}));
 const {week}=context,over={...firstDay,week,date:'2026-12-29',playerKey:'0',score:15_000_001};
 const history=[],order=keys(members);
 const ctx={week,players:[...members,players[3]],order:[...order,'vip'],history,holdOver:[over,{...over,date:'2026-12-30'}]};
 for(const nextWeek of [week,'2027-01-04','2027-01-11']){
  const regular=fillRotation(normalizeTrainRows([]),{...ctx,week:nextWeek}).filter(r=>r.slot===2&&r.day!==0);
  for(const row of regular)history.push({...row,week:nextWeek,date:new Date(Date.parse(nextWeek)+86400000*row.day).toISOString().slice(0,10)});
 }
 assert.deepEqual(history.slice(0,15).map(r=>r.playerKey),[...order.slice(1),'0']);
 assert.equal(history[14].date,'2027-01-14');
});

test('Conserve uses both applicable caps and protection before changing rotation',()=>{
 const week='2026-12-21',date='2026-12-23',days={[week]:30e6+1,[date]:31e6,'2026-12-26':55e6};
 const profile={daily:{vs:{days}}};
 assert.deepEqual(holdOverDates('conserve',week,profile),[week,date]);
 assert.deepEqual(holdOverDates('win',week,profile),[]);
 assert.deepEqual(holdOverDates('conserve',week,profile,date,new Map([[date,{protected:true}]])),[]);
 const event={playerKey:'a',week,mode:'conserve',firstDate:week,date,firstScore:days[week],score:days[date]};
 const order=patch=>keys(rotationQueue({...context,holdOver:[{...event,...patch}]}));
 assert.deepEqual(order({}),['b','c','a']);
 assert.deepEqual(order({firstScore:30e6}),['a','b','c']);
 assert.deepEqual(order({mode:'win'}),['a','b','c']);
 assert.deepEqual(order({max:31e6}),['a','b','c']);
});
