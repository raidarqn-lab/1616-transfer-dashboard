import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rewardArt,haulLocations,illustrationUrl} from '../train-platform.mjs';
import {items,selectTrips,summarizeCargo} from '../train-cargo.mjs';

const t={date:'2026-12-10',ownerUid:'1',vipUid:'2',riders:[{uid:'3',carriage:2}],
 cargo:{paid:false,robberies:1,cars:[[[200364,1,0,1]],[],[[520016,20,0,20],[520016,20,20,0]],[],[]]}};
test('cargo aggregation conserves stacks and counts one affected car',()=>{
 const s=summarizeCargo([t]);
 assert.deepEqual(s.rows,[[200364,1,0,1],[520016,40,20,20]]);
 assert.deepEqual([s.losses,s.robbed,s.cars,s.days],[1,1,5,1]);
 assert.deepEqual(summarizeCargo([t],'3').rows,[[520016,40,20,20]]);
 assert.deepEqual(summarizeCargo([t],'1').rows,[[200364,1,0,1]]);
 assert.deepEqual(summarizeCargo([t],'2').rows,[]);
 assert.equal(summarizeCargo([t],'2').vip,1);
});
test('seat roles and outcomes use only recorded cargo',()=>{
 const trips=[t,{...t,cargo:null}];
 for(const miss of [{from:'2026-12-11'},{through:'2026-12-09'},{fare:'paid'},{player:'4'},{player:'3',role:'vip'},{outcome:'safe'}])
   assert.deepEqual(selectTrips(trips,miss),[]);
 assert.deepEqual(selectTrips(trips,{player:'2',role:'vip',fare:'free',outcome:'robbed'}),[t]);
});
test('all 27 alliance item IDs have artwork',()=>{
 const sprite=readFileSync(new URL('../train-art/rewards.svg',import.meta.url),'utf8');
 assert.equal(Object.keys(items).length,27);
 assert.equal(items[500103],'Skill Chip Chest (SR)');
 assert.equal(items[520016],'Gold Emblem Chest');
 for(const id of Object.keys(items)){
  const [name,key,tier]=rewardArt(id);
  assert.ok(name&&tier&&sprite.includes('<symbol id="rail-'+key+'"'),id);
 }
});
test('VIP totals use confirmed picks without changing seat counts',()=>{
 const trip={...t,cargo:{...t.cargo,vipCars:[2,4]}};
 assert.deepEqual(summarizeCargo([trip],'2').rows,[[520016,40,20,20]]);
 assert.equal(summarizeCargo([trip]).passenger,1);
});
test('only associate attackers and cars when a stolen stack is unambiguous',()=>{
 const one={name:'A',loot:[[520016,20]]},two={name:'B',loot:[[520016,20]]};
 const cargo={...t.cargo,raids:[one]};
 assert.deepEqual(haulLocations(cargo,520016,20),{car:2,robber:one});
 assert.deepEqual(haulLocations(t.cargo,520016,20),{car:2,robber:null});
 const repeated={cars:[...cargo.cars,[[520016,20,20,0]]],raids:[one,two]};
 assert.deepEqual(haulLocations(repeated,520016,20),{car:null,robber:null});
});
test('all 27 IDs use 22 game images, with distinct rarity tiles and the existing alternatives',()=>{
 const urls=Object.keys(items).map(id=>illustrationUrl(id));
 for(const url of urls)assert.match(url,/^https:\/\/join1616\.com\/S5bg\/assets\/trains\/game\/[\w-]+\.png$/);
 assert.equal(new Set(urls).size,22);
 assert.equal(illustrationUrl(560006),'https://join1616.com/S5bg/assets/trains/game/ljq_icon_zixuanbaoxiang.png');
 assert.ok(illustrationUrl(500103).endsWith('/equipBoxBlue.png'));
 assert.ok(illustrationUrl(500105).endsWith('/item210463.png'));
 assert.equal(rewardArt(510031)[2],'gold');
 for(const group of [[520001,520011],[520002,520005],[520003,520006],[520004,520007,520010]]){
  assert.equal(new Set(group.map(id=>illustrationUrl(id))).size,1);
  assert.equal(new Set(group.map(id=>rewardArt(id)[2])).size,group.length);
 }
 assert.equal(illustrationUrl(560006,'original'),null);
 assert.equal(illustrationUrl('heist'),null);
 assert.equal(illustrationUrl('robber'),null);
 assert.equal(illustrationUrl('unknown'),null);
 for(const key of ['classic','train'])assert.ok(illustrationUrl(560006,key).endsWith('train-560006--'+key+'.svg'));
});
