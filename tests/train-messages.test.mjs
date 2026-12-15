import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTrainMessage} from '../train-messages.mjs';

const players = [{key:'a',name:'Current Name'},{key:'b',name:'Backup Player'}];
const row = {day:0,playerKey:'a',name:'Old Name',backupKey:'b',award:'VS Performance',reason:'Excellent teamwork.',status:'no-show',privateNote:'Leadership only'};
test('weekly messages use only day headings and two compact train lines without mutating assignments',()=>{
  const rows=[{...row,day:6},row];const before=structuredClone(rows);
  const result=buildTrainMessage({week:'2026-12-28',rows,players});
  const [times,...entries]=result.split('\n\n');assert.match(times,/Awards 00:00 .*Rotation 06:00/);assert.equal(entries.length,7);
  assert.equal(entries[0],'Monday\nAlliance Awards Train - Current Name (Excellent teamwork.)\nAlliance Rotation Train - To be announced (Golden Hammer Award)');
  assert.equal(entries[6],'Sunday\nAlliance Awards Train - Current Name (Excellent teamwork.)\nAlliance Rotation Train - To be announced');
  assert.equal(result.split('\n').filter(Boolean).length,22);
  assert.doesNotMatch(result,/VIP:|Award:|Reason:|Conductor:|Purchased|NvSP train schedule|2026-/);
  assert.deepEqual(rows,before);
});
test('member messages use current roster names and exclude private attendance information',()=>{
  const result=buildTrainMessage({week:'2026-12-07',rows:[row],players,kind:'daily',day:0});
  assert.match(result,/Current Name/);assert.doesNotMatch(result,/Backup Player|Backup:/);
  assert.doesNotMatch(result,/Old Name|no-show|Leadership only/);
  assert.doesNotMatch(result,/Departure:/);
});
test('unassigned days are announced honestly and do not generate a personal reminder',()=>{
  const args={week:'2026-12-07',rows:[],players,day:4};
  assert.match(buildTrainMessage({...args,kind:'daily'}),/Alliance Awards Train - To be announced/);
  assert.equal(buildTrainMessage({...args,kind:'conductor'}),'');
});
test('conductor reminders include only the explicitly supplied departure details',()=>{
  const result=buildTrainMessage({week:'2026-12-07',rows:[row],players,kind:'conductor',departure:'  18:00 server time  '});
  assert.match(result,/Hi Current Name/);
  assert.match(result,/Departure: 18:00 server time/);
  assert.match(result,/Please confirm you can run the train/);
});
test('removed members retain saved conductor names without exposing historical backups',()=>{
  const result=buildTrainMessage({week:'2026-12-07',rows:[row],players:[],kind:'daily'});
  assert.match(result,/Alliance Awards Train - Old Name/);
  assert.doesNotMatch(result,/Backup:/);
});

test('all message types omit historical backup assignments',()=>{
  for(const kind of ['weekly','daily','conductor']){
    const result=buildTrainMessage({week:'2026-12-07',rows:[row],players,kind});
    assert.doesNotMatch(result,/Backup:|Backup Player/);
  }
});

test('compact messages keep Awards reasons inline, omit rotation reasons, and use the award when no reason is saved',()=>{
 const rows=[{...row,reason:'  Teamwork\n and support  '},{day:0,slot:2,playerKey:'b',reason:'Long rotation explanation',vipName:'VIP name'}];
 const message=buildTrainMessage({week:'2026-12-07',rows,players,kind:'daily'});
 assert.equal(message,'Server time · Awards 00:00 (reset) · Rotation 06:00\n\nMonday\nAlliance Awards Train - Current Name (Teamwork and support)\nAlliance Rotation Train - Backup Player (Golden Hammer Award)');
 const fallback=buildTrainMessage({week:'2026-12-07',rows:[{...row,reason:''}],players,kind:'daily'});
 assert.match(fallback,/Current Name \(VS Performance\)/);
});

test('conductor reminders use the assigned slot in server time',()=>{
 const args={week:'2026-12-07',rows:[row,{...row,slot:2,playerKey:'b'}],players,kind:'conductor'};
 assert.match(buildTrainMessage(args),/00:00 server time .reset/);
 assert.match(buildTrainMessage({...args,slot:2}),/06:00 server time/);
});

test('gift changes messages and poster conductor without transferring the award',async()=>{
 const {giftCandidates,setGift,conductorKey}=await import('../train-gifts.mjs');
 const {buildTrainPromo}=await import('../train-promo-export.mjs');
 const players=[{key:'a',name:'Sage'},{key:'b',name:'Willow'},{key:'c',name:'Sky'},{key:'d',name:'Oak',rank:'R4'}];
 const row={playerKey:'a',day:0,slot:2,vipPlayerKey:'c',reason:'Chosen'};
 assert.deepEqual(giftCandidates(row,players).map(p=>p.key),['b']);
 setGift(row,players[1]);
 assert.equal(row.playerKey,'a');assert.equal(conductorKey(row),'b');
 const week='2026-12-14',rows=[row];
 assert.match(buildTrainMessage({week,rows,players,kind:'conductor',day:0,slot:2}),/^Hi Willow[\s\S]*Gift from Sage[\s\S]*VIP: Sky/);
 assert.match(buildTrainMessage({week,rows,players}),/Willow \(Gift from Sage\)/);
 assert.equal(buildTrainPromo({week,players,published:{rows}}).days[0].rotation,'Willow');
 setGift(row,null);assert.equal(conductorKey(row),'a');assert.equal(row.vipPlayerKey,'c');
});
