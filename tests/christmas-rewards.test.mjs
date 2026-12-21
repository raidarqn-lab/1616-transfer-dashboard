import test from 'node:test';
import assert from 'node:assert/strict';
import '../christmas-2026.js';

test('Christmas IDs select the exact reward tiles without substituting Train chests',async()=>{
 const {rewards}=await import('../train-rewards.mjs');
 const {items,table,speedup}=globalThis.NovaChristmas2026;
 assert.deepEqual(items.map(([id,,file,tier])=>[id,file,tier]),[
  [710027,'lyt_icon_xitongcailiaozixuanxiang.png','gold'],
  [2270000,rewards[2270000].icon,'gold'],
  [701000,rewards[701000].icon,'gold'],
  [700001,'icon_baoxiang_zi.png','purple']
 ]);
 assert.doesNotMatch(table(),/rail-|<use|icon_baoxiang_jin|ljq_icon_zixuanbaoxiang/);
 assert.match(speedup(),/item200\.png/);
});
