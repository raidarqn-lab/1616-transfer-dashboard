import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {rewardSelection,downloadRewards} from '../reward-export.mjs';
import {rewardWorkbook} from '../reward-export-sheet.mjs';
import {HUB_LANGUAGES,createTranslator} from '../hub-i18n-core.mjs';
const ExcelJS=createRequire(import.meta.url)('../vendor/exceljs/exceljs-4.4.0.min.js');
const selected={category:'gift',sender:'=1+2',senderUid:'00123456789001234567',label:'Lucky Gift',
 ref:'private-ref',key:'private-key',observed:1797702600,claims:[
  {uid:'0000001',name:'金色',diamonds:0,time:1797702500000},
  {uid:'10000000000000001',name:'=TEST()',time:1797702400000},
  {uid:'1888888',name:'Rank',time:1797702400000}
 ]};
const other={...selected,ref:'private-other',claims:[{name:'Rank',uid:'1888888'}]};
const data={selected,category:'gift',lists:[selected,other,selected],
 players:selected.claims.map((r,i)=>({...r,total:i===2?2:1,timed:1,first:0}))};
test('report scope is deduplicated and restricted to one category, preserving ties and unknown times',async()=>{
 const out=rewardSelection(data);
 assert.equal(out.records.length,2);
 assert.deepEqual(out.active.rows.map(r=>[r.rank,r.position,r.tie]),[[1,2,'Tied'],[1,3,'Tied'],[3,1,'']]);
 assert.equal(out.records[1].rows[0].rank,null);
 assert.equal(out.records[1].rows[0].position,1);
 assert.doesNotMatch(JSON.stringify(out),/private-/);
 assert.throws(()=>rewardSelection({...data,category:'party'}));
 assert.throws(()=>rewardSelection({...data,lists:[other]}));
 await assert.rejects(downloadRewards('csv',data));
});
test('workbooks retain literal names, long IDs, game order and chronological order in all Hub languages',async()=>{
 for(const language of Object.keys(HUB_LANGUAGES)){
  const dict=language==='en'?{}:JSON.parse(readFileSync(new URL('../locales/hub/'+language+'.json',import.meta.url)));
  const t=createTranslator(dict,{language});
  const spec=rewardSelection(data,{language,t});
  if(language!=='en')for(const key of Object.keys(spec.labels))assert.ok(dict[key],language+' '+key);
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(await rewardWorkbook(ExcelJS,spec));
  const [active,history,players]=book.worksheets;
  assert.equal(active.name,t('Selected'));
  assert.equal(active.views[0].rightToLeft,language==='ar');
  assert.equal(active.views[0].ySplit,5);
  assert.equal(active.getCell('A6').value,'=TEST()');
  assert.equal(active.getCell('B6').value,'10000000000000001');
  assert.equal(active.getCell('B8').value,'0000001');
  assert.equal(active.getCell('C6').value,1);
  assert.equal(active.getCell('E6').value,2);
  assert.equal(active.getCell('H8').value,0);
  assert.equal(active.getCell('H6').value,null);
  assert.equal(history.getCell('C6').value,selected.senderUid);
  assert.equal(history.rowCount,9);
  assert.equal(players.getCell('C8').value,2);
  book.eachSheet(sheet=>sheet.eachRow(row=>row.eachCell(c=>assert.equal(c.formula,undefined))));
 }
});

test('comparison workbook includes numeric shares, zero counts and the selected history',async()=>{
 const spec=rewardSelection(data);
 spec.labels={...spec.labels,'Fair share':'Fair share','Participation':'Participation','Share of claims':'Share of claims','Longest streak':'Longest streak'};
 spec.comparison={period:'Last 7 days',mode:'Claim order',place:2,records:3,members:2,claims:2,
  rows:[{uid:'00001234',name:'Test',total:2,rate:2/3,share:1,hits:2,known:2,longest:2},
   {uid:'555',name:'=1+2',total:0,rate:0,share:0,hits:null,known:0,longest:null}],
  player:'Test',uid:'00001234',history:[{observed:'2026-12-21',host:'Demo',rank:2,position:1}]};
 const bytes=await rewardWorkbook(ExcelJS,spec);
 const book=new ExcelJS.Workbook();await book.xlsx.load(bytes);
 assert.equal(book.worksheets[0].getCell('D6').value,2/3);
 assert.equal(book.worksheets[0].getCell('E7').value,0);
 assert.equal(book.worksheets[1].getCell('C6').value,2);
});
