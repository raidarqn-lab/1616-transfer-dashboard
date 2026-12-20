import {test} from 'node:test';
import assert from 'node:assert/strict';
import {technologies,readTech,branchView} from '../alliance-tech-core.mjs';

const sample=()=>({alliance:'NvSP',server:1616,readings:[{observedAt:'2026-09-01T01:00:00Z',
 techs:technologies.map(({id})=>({scienceId:id,level:1,currentPro:12,needPro:100}))}]});
test('both eight-tier trees link only to their own next tier and use hosted art',()=>{
 const reading=readTech(sample());
 for(const [branch,sizes] of [['Development',[1,2,1,3,2,3,2,1]],['War',[1,2,3,1,3,1,3,1]]]){
  const {nodes,tiers}=branchView(reading,branch);
  assert.deepEqual(tiers.map(t=>t.length),sizes);
  for(const n of nodes){
   assert.match(n.icon,/^https:\/\/join1616\.com\/S5bg\/assets\/flat-teal\/svg\/game-[a-f0-9]{16}--classic\.svg$/);
   for(const id of n.links)assert.equal(nodes.find(t=>t.id===id).tier,n.tier+1);
   assert.equal(nodes.some(t=>t.links.includes(n.id)),n.tier>1);
  }
 }
});
test('cap wins over a leftover target, zero targets have no ratio and completed pools stop at zero left',()=>{
 const d=sample(),rows=d.readings[0].techs;
 rows[1].needPro=0;rows[2].currentPro=101;rows.reverse();
 const view=branchView(readTech(d),'Development');
 assert.equal(view.complete,1);
 assert.equal(view.nodes[0].share,null);assert.equal(view.nodes[1].left,null);
 assert.equal(view.funded[0].id,10011300);assert.equal(view.funded[0].share,1);assert.equal(view.funded[0].left,0);
});
test('only like-for-like observations can report gains',()=>{
 const d=sample(),old=structuredClone(d.readings[0]);
 old.observedAt='2026-08-30T00:00:00Z';d.readings.push(old);
 old.techs[1].currentPro=5;old.techs[2].level=0;old.techs[3].needPro=30;old.techs[4].currentPro=45;
 assert.deepEqual(readTech(d).nodes.map(n=>n.change).slice(0,6),[null,7,null,null,null,0]);
});
test('deny wrong source, missing values, duplicate IDs, impossible levels and stale comparisons',()=>{
 for(const edit of [d=>d.alliance='Other',d=>d.server=1234,d=>d.readings[0].techs.pop(),
  d=>d.readings[0].techs[0].level=2,d=>d.readings[0].techs[1].needPro=null,
  d=>d.readings[0].techs[0].scienceId=10011200,d=>d.readings.push(d.readings[0])]){
  const d=sample();edit(d);assert.throws(()=>readTech(d));
 }
 assert.equal(readTech({...sample(),readings:[]}),null);
});
