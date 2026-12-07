import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTrainMessage} from '../train-messages.mjs';

const players = [{key:'a',name:'Current Name'},{key:'b',name:'Backup Player'}];
const row = {day:0,playerKey:'a',name:'Old Name',backupKey:'b',award:'VS Performance',reason:'Excellent teamwork.',status:'no-show',privateNote:'Leadership only'};
test('weekly messages cover all seven days across a year boundary without mutating assignments',()=>{
  const rows=[{...row,day:6},row];const before=structuredClone(rows);
  const result=buildTrainMessage({week:'2026-12-28',rows,players});
  assert.match(result,/2026-12-28 – 2027-01-03/);
  assert.match(result,/Sunday · 2027-01-03/);
  assert.equal((result.match(/Conductor:/g)||[]).length,14);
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
  assert.match(buildTrainMessage({...args,kind:'daily'}),/Conductor: To be announced/);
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
  assert.match(result,/Conductor: Old Name/);
  assert.doesNotMatch(result,/Backup:/);
});

test('all message types omit historical backup assignments',()=>{
  for(const kind of ['weekly','daily','conductor']){
    const result=buildTrainMessage({week:'2026-12-07',rows:[row],players,kind});
    assert.doesNotMatch(result,/Backup:|Backup Player/);
  }
});
