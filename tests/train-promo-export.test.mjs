import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTrainPromo} from '../train-promo-export.mjs';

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
