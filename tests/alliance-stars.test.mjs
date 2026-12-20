import test from 'node:test';
import assert from 'node:assert/strict';
import {stars,winners,playerStats,matches} from '../alliance-stars.mjs';
import {readFile} from 'node:fs/promises';
const rows=[
 {slot:1,key:'a',award:'mvp',name:'Old Name',current:'New Name',value:7},
 {slot:2,key:'b',award:'mvp',name:'Player B',value:6},
 {slot:3,key:'c',award:'mvp',name:'Player C',value:6},
 {slot:1,key:'a',award:'assist',name:'Old Name',value:203},
 {slot:1,key:'b',award:'arena',name:'Player B',value:1}
];
test('recorded and rotating awards have distinct IDs, the original glyphs and translated labels',async()=>{
 const original=stars.filter(a=>!a[0].startsWith('star'));
 for(const i of [0,1,2,4])assert.equal(new Set(original.map(a=>a[i])).size,14);
 assert.equal(new Set(stars.map(a=>a[0])).size,58);
 assert.equal(stars.find(a=>a[0]==='star90004')[2],'Donation points');
 assert.equal(stars.find(a=>a[0]==='star10001')[3],'#');
 for(const lang of ['ar','de','es','fr','ko','pt','vi','zh-CN','zh-TW']){
  const map=JSON.parse(await readFile(new URL('../locales/hub/'+lang+'.json',import.meta.url),'utf8'));
  for(const [,title,description] of stars){assert.ok(map[title]);if(description)assert.ok(map[description],description);}
 }
});
test('featured players and tied values never earn extra stars',()=>{
 assert.deepEqual(winners(rows),[3,2,1]);
 assert.deepEqual(playerStats(rows.filter(r=>r.key==='a')),[2,1,['Trial Assist King','MVP']]);
 assert.deepEqual(playerStats(rows.filter(r=>r.key==='c')),[0,0,[]]);
});
test('search recognizes event name, renamed profiles, featured members and translations',()=>{
 const mvp=stars.at(-1),entries=rows.slice(0,3);
 for(const term of ['MVP','OLD','new name','player c','étoile'])assert.ok(matches(mvp,entries,term,()=> 'Étoile'));
 assert.equal(matches(mvp,entries,'other'),false);
});
