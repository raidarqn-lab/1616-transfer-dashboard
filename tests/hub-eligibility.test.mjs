import test from 'node:test';
import assert from 'node:assert/strict';
import {validList,penaltyReason} from '../hub-eligibility.mjs';
import {preparePenaltyTab} from '../player-penalties.mjs';
import {trainRestrictions,selectRestrictions} from '../train-bans.mjs';
import {overviewReader} from '../hub-overview-data.mjs';
import {eligibilityLabels} from '../locales/hub/eligibility.mjs';
import {HUB_LANGUAGES} from '../hub-i18n-core.mjs';
const id='ffff0000-0000-ffff-cccc-000000000000';
const example={id,playerKey:'one',version:1,category:'awards',reason:'performance',reviewStatus:'pending'};
test('profile rejects mixed identities, denied reads and malformed versions. Queue requires pending records',()=>{
 const response={allowed:true,entries:[example]};
 assert.ok(validList(response,'one'));assert.ok(validList(response));
 for(const reason of ['vs-over','vs-under','donations-under','performance','repeated-withdrawal']){
  assert.ok(validList({...response,entries:[{...example,automatic:true,reason}]}));assert.notEqual(penaltyReason(reason),'Unavailable');
 }
 for(const patch of [{version:0},{version:'1'},{id:'wrong'},{category:'wrong'},{reason:'wrong'}])
  assert.equal(validList({...response,entries:[{...example,...patch}]}),false);
 assert.equal(validList({...response,entries:[{...example,reviewStatus:'upheld'}]}),false);
 assert.equal(validList(response,'two'),false);
 assert.equal(validList({...response,allowed:false}),false);
});
test('NvSP alliance admins denied AVR can access eligibility when their independent rank check passes',async()=>{
 const calls=[],tab=preparePenaltyTab(async body=>{calls.push(body);return {allowed:body.operation==='eligibility-queue'};},'one',()=>{},true);
 const a={dataset:{key:'penalties'}},b={dataset:{key:'ranking'}};
 tab.gate(a);tab.gate(b);await new Promise(setImmediate);
 assert.equal(a.hidden,false);assert.equal(b.hidden,true);assert.equal(calls.length,2);assert.equal(calls[1].countOnly,true);
});
test('overview fetches summary separately from private messages, rejects out of scope reads and stale replies',async()=>{
 for(const [role,alliance,can,success] of [['r4','NvSP',true,true],['r4','WaE',true,false],['alliance_admin','NvSP',false,true],['alliance_admin','WaE',false,false],['master','NvSP',true,true]]){
  const calls=[];
  const reader=overviewReader({call:async req=>{calls.push(req);return {allowed:true,count:1};},access:{role,alliances:[alliance]},canReview:()=>can});
  if(success){await reader.reviews(true);await reader.reviews();assert.deepEqual(calls.map(c=>c.countOnly),[true,false]);}
  else {await assert.rejects(reader.reviews(true));assert.equal(calls.length,0);}
  reader.close();await assert.rejects(reader.reviews(true));
 }
});
test('scheduler keeps only overlapping award bans and active rotation moves, without daily numbers or duplicated players',()=>{
 const week='2027-01-04',p={key:'one',name:'Nikki'},q={key:'two',name:'Aurora'};
 const incident={date:'2026-12-29',reason:'vs-over',score:12345678};
 const a={playerKey:'one',start:week,end:'2027-01-18',award:'all',reason:'performance',incidents:[incident,incident,{date:'2026-12-31',reason:'donations-under'}]};
 const move={policy:'eligibility',reason:'vs-under',date:'2026-12-31',incidentOn:'2026-12-30'};
 const data={players:[p,q],awardBans:[a,{...a,playerKey:'two',award:'top-vs',start:'2027-01-05'},{...a,playerKey:'unknown'}],rotationPenalties:[move]};
 const rotationQueue=[q,{...p,holdOver:move}];
 const rows=trainRestrictions({data,week,rotationQueue});
 assert.equal(rows.length,2);assert.equal(rows.find(p=>p.key==='two').bans[0].next,true);rows.sort((a,b)=>a.key.localeCompare(b.key));assert.equal(rows[0].name,'Nikki');assert.equal(rows[0].bans[0].through,'2027-01-17');
 assert.equal(rows[0].bans[0].incidents.length,2);assert.equal(rows[0].rotation.position,2);
 assert.equal(rows[0].rotation.incidentOn,'2026-12-30');assert.equal(rows[0].rotation.date,'2026-12-31');
 assert.doesNotMatch(JSON.stringify(rows),/12345678/);
 assert.equal(trainRestrictions({week:'2027-01-11',data}).length,2);
 assert.deepEqual(trainRestrictions({week:'2027-01-18',data,rotationQueue:[p,q]}),[]);
 assert.deepEqual(trainRestrictions({week:'2026-12-21',data,rotationQueue}),[]);
});
test('every Hub language includes translated review and train controls',()=>{
 for(const language of Object.keys(HUB_LANGUAGES)){
  const map=eligibilityLabels(language);
  for(const key of ['Penalty reviews','Train penalties','First eligible date','Check Penalty reviews on Alliance overview. Leadership notes stay private.']){
   assert.ok(map[key],language+' '+key);
   if(language!=='en')assert.notEqual(map[key],key);
  }
  assert.ok(Object.values(map).every(Boolean));
 }
});
test('upcoming ban is visible before Monday and a renewed ban has one accurate return date',()=>{
 const a={playerKey:'p',start:'2027-01-04',end:'2027-01-18',award:'all',incidents:[{date:'2026-12-29',reason:'vs-under'}]};
 const b={...a,start:'2027-01-11',end:'2027-01-25',incidents:[{date:'2027-01-06',reason:'vs-over'}]};
 const data={players:[{key:'p',name:'Sunny'}],awardBans:[a,b]};
 const before=trainRestrictions({data,week:'2026-12-28'});
 assert.equal(before[0].bans[0].next,true);
 const after=trainRestrictions({data,week:'2027-01-04'});
 assert.equal(after[0].bans.length,1);assert.equal(after[0].bans[0].end,'2027-01-25');
 assert.equal(after[0].bans[0].incidents.length,2);
});
test('Awards filters include continuing bans in both weeks and respect Monday-only restrictions',()=>{
 const data={players:[{key:'a',name:'Ｍai'},{key:'b',name:'Bea'}],awardBans:[
 {playerKey:'a',start:'2027-01-04',end:'2027-01-18',award:'all'},
 {playerKey:'b',start:'2027-01-05',end:'2027-01-13',award:'top-vs'}]};
 const rows=trainRestrictions({data,week:'2027-01-04'});
 assert.deepEqual(selectRestrictions(rows,'current').map(r=>r.key),['a']);
 assert.equal(selectRestrictions(rows,'next').length,2);
 assert.equal(selectRestrictions(rows,'next',' mai ')[0].key,'a');
 assert.equal(selectRestrictions(rows,'next','','end')[0].key,'b');
});
test('warnings are separate from suspensions, expire and never expose daily scores',()=>{
 const week='2027-01-04',warning={playerKey:'a',week,end:'2027-02-01',reason:'vs-over',incidents:[{date:week,reason:'vs-over',score:32222222}]};
 const data={players:[{key:'a',name:'Ari'}],trainWarnings:[warning,warning],awardBans:[],rotationPenalties:[]};
 const rows=trainRestrictions({data,week});
 assert.equal(rows[0].warnings.length,1);
 assert.doesNotMatch(JSON.stringify(rows),/32222222/);
 for(const filter of ['rotation','current','next'])assert.deepEqual(selectRestrictions(rows,filter),[]);
 assert.deepEqual(trainRestrictions({data,week:warning.end}),[]);
 assert.ok(validList({allowed:true,entries:[{...example,category:'warning'}]},'one'));
 data.awardBans.push({playerKey:'a',start:'2027-01-11',end:'2027-02-01',award:'all',reviewRequired:true});
 assert.equal(trainRestrictions({data,week})[0].reviewRequired,true);
 for(const language of Object.keys(HUB_LANGUAGES)){
  const map=eligibilityLabels(language);
  for(const key of ['Train warning','Warning expires','Leadership review required','No suspension or queue move for this warning.'])assert.ok(map[key],language+' '+key);
 }
});
