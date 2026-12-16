import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTrainPromo} from '../train-promo-export.mjs';
import {goldLineDays,roleText} from '../train-gold-line.mjs';

test('Gold Line defaults to one shared legend covering every individual poster language',()=>{
 const promo=buildTrainPromo({week:'2026-12-14',published:{rows:[]}});
 assert.equal(promo.language,'shared');
 assert.deepEqual(Object.keys(roleText).sort(),Object.keys(posterLanguages).filter(k=>k!=='shared').sort());
 for(const pair of Object.values(roleText)){
  assert.equal(pair.length,2);assert.ok(pair.every(label=>label.trim()));
 }
});

test('published gifts and VIPs travel together on swaps, including an open conductor seat',()=>{
 const promo=buildTrainPromo({week:'2026-12-28',players:[{key:'v',name:'Current VIP'},{key:'g',name:'Recipient'}],
  published:{rows:[
   {day:0,slot:1,departureIndex:13,playerKey:'c',name:'Donor',giftPlayerKey:'g',giftName:'Old',vipPlayerKey:'v',vipName:'Former',reason:'Notes'},
   {day:6,slot:2,departureIndex:0,vipPlayerKey:'other',vipName:'Guest'},
   {day:1,slot:1,trainType:'purchased',vipPlayerKey:'v'},
   {day:1,slot:2,vipName:'Stale'}
  ]},draft:{rows:[{day:0,slot:1,vipPlayerKey:'private',vipName:'Private'}]}});
 const days=goldLineDays(promo);
 assert.equal(days[6].date,'2027-01-03');
 assert.deepEqual(days[6].row[1],{conductor:'Recipient',vip:'Current VIP',slot:0});
 assert.deepEqual(days[0].row[0],{conductor:null,vip:'Guest',slot:1});
 assert.deepEqual(days[1].row.map(r=>r.vip),[null,null]);
 assert.doesNotMatch(JSON.stringify(days),/Donor|Notes|Private|Stale/);
 assert.equal(goldLineDays({...promo,departures:Array(14).fill(0)})[0].row[0].conductor,'Recipient');
});

test('promo contains both published train conductors, without private operational details',()=>{
 const input={week:'2026-12-07',players:[{key:'one',name:'Current name'}],published:{rows:[
  {day:0,slot:2,playerKey:'one',name:'Old name',reason:'Published recognition',backupKey:'backup',vipName:'VIP',status:'completed'},
  {day:1,slot:2,playerKey:'former',name:'Former member'},
  {day:0,slot:1,playerKey:'awards',name:'Awards winner'}
 ]},draft:{rows:[{day:0,slot:2,playerKey:'draft',name:'Private draft'}]}};
 const before=structuredClone(input),promo=buildTrainPromo(input,'ar');
 assert.equal(promo.language,'ar');assert.equal(promo.days.length,7);
 assert.equal(promo.days[0].date,'2026-12-07');assert.equal(promo.days[0].awards,'Awards winner');assert.equal(promo.days[0].rotation,'Current name');assert.equal(promo.days[0].rotationReason,'Published recognition');assert.equal(promo.days[0].goldenHammer,true);
 assert.equal(JSON.stringify(promo).includes('VIP'),false);assert.equal(JSON.stringify(promo).includes('backup'),false);assert.equal(JSON.stringify(promo).includes('completed'),false);
 assert.equal(promo.days[1].rotation,'Former member');assert.equal(promo.days[2].rotation,null);
 assert.equal(promo.days.filter(day=>day.goldenHammer).length,1);
 assert.equal(JSON.stringify(promo).includes('Private'),false);assert.equal(promo.days[1].awards,null);
 assert.deepEqual(input,before);
});
test('promo dates cross year boundaries correctly and purchased trains are excluded',()=>{
 const promo=buildTrainPromo({week:'2026-12-28',published:{rows:[{day:0,slot:1,playerKey:'paid-award',name:'Paid award',reason:'Paid explanation',trainType:'purchased'},{day:1,slot:2,playerKey:'paid',name:'Paid seat',trainType:'purchased'},{day:2,slot:2,name:'Stale unassigned name'}]}},'unknown');
 assert.equal(promo.days[0].awards,null);assert.equal(promo.days[0].awardsReason,'');assert.equal(promo.days[6].date,'2027-01-03');assert.equal(promo.days[1].rotation,null);assert.equal(promo.days[2].rotation,null);assert.equal(promo.language,'en');
});
test('unpublished and invalid weeks cannot become a member promo',()=>{
 assert.throws(()=>buildTrainPromo({week:'2026-12-07',draft:{rows:[]}}),/Publish/);
 for(const week of ['2026-12-08','2026-02-30','bad'])assert.throws(()=>buildTrainPromo({week,published:{rows:[]}}),/valid schedule week/);
});

test('Wednesday and Friday use the published award and reason, never a fixed Warzone award',()=>{
 const published={rows:[
  {day:2,slot:1,playerKey:'one',name:'One',award:'Recruitment champion',reason:'Welcomed our new members.'},
  {day:4,slot:1,playerKey:'two',name:'Two',award:'Alliance Standout',reason:'Organized event support.'}
 ]};
 const input={week:'2026-12-14',published,draft:{rows:[{day:2,slot:1,award:'Warzone',reason:'Unpublished change'}]}};
 const promo=buildTrainPromo(input);
 assert.equal(promo.days[2].awardsTitle,'Recruitment champion');assert.equal(promo.days[2].awardsReason,'Welcomed our new members.');
 assert.equal(promo.days[4].awardsTitle,'Alliance Standout');assert.equal(promo.days[4].awardsReason,'Organized event support.');
 assert.equal(JSON.stringify(promo).includes('Warzone'),false);assert.equal(JSON.stringify(promo).includes('Unpublished'),false);
 const missing=buildTrainPromo({week:'2026-12-14',published:{rows:[{day:2,slot:1,playerKey:'one',name:'One'},{day:4,slot:1,playerKey:'two',name:'Two'}]}});
 assert.equal(missing.days[2].awardsTitle,'Alliance Standout');assert.equal(missing.days[4].awardsTitle,'Alliance Standout');
});


test('game-day labels follow the selected server week, including Sunday preparation',()=>{
 const promo=buildTrainPromo({week:'2026-12-28',published:{rows:[]}});
 assert.deepEqual(promo.days.map(day=>day.gameDay),['Radar Day','Building Day','Research Day','Hero Day','Troop Day','Enemy Buster','Preparation Day']);
 assert.equal(promo.days[0].date,'2026-12-28');assert.equal(promo.days[6].date,'2027-01-03');
});

import {posterArchive} from '../train-promo-export.mjs';
import {posterLanguages,posterText,memberPoster} from '../night-express.mjs';
test('all twelve poster variants use the same public names, dates and reasons, with translated event labels',()=>{
 const week='2026-12-14',rows=[{day:2,slot:1,playerKey:'c',name:'김 王',reason:'Meteorite · #5 · Round 2 · 2026-12-12',award:'Alliance Standout',backupName:'Secret'},
  {day:0,slot:2,name:'One',playerKey:'1',reason:'Morale and suggestions'},
  {day:4,slot:1,playerKey:'z',name:'Z',reason:'Coached new members'}];
 assert.equal(Object.keys(posterLanguages).length,12);
 for(const lang of Object.keys(posterLanguages)){
  const promo=buildTrainPromo({week,published:{rows}},lang),view=posterText(promo);
  assert.deepEqual(view,posterText(memberPoster(week,rows,lang)));
  assert.equal(view.rows[2][0][0],'김 王');
  assert.match(view.rows[2][0][1],/#5/);
  assert.equal(view.rows[4][0][1],'Coached new members');
  assert.ok(!JSON.stringify(view).includes('Secret'));
  if(!['shared','en'].includes(lang))assert.doesNotMatch(view.rows[2][0][1],/Meteorite|Round/);
 }
});
test('archive generates each language exactly once and has a zip central directory',async()=>{
 const names=[];
 const zip=await posterArchive('2026-12-14',lang=>{names.push(lang);return new Blob(['sample']);});
 const data=new DataView(await zip.arrayBuffer());
 assert.deepEqual(names,Object.keys(posterLanguages));
 assert.equal(data.getUint32(0,true),0x04034b50);
 assert.equal(data.getUint32(data.byteLength-22,true),0x06054b50);
 assert.equal(data.getUint16(data.byteLength-12,true),12);
 assert.equal(data.getUint32(data.getUint32(data.byteLength-6,true),true),0x02014b50);
});
