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
test('all 29 alliance item IDs have artwork',()=>{
 const sprite=readFileSync(new URL('../train-art/rewards.svg',import.meta.url),'utf8');
 assert.equal(Object.keys(items).length,29);
 assert.equal(items[500103],'Gear Chest (SR)');
 assert.equal(items[520016],'5-min Speed-up Chest');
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
test('all 29 IDs use 24 game images, with distinct rarity tiles and the existing alternatives',()=>{
 const urls=Object.keys(items).map(id=>illustrationUrl(id));
 for(const url of urls)assert.match(url,/^https:\/\/join1616\.com\/S5bg\/assets\/trains\/game\/[\w-]+\.png$/);
 assert.equal(new Set(urls).size,24);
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
 for(const key of ['classic','train'])assert.ok(illustrationUrl(560006,key).endsWith('train-560006--'+key+'.svg?v=items-1'));
});

test('recorded reward IDs match the English game catalog and sprite names',()=>{
 const expected=[
  [200221,"5m Research Speed-up","item204.png","green"],
  [200364,"100 Diamonds","item406.png","purple"],
  [230006,"Hero Recruitment Ticket","item230006.png","gold"],
  [400502,"Resource Chest","cfm_icon_baoxiang_putongziyuan.png","blue"],
  [500103,"Gear Chest (SR)","equipBoxBlue.png","blue"],
  [500105,"SSR Gear Chest","item210463.png","purple"],
  [510026,"Upgrade Ore","item200023.png","green"],
  [510027,"Skill Medal","item2270503.png","blue"],
  [510031,"Dielectric Ceramic","icon_res_item_7005.png","gold"],
  [510035,"Drone Parts","icon_feijilingjian.png","gold"],
  [510037,"Battle Data 10K","sj_icon_zhandoushuju.png","purple"],
  [520001,"Hero EXP Chest (SR)","icon_expbox.png","blue"],
  [520002,"Iron Chest (SR)","icon_ironbox.png","blue"],
  [520003,"Food Chest (SR)","icon_breadbox.png","blue"],
  [520004,"Coin Chest (SR)","icon_coinbox.png","blue"],
  [520005,"Iron Chest (SSR)","icon_ironbox.png","purple"],
  [520006,"Food Chest (SSR)","icon_breadbox.png","purple"],
  [520007,"Coin Chest (SSR)","icon_coinbox.png","purple"],
  [520010,"Coin Chest (UR)","icon_coinbox.png","gold"],
  [520011,"Hero EXP Chest (SSR)","icon_expbox.png","purple"],
  [520016,"5-min Speed-up Chest","item210451.png","green"],
  [520017,"Resource Choice Chest (UR)","itemResourceBox.png","gold"],
  [521015,"Skill Medal & Overlord Skill Badge Choice Chest","icon_item_521015.png","gold"],
  [560006,"Hero Shard and Exclusive Weapon Choice Chest","ljq_icon_zixuanbaoxiang.png","gold"],
  [600003,"2,500 Alliance Contribution Points","item600001.png","gold"],
  [630013,"Lv.3 Drone Component Chest","icon_suijicheku.png","blue"],
  [700002,"Decoration Chest","icon_baoxiang_jin.png","gold"],
  [701000,"Universal Decor Component","icon_zhuangshiwutujian.png","gold"],
  [2270000,"UR Hero Universal Shard","hero_fragment_orange.png","gold"],
 ];
 for(const [id,name,png,tier] of expected){
  assert.equal(items[id],name);
  assert.equal(illustrationUrl(id).split('/').at(-1),png);
  assert.equal(rewardArt(id)[2],tier);
 }
 for(const id of [510027,2270000]){
  for(const mode of ['classic','train','original'])assert.equal(illustrationUrl(id,mode),illustrationUrl(id));
 }
});
