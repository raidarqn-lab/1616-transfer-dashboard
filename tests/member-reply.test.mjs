import test from 'node:test';
import assert from 'node:assert/strict';
import {newBattle} from '../battle-core.mjs';
import {PASSPORT_LANGUAGES} from '../passport-edit-core.mjs';
import {stormCases,trainCases,composeReply,defaultReplyIndex} from '../member-reply-core.mjs';
import {replyCopy} from '../member-reply-copy.mjs';
const today='2026-12-17';
function fixtures(){
 const events={},profile={uid:'7',events:[]};
 const add=(date,mode='canyon',miss=true)=>{
  const id='event'+profile.events.length;
  const e=newBattle(id,mode,date,{A:'12:00',B:'20:00'});
  events[id]=e;e.status=miss?'done':'locked';e.registrations['7']=null;
  const row={id,mode,date,status:e.status};
  if(miss){
   e.teams.A.sub.push('7');e.noShows.push('7');
   e.absences['7']={kind:'noShow',note:'private'};
   Object.assign(row,{team:'A',lane:'sub',presence:'noShow'});
  }
  profile.events.push(row);return {e,row};
 };
 add(today,'canyon',false);
 const draft={players:{7:{}},events,settings:{fairness:{banScope:1}}};
 return {add,profile,draft,read:()=>stormCases('canyon',profile,draft,today)};
}
test('only linked, confirmed, same-mode no-shows count. Registration and assignment are distinct.',()=>{
 const {add,read}=fixtures();
 add('2026-12-10');add('2026-12-11','desert');add('2026-10-01');
 add('2026-11-05').e.excluded=true;
 add('2026-09-24').row.conflict=true;
 add('2026-09-17').e.attended.push('7');
 add('2026-09-10').row.score=250;
 add('2026-09-03').row.presence='withdrew';
 add('2026-08-27').row.status='planning';
 add('2026-08-13');add('2026-08-13');
 add('2026-08-06').e.absences['7'].kind='withdrew';
 const {cases,missed}=read();
 assert.equal(missed.length,2);
 assert.deepEqual(cases.map(c=>c.reason),['selection','absence','record']);
 const {text}=composeReply(cases[1],'en','Mira');
 assert.match(text,/2026-12-10 · Signed up for A\/B · A sub/);
 assert.match(text,/14 days/);assert.doesNotMatch(text,/private|2026-12-11/);
 assert.match(text,/lang=en#rules-pvp-6$/);
});
test('expired suspensions, missing history, planning, seats and configurable event windows',()=>{
 const {profile,draft,add,read}=fixtures();
 add('2026-12-03');
 assert.equal(read().cases[1].reason,'space');
 assert.doesNotMatch(composeReply(read().cases[1],'en','Kai').text,/no-show/i);
 draft.settings.fairness={banUnit:1,banEvents:1,banScope:1};
 add('2026-12-04','desert');
 assert.match(composeReply(read().cases[1],'en','Kai').text,/1 event\./);
 draft.settings.fairness.banScope=0;
 assert.equal(read().cases[1].reason,'space');
 draft.events.event0.status=profile.events[0].status='planning';
 assert.deepEqual(read().cases.map(c=>c.reason),['selection','record']);
 draft.events.event0.teams.B.start.push('7');
 assert.deepEqual(read().cases.map(c=>c.reason),['selection','record']);
 profile.uid=null;assert.equal(read().unlinked,true);assert.equal(read().cases.length,1);
});
test('only the conductor has a no-show, using the actual departure day. Reversed and spent Holds stay out.',()=>{
 const data={trainToday:'2026-12-24',history:[],players:[{key:'p'}],holdOver:[]};
 const hold={week:'2026-12-21',firstDate:'2026-12-21',date:'2026-12-22',firstScore:16000000,score:16000000,playerKey:'p'};
 data.holdOver.push(hold);
 const row={playerKey:'p',status:'no-show',date:'2026-12-15',week:'2026-12-14',departureIndex:5};
 const history=[row,{...row,giftPlayerKey:'other'},{...row,status:'excused'},{...row,status:'scheduled'}];
 const {cases,missed}=trainCases('trains','p',data,history);
 assert.deepEqual(missed,[{date:'2026-12-16'}]);assert.deepEqual(cases.map(c=>c.reason),['rotation','hold','trainMiss','limit','awards']);
 assert.doesNotMatch(composeReply(cases[1],'en','A').text,/2026-12-21|16,000,000/);
 hold.active=false;
 assert.deepEqual(trainCases('vs','p',data).cases.map(c=>c.reason),['awards','limit']);
 hold.active=true;data.history.push({playerKey:'p',date:'2026-12-23',slot:2,status:'completed'});
 data.trainToday='2026-12-30';data.history.push({playerKey:'p',date:'2026-12-29',slot:2,status:'completed'});
 assert.deepEqual(trainCases('vs','p',data).cases.map(c=>c.reason),['awards','limit']);
});
test('every Passport language includes a complete short rule, legible evidence and a direct localized link',()=>{
 assert.deepEqual(Object.keys(replyCopy).sort(),Object.keys(PASSPORT_LANGUAGES).sort());
 const missed=Array.from({length:200},()=>({date:'2026-12-10',signup:'A/B',team:'B',lane:'sub'}));
 for(const lang of Object.keys(replyCopy)){
  for(const [topic,reason] of [['canyon','selection'],['desert','absence'],['canyon','record'],['desert','space'],['trains','rotation'],['trains','trainMiss'],['vs','hold'],['vs','awards']]){
   const {text,link}=composeReply({topic,reason,count:14,target:{date:today,signup:'A/B'},
    missed:['absence','record','trainMiss'].includes(reason)?missed:[]},lang,'🌟'.repeat(20));
   assert.ok(text.length<500,lang);assert.ok(text.endsWith(link));assert.doesNotMatch(text,/undefined|\{period\}|\{name\}/);
   assert.equal(new URL(link).searchParams.get('lang'),lang);
   if(reason==='absence'){assert.match(text,/200/);assert.match(text,/2026-12-10/);assert.match(text,/#rules-pvp-6$/);}
  }
 }
});
test('both attendance replies give the notice deadline and keep no-shows distinct from attendance',()=>{
 const {add,read}=fixtures();
 add('2026-12-10');
 for(const item of read().cases.filter(c=>['record','absence'].includes(c.reason))){
  const {text}=composeReply(item,'en','Mira');
  assert.match(text,/let us know before we confirm the lineup/i);
  assert.doesNotMatch(text,/counts as played/i);
 }
});
test('VS and Trains give the same current rule without publishing private daily scores',()=>{
 const hold={week:'2026-12-21',firstDate:'2026-12-21',date:'2026-12-23',firstScore:16000000,score:17000000,playerKey:'p'};
 const data={trainToday:'2026-12-24',history:[],players:[{key:'p'}],holdOver:[hold]};
 for(const topic of ['trains','vs']){
  for(const lang of Object.keys(replyCopy)){
   const {cases}=trainCases(topic,'p',data);
   for(const item of cases.filter(c=>['hold','rotation','limit'].includes(c.reason))){
    const {text}=composeReply(item,lang,'🌟'.repeat(20));
    assert.ok(text.length<500,lang);
    assert.ok(text.includes(replyCopy[lang].limit));
    assert.ok(text.endsWith('#rules-train-5'));
    assert.ok(!text.includes(hold.firstDate)&&!text.includes(hold.date));
    assert.equal(composeReply(item,lang,'Mira').letterRecord,undefined);
   }
  }
  const text=composeReply(trainCases(topic,'p',data).cases.find(c=>c.reason==='hold'),'en','Mira').text;
  for(const detail of ['VS day outside the limits','week below the donation minimum','back of the queue','all Awards Trains','two weeks from the following Monday'])assert.ok(text.includes(detail),detail);
  assert.doesNotMatch(text,/16,000,000|17,000,000/);
  for(const patch of [{firstScore:15000000},{date:hold.firstDate},{active:false},{playerKey:'different'}]){
   const {cases}=trainCases(topic,'p',{...data,holdOver:[{...hold,...patch}]});
   assert.ok(!cases.some(c=>c.reason==='hold'));
   assert.ok(cases.some(c=>c.reason==='limit'));
  }
 }
});
test('a booking later this week protects that train and defers the Hold penalty to the next regular turn',()=>{
 const hold={week:'2026-12-21',firstDate:'2026-12-21',date:'2026-12-23',firstScore:16000000,score:17000000,playerKey:'p',booked:'2026-12-26'};
 const data={trainToday:'2026-12-24',history:[{playerKey:'p',date:hold.booked,slot:2,status:'scheduled'}],players:[{key:'p'}],holdOver:[hold]};
 assert.ok(trainCases('trains','p',data).cases.some(c=>c.reason==='hold'));
 hold.active=false;
 assert.ok(!trainCases('trains','p',data).cases.some(c=>c.reason==='hold'));
});
test('default reply uses the open lineup and confirmed attendance, never guesses why a seat was empty',()=>{
 const {add,read}=fixtures();
 const choose=(date=today,id)=>{const {cases}=read();return cases[defaultReplyIndex(cases,date,id)];};
 assert.equal(choose().reason,'selection');
 add('2026-11-05');
 assert.equal(choose().reason,'record');
 add('2026-12-10');
 const played=add('2026-11-12');
 played.row.presence='attended';played.e.noShows=[];played.e.attended=['7'];played.e.absences={};
 add('2026-12-11','desert');
 add('2026-11-19').row.conflict=true;
 const next=add('2026-12-22','canyon',false);
 const item=choose();
 assert.equal(item.reason,'absence');
 assert.equal(item.target.date,today);
 assert.deepEqual(item.attendance,{played:1,total:3,rate:33});
 assert.equal(choose(today,next.e.id).target.date,'2026-12-22');
 assert.equal(choose(today,'different').reason,'record');
 assert.equal(choose('2026-12-30').reason,'record');
 const {text,letterRecord}=composeReply(item,'en','Mira');
 for(const record of [text,letterRecord]){
  assert.match(record,/Attendance · 1\/3 \(33%\)/);
  assert.match(record,/Recorded no-shows · 2/);
  assert.match(record,/2026-12-10 · Signed up for A\/B · A sub/);
  assert.match(record,/2026-11-05/);
  assert.doesNotMatch(record,/2026-12-11|2026-11-19|private/);
 }
});
test('all languages retain a dated absence and role under 500 characters and three detailed rows in the letter',()=>{
 const {add,read}=fixtures();
 for(const date of ['2026-12-10','2026-11-12','2026-11-05','2026-10-01'])add(date);
 const {cases}=read();
 for(const lang of Object.keys(PASSPORT_LANGUAGES)){
  const reply=composeReply(cases[defaultReplyIndex(cases,today)],lang,'🌟'.repeat(20));
  assert.ok(reply.text.length<500,lang);
  assert.match(reply.text,/2026-12-10/);
  assert.ok(reply.text.includes(replyCopy[lang].sub));
  assert.ok(reply.text.includes('0/4 (0%)'));
  assert.doesNotMatch(reply.text,/\{date\}/);
  for(const date of ['2026-12-10','2026-11-12','2026-11-05'])assert.ok(reply.letterRecord.includes(date));
 }
});
test('trained Hold decision takes priority over a missed train, and a missed turn over general policy',()=>{
 const cases=[{reason:'rotation'},{reason:'trainMiss'}];
 assert.equal(defaultReplyIndex(cases,today),1);
 cases.push({reason:'hold'});assert.equal(defaultReplyIndex(cases,today),2);
});

test('member replies distinguish both capped strategies and six-day eligibility',()=>{
 for(const [lang,copy] of Object.entries(replyCopy)){
  const caps=/^(ko|zh-)/.test(lang)?['1,500','3,000']:['15','30'];
  for(const cap of caps)assert.ok(copy.awards.includes(cap),lang+' awards '+cap);
  assert.ok(copy.limit.includes('VS'));
 }
 assert.match(replyCopy.en.awards,/all six daily limits.*Save .*Win \(conserve\).*last recorded Save Week/);
 const history={pl:'ostatniego zarejestrowanego tygodnia oszczędzania',en:'last recorded Save Week',es:'última semana de ahorro registrada',fr:'dernière semaine d’économies enregistrée',pt:'última semana de economia registrada',de:'letzten erfassten Sparwoche',id:'Pekan Hemat terakhir yang tercatat',vi:'tuần tiết kiệm gần nhất có ghi nhận',ko:'최근 기록된 절약 주간',ar:'آخر أسبوع ادخار مسجل','zh-CN':'最近一次有记录的储备周','zh-TW':'最近一次有記錄的儲備週'};
 for(const [lang,copy] of Object.entries(replyCopy))assert.ok(copy.awards.includes(history[lang]),lang);
 assert.match(replyCopy.en.awards,/Win \(push\) rewards the highest eligible total/);
});
