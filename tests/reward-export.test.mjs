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
 assert.equal(out.active.rows[0].recorded,2);
 assert.equal(out.active.rows[0].rate,.5);
 assert.equal(out.totals[2].rate,1);
 assert.equal(rewardSelection({...data,recorded:50}).totals[2].rate,2/50);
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
  assert.equal(players.getCell('D8').value,2);
  assert.equal(players.getCell('E8').value,1);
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

const pack={type:7,id:510035,quantity:24,extra:'private-item'};
const dig={category:'dig',sender:'Owner',senderUid:'00001234',sharedBy:'=Sharer()',sharedByUid:'00000555',
 label:'Drone dig',observed:1797703000,ref:'private-ref',offers:[pack],remaining:0,claims:[
  {uid:'001',name:'Alpha',time:1900000000001,items:[{type:7,id:510035,quantity:4},{type:3,id:123,quantity:8}]},
  {uid:'002',name:'Beta',time:1900000000000,items:[{type:7,id:510026,quantity:20}]}
 ]};
const waiting={...dig,ref:'waiting',label:'Regular dig',sharedBy:undefined,sharedByUid:undefined,claims:[],remaining:2};
const digData={category:'dig',selected:dig,lists:[dig,waiting],players:[
 {name:'Alpha',uid:'001',total:1,timed:1,first:0},{name:'Beta',uid:'002',total:1,timed:1,first:1}]};

test('dig reports separate sender and owner, and relative times never become dates',async()=>{
 const spec=rewardSelection(digData);
 assert.equal(spec.owner,'Dig owner');
 assert.equal(spec.active.sender,'Owner');
 assert.equal(spec.active.sharedBy,'=Sharer()');
 assert.equal(spec.title,'Dig Rewards');
 assert.equal(spec.active.remaining,0);
 assert.equal(spec.denominator,1);
 assert.equal(spec.active.rows[0].game,'1900000000000');
 assert.equal(spec.active.rows[0].utc,'');
 assert.equal(spec.active.rows[0].name,'Beta');
 assert.equal(spec.active.rows[1].items[1].type,'3');
 assert.match(spec.active.rows[1].items[1].label,/#3\/123/);
 assert.match(spec.active.offered,/Drone Parts/);
 assert.doesNotMatch(JSON.stringify(spec),/private-/);
 const book=new ExcelJS.Workbook();
 await book.xlsx.load(await rewardWorkbook(ExcelJS,spec));
 const history=book.getWorksheet('Records'),items=book.getWorksheet('Rewards');
 const cell=(sheet,row,header)=>sheet.getCell(row,sheet.getRow(5).values.indexOf(header)).value;
 assert.equal(history.rowCount,8);
 assert.equal(cell(history,6,'Dig owner'),'Owner');
 assert.equal(cell(history,6,'Shared by'),'=Sharer()');
 assert.equal(cell(history,6,'Shared by · UID'),'00000555');
 assert.equal(cell(history,6,'Remaining (estimate)'),0);
 assert.equal(cell(history,8,'Remaining (estimate)'),2);
 assert.equal(cell(history,8,'Player'),null);
 assert.equal(cell(history,8,'Details'),'No claims');
 assert.equal(items.rowCount,10);
 assert.equal(cell(items,6,'Type'),'Offered rewards');
 assert.equal(cell(items,6,'Quantity'),24);
 assert.equal(cell(items,7,'Type'),'Claimed rewards');
 assert.equal(cell(items,7,'UID'),'002');
 assert.equal(cell(items,9,'Item type'),'3');
 assert.equal(cell(items,9,'Item ID'),'123');
 assert.equal(cell(items,9,'Quantity'),8);
 assert.equal(cell(items,10,'Type'),'Offered rewards');
 book.eachSheet(sheet=>sheet.eachRow(row=>row.eachCell(c=>assert.equal(c.formula,undefined))));
});

test('unclaimed offers export without a fake claimant, and missing offers stay unknown',async()=>{
 const spec=rewardSelection({...digData,selected:waiting,lists:[waiting],players:[]});
 assert.equal(spec.active.note,'No claims');
 assert.equal(spec.active.rows.length,0);
 const book=new ExcelJS.Workbook();
 await book.xlsx.load(await rewardWorkbook(ExcelJS,spec));
 assert.deepEqual(book.worksheets.map(sheet=>sheet.name),['Selected','Records','Rewards']);
 assert.equal(book.worksheets[0].getRow(5).values.includes('Player'),false);
 assert.equal(book.worksheets[0].getCell('A6').value,'Regular dig');
 const project=patch=>rewardSelection({...digData,lists:[{...dig,...patch}]});
 assert.equal(project({offers:[]}).active.offered,'Unknown');
 assert.equal(project({offers:[],claims:[],remaining:0}).active.note,'No claims');
 assert.equal(project({offers:[],claims:[],remaining:undefined}).active.sharedByUid,'00000555');
 assert.throws(()=>project({offers:[],claims:[],remaining:undefined,sharedByUid:undefined}));
 assert.throws(()=>project({offers:Array(33).fill(pack)}));
 assert.throws(()=>project({offers:[{...pack,type:1000}]}));
 assert.throws(()=>project({offers:[{...pack,id:0}]}));
 assert.throws(()=>project({claims:[{...dig.claims[0],items:Array(17).fill(pack)}]}));
 assert.throws(()=>project({offers:[{...pack,quantity:1e9+1}]}));
});

test('party bundles preserve the host, bonus, remaining count and empty offers',async()=>{
 const a={...dig,category:'party',label:'Christmas Party',claims:[{...dig.claims[0],double:true}]};
 const b={...waiting,category:'party',label:'Alliance Star Party',offers:undefined,remaining:4};
 const spec=rewardSelection({...digData,category:'party',selected:b,lists:[a,b]});
 assert.equal(spec.owner,'Hosted by');
 assert.equal(spec.records[0].rows[0].bonus,'Bonus');
 assert.equal(spec.active.note,'No claims');
 assert.equal(spec.active.offered,'Unknown');
 const book=new ExcelJS.Workbook();
 await book.xlsx.load(await rewardWorkbook(ExcelJS,spec));
 const records=book.getWorksheet('Records');
 assert.equal(records.getCell('B5').value,'Hosted by');
 assert.equal(records.getRow(5).values.includes('Shared by'),false);
 assert.equal(records.getCell('B6').value,'Owner');
 assert.equal(book.getWorksheet('Rewards').rowCount,8);
});

test('dig timeline and dispatch sheets contain receipt gaps and no private event or device key',async()=>{
 const trace={mapMs:1797810000000,device:'private-device',shares:[{uid:'33',name:'A',atMs:1797810000999}],
  squads:[{uid:'22',name:'B',atMs:1797810000250}]};
 const list={...selected,category:'dig',label:'Drone dig',claims:[],digTraces:[trace]};
 const spec=rewardSelection({selected:list,category:'dig',lists:[list],players:[]});
 assert.doesNotMatch(JSON.stringify(spec),/private-/);
 const book=new ExcelJS.Workbook();
 await book.xlsx.load(await rewardWorkbook(ExcelJS,spec));
 assert.equal(book.getWorksheet('Dig timeline').getCell('E7').value,250);
 assert.equal(book.getWorksheet('Dispatches').getCell('F6').value,1);
 assert.equal(book.getWorksheet('Dispatches').getCell('M6').value,0);
});
