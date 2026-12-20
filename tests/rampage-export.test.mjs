import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {rampageSelection,downloadRampage} from '../rampage-export.mjs';
import {rampageWorkbook} from '../rampage-export-sheet.mjs';
const ExcelJS=createRequire(import.meta.url)('../vendor/exceljs/exceljs-4.4.0.min.js');
const id='1000000000000000042';
const spec={day:'2026-12-20',server:1616,board:'player',scope:'Total damage',
  observed:1797751165,filtered:true,
  rows:[
    {rank:9,name:'=1+2',tag:'TEAM',score:1340000000007,uid:id,allianceId:'00abcd',
      allianceName:'Test Moon',power:74444444,careerType:102,careerLevel:98,key:'private-key'},
    {rank:46,name:'架空의 이름',tag:'A&B',score:0,uid:'00001234',notes:'private-note'}
  ],
  rewardsObserved:1797751239,rewards:[{from:11,to:20,items:[{id:'0007',type:7,name:'=TEST()',quantity:30}]}],
  self:{score:22,rank:999},account:'private-account'
};
async function reimport(input){
  const bytes=await rampageWorkbook(ExcelJS,rampageSelection(input));
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  return book;
}
test('projection excludes private keys, preserves source rank, strips control characters and keeps game values',()=>{
  const data=rampageSelection(spec);
  assert.deepEqual(data.rows.map(row=>row.rank),[9,46]);
  assert.equal(data.stamp,'05:19:25 ST');
  assert.equal(data.rewardStamp,'05:20:39 ST');
  assert.doesNotMatch(JSON.stringify(data),/private-|self/);
  assert.equal(rampageSelection({...spec,scope:'x\u0000\u202Ey'}).scope,'xy');
});
test('workbook supports filters, exact damage, untrusted literal strings, leading zeros, IDs and rewards',async()=>{
  const book=await reimport(spec);
  const sheet=book.getWorksheet('Individual damage');
  assert.equal(sheet.autoFilter,'B7:K9');
  assert.equal(sheet.views[0].ySplit,7);
  assert.equal(sheet.views[0].xSplit,3);
  assert.equal(sheet.getCell('B8').value,9);
  assert.equal(sheet.getCell('C8').value,'=1+2');
  assert.equal(sheet.getCell('C8').type,ExcelJS.ValueType.String);
  assert.equal(sheet.getCell('C9').value,'架空의 이름');
  assert.equal(sheet.getCell('E8').value,1340000000007);
  assert.equal(sheet.getCell('E9').value,0);
  assert.equal(sheet.getCell('F9').value,null);
  assert.equal(sheet.getCell('G8').value,'War Leader');
  assert.equal(sheet.getCell('J8').value,id);
  assert.equal(sheet.getCell('J9').value,'00001234');
  const rewards=book.getWorksheet('Rewards');
  assert.equal(rewards.getCell('D8').value,'=TEST()');
  assert.equal(rewards.getCell('D8').type,ExcelJS.ValueType.String);
  assert.equal(rewards.getCell('E8').value,30);
  assert.equal(rewards.getCell('F8').value,'0007');
  assert.equal(rewards.getCell('G8').value,'7');
  assert.match(rewards.getCell('B6').value,/05:20:39 ST/);
  book.eachSheet(s=>s.eachRow(r=>r.eachCell(c=>assert.equal(c.formula,undefined))));
});
test('alliance, tag-only and rewards-only reports preserve scope and omissions',async()=>{
  const input={...spec,board:'alliance',rewards:[],rows:[{rank:2,tag:'ARC',score:id}]};
  const book=await reimport(input);
  assert.deepEqual(book.worksheets.map(s=>s.name),['Alliance damage']);
  assert.deepEqual(book.worksheets[0].getRow(8).values.slice(2),[2,'ARC',id]);
  assert.equal(book.worksheets[0].getCell('D8').type,ExcelJS.ValueType.String);
  const rewardBook=await reimport({...spec,rows:[]});
  assert.deepEqual(rewardBook.worksheets.map(s=>s.name),['Rewards']);
});
test('catalog rewards have their own source and never inherit the leaderboard observation time',async()=>{
  const catalog={...spec,rewardsSource:'Game catalog 41200',rewardsObserved:null};
  const book=await reimport(catalog);
  assert.equal(book.getWorksheet('Rewards').getCell('B6').value,'Game catalog 41200');
  assert.match(book.getWorksheet('Individual damage').getCell('B6').value,/05:19:25 ST/);
  assert.equal(rampageSelection({...spec,rewardsSource:'Game catalog 41200'}).rewardsSource,'');
  const undated=await reimport({...catalog,rows:[],day:null});
  assert.equal(undated.getWorksheet('Rewards').getCell('B5').value,'Server 1616    /    Individual ranking rewards');
  assert.throws(()=>rampageSelection({...catalog,day:null}),/Choose/);
});
test('no silent substitutions for invalid scores, missing results, unknown boards or formats',async()=>{
  for(const score of [null,undefined,Number.MAX_SAFE_INTEGER+1,-1,'1+1',{formula:'1+1'}])
    assert.throws(()=>rampageSelection({...spec,rows:[{rank:1,score}]}),/invalid/);
  assert.throws(()=>rampageSelection({...spec,rows:[],rewards:[]}),/No standings/);
  assert.throws(()=>rampageSelection({...spec,board:'not-valid'}),/Choose/);
  await assert.rejects(downloadRampage('html',spec),/Unknown export format/);
});

import {HUB_LANGUAGES,createTranslator} from '../hub-i18n-core.mjs';
import {readFileSync} from 'node:fs';
test('translate report labels, names and catalog rewards while preserving player data in all Hub languages',async()=>{
 for(const language of Object.keys(HUB_LANGUAGES).filter(l=>l!=='en')){
  const dict=JSON.parse(readFileSync(new URL('../locales/hub/'+language+'.json',import.meta.url)));
  const t=createTranslator(dict,{language});
  const value=rampageSelection({...spec,scope:'Plague Ravager',lineup:'plague',
   rows:[{...spec.rows[0],name:'Alliance',tag:'Rank'}],
   rewards:[{from:1,to:1,items:[{id:'7005',type:27,name:'Dielectric Ceramic',quantity:200}]}]},{language,t});
  assert.equal(value.scope,dict['Plague Ravager']);
  assert.ok(value.schedule.includes(dict['Plague Ringmaster']));
  assert.equal(value.rewards[0].items[0].name,dict['Dielectric Ceramic']);
  assert.equal(value.rows[0].name,'Alliance');
  assert.equal(value.rows[0].tag,'Rank');
  assert.equal(value.rows[0].profession,dict['War Leader']);
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(await rampageWorkbook(ExcelJS,structuredClone(value)));
  const sheet=book.worksheets[0];
  assert.equal(sheet.getCell('B7').value,dict['Leaderboard rank']);
  assert.equal(sheet.getCell('B4').value,value.schedule);
  assert.equal(sheet.getCell('C8').value,'Alliance');
  assert.equal(sheet.views[0].rightToLeft,language==='ar');
 }
});

test('reminder spreadsheet only includes selected names, tags, THP, drafts and both source times',async()=>{
 const input={...spec,board:'reminders',thpObserved:1797721400,scope:'Oni Samurai',
  rows:[{...spec.rows[0],draft:'=not a formula',key:'private-portal-key'}]};
 const projection=rampageSelection(input);
 assert.equal(projection.rows[0].uid,undefined);
 assert.deepEqual(projection.rewards,[]);
 const book=await reimport(input);
 assert.equal(book.worksheets.length,1);
 const sheet=book.worksheets[0];
 assert.equal(sheet.name,'Hit reminders');
 assert.match(sheet.getCell('B6').value,/05:19:25 ST.*21:03:20 ST/);
 assert.equal(sheet.getCell('E7').value,'THP');
 assert.equal(sheet.getCell('F8').type,ExcelJS.ValueType.String);
 assert.equal(sheet.getCell('F8').value,'=not a formula');
});
