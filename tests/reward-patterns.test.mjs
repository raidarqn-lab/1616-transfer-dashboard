import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {claimOrder} from '../reward-claims.mjs';
import {defaults,indexPatterns,loadPatterns,assessPatterns,filterPatterns,peers,streakHistory} from '../reward-patterns.mjs';
import {patternSelection} from '../reward-export.mjs';
import {rewardWorkbook} from '../reward-export-sheet.mjs';
import {createTranslator,HUB_LANGUAGES} from '../hub-i18n-core.mjs';

const owner={uid:'1',name:'Host'},a={uid:'00001234567890123456',name:'=Example()'},b={uid:'3',name:'Pine'};
const gift=(i,claims=[owner,a,b])=>({category:'gift',label:'Lucky Gift',observed:200000-i,ref:'private-'+i,
 sender:owner.name,senderUid:owner.uid,claims});
const page=lists=>({lists,roster:[],profiles:{}});
const sample=Array.from({length:50},(_,i)=>gift(i,i<26?[owner,a,b]:[owner,b,a]));
const make=lists=>indexPatterns(new Map([['gift',page(lists)]]),claimOrder);
const byId=(rows,id=a.uid)=>rows.find(row=>row.uid===id);

test('one UID per category, stable denominator, own sends still count and identical names stay separate',()=>{
 const roster=[{uid:a.uid,name:'Pine',key:'private-profile'}];
 const model=indexPatterns(new Map([
  ['gift',{...page([...sample,sample[0],{...gift(99),day:'2026-01-01'}]),roster}],
  ['dig',page([{category:'dig',ref:'pending',claims:[],remaining:2}])],
  ['party',page([{...gift(1),category:'party'}])]
 ]),claimOrder);
 assert.deepEqual([model.records,model.claims,model.people.size,model.groups.get('dig').records],[51,153,3,0]);
 const rows=assessPatterns(model,{place:2}),row=byId(rows);
 assert.deepEqual([row.total,row.group.records,row.known,row.hits,row.rate,row.frequency],[50,50,50,26,1,.52]);
 assert.equal(row.group.senderFirst,50);
 assert.deepEqual(row.rank,{hits:null,known:0});
 assert.equal(row.senders,1);
 assert.equal(byId(rows,owner.uid).known,0);
 assert.equal(byId(rows,owner.uid).total,50);
 assert.equal(byId(rows,b.uid).hits,24);
 assert.deepEqual(row.reasons,['High participation','Repeated position','Position streak']);
 assert.deepEqual(filterPatterns(rows,{term:'example',category:'gift',scope:'multiple'}),[row]);
 assert.equal(filterPatterns(rows,{term:'PINE',scope:'member'}).length,2);
 assert.equal(filterPatterns(rows,{term:'pine',category:'party',scope:'review'}).length,0);
 assert.equal(filterPatterns(rows,{term:a.uid,scope:'Repeated position'}).length,1);
 assert.equal(byId(assessPatterns(model,{excludeSelf:false}),owner.uid).hits,50);
 assert.equal(peers(rows,row,10).median,.48);
 assert.equal(peers(rows,row,51),null);
 assert.equal(byId(assessPatterns(model,{minimum:51})).reasons.length,0);
});

test('untied ranks, missing times, ambiguous observations and missed lists break timed streaks',()=>{
 const lists=Array.from({length:15},(_,i)=>({...gift(i),category:'fireworks',
  claims:[{...a,time:20},{...b,time:i===2?20:10}]}));
 delete lists[5].claims[0].time;
 lists[8].claims.shift();
 lists[11].observed=lists[12].observed;
 const model=indexPatterns(new Map([['fireworks',page(lists)]]),claimOrder);
 const timed=byId(assessPatterns(model));
 assert.deepEqual([timed.source,timed.place,timed.known,timed.total,timed.hits,timed.longest],['rank',2,12,14,12,2]);
 assert.deepEqual(timed.position,{hits:0,known:14});
 assert.equal(streakHistory(timed).length,2);
 const listed=byId(assessPatterns(model,{source:'position'}));
 assert.deepEqual([listed.place,listed.known,listed.longest],[1,14,8]);
 assert.equal(byId(assessPatterns(make(sample),{source:'rank'})).frequency,null);
 assert.equal(byId(assessPatterns(make([{...gift(1),fragments:true}]))).known,0);
});

test('automatic streak can be at another position, explicit #2 narrows both and sharers are excluded',()=>{
 const lists=[2,3,2,3,2,3,2,2,3,3,3,3,2,2,2].map((p,i)=>gift(i,p===2?[owner,a,b]:[owner,b,a]));
 const model=make(lists),row=byId(assessPatterns(model));
 assert.deepEqual([row.place,row.hits,row.streakPlace,row.longest],[2,8,3,4]);
 assert.deepEqual(streakHistory(row).map(h=>h.index),[8,9,10,11]);
 assert.equal(byId(assessPatterns(model,{place:2})).longest,3);
 const dig={...gift(1),category:'dig',sharedByUid:a.uid};
 const shared=byId(assessPatterns(indexPatterns(new Map([['dig',page([dig])]]),claimOrder)));
 assert.deepEqual([shared.excluded,shared.known,shared.total],[1,0,1]);
});

test('all categories use the same rolling interval and a denied or stale page never yields partial results',async()=>{
 const types={gift:'Lucky Gifts',dig:'Dig Rewards'};
 const opts={types,days:1,now:200000,current:()=>true};
 const call=async({category,before})=>({category,allowed:true,roster:[],more:!before,
  lists:(before?[gift(86400),gift(86401)]:[gift(0),gift(86400)]).map(l=>({...l,category}))});
 const {pages}=await loadPatterns({...opts,call});
 assert.deepEqual([...pages.values()].map(p=>p.lists.length),[2,2]);
 assert.deepEqual(await loadPatterns({...opts,call:q=>q.category==='dig'?{allowed:false}:call(q)}),{denied:true});
 let active=true;
 assert.equal(await loadPatterns({...opts,current:()=>active,call:q=>{active=false;return call(q);}}),undefined);
 await assert.rejects(loadPatterns({...opts,call:()=>({allowed:true,category:'party',lists:[],roster:[]})}));
});

test('pattern workbook exports visible results, literal IDs, numeric rates and selected history in each language',async()=>{
 const ExcelJS=createRequire(import.meta.url)('../vendor/exceljs/exceljs-4.4.0.min.js');
 const rows=assessPatterns(make(sample)),selected=byId(rows);
 const data={days:1,rows:[selected],selected,opts:defaults,benchmarks:[peers(rows,selected,10)]};
 for(const language of Object.keys(HUB_LANGUAGES)){
  const dict=language==='en'?{}:JSON.parse(readFileSync(new URL('../locales/hub/'+language+'.json',import.meta.url)));
  const spec=patternSelection(data,{language,t:createTranslator(dict,{language})});
  if(language!=='en')for(const key of Object.keys(spec.labels))assert.ok(dict[key],language+' '+key);
  assert.doesNotMatch(JSON.stringify(spec),/private-|Pine/);
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(await rewardWorkbook(ExcelJS,spec));
  const [report,history]=book.worksheets;
  assert.equal(report.views[0].rightToLeft,language==='ar');
  assert.equal(report.rowCount,6);
  assert.equal(history.rowCount,55);
  assert.equal(report.getCell('A6').value,a.name);
  assert.equal(report.getCell('B6').value,a.uid);
  assert.equal(report.getCell('K6').value,.52);
  assert.equal(report.getCell('K6').numFmt,'0.0%');
  assert.equal(report.getCell('L6').value,.48);
 }
});
