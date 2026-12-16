import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
 const css=readFileSync(new URL('../train-cargo.css',import.meta.url),'utf8');
 assert.equal(Object.keys(items).length,27);
 assert.equal(items[500103],'Skill Chip Chest (SR)');
 assert.equal(items[520016],'Gold Emblem Chest');
 for(const id of Object.keys(items))assert.ok(css.includes('[data-item="'+id+'"]'));
});
