import test from 'node:test';
import assert from 'node:assert/strict';
import {template,validate,cleanPlan,assign,fill,move,draftRequest,toCSV} from '../hive-core.mjs';
import {frame} from '../hive-map.mjs';
import {responsibilityLinks} from '../r4-role-links.mjs';
import {sidebarGroups} from '../deployment/hub-navigation-build.mjs';
const roster=Array.from({length:100},(_,i)=>({key:i,name:'Player '+i,power:i,allianceRank:i===5?'R5':'R3'}));
test('100 collision-free bases and a 9x9 center fit both templates and the mobile viewport',()=>{
  for(const gap of [0,1]){
    const plan=template(gap);
    assert.ok(validate(plan));assert.equal(plan.objects.length,101);
    const v=frame(plan.objects,320,310);
    for(const o of plan.objects.slice(1)){
      assert.ok((Math.abs(v.x-o.x)+1.5)*v.scale<160);
      assert.ok((Math.abs(v.y-o.y)+1.5)*v.scale<155);
    }
  }
  assert.equal(template(null).objects.length,1);
});
test('autofill honors rank, power, prior assignments and locks',()=>{
  const plan=template();
  assign(plan.objects[1],roster[0]);plan.objects[2].locked=true;
  fill(plan,roster);fill(plan,roster);
  assert.ok(validate(plan));
  assert.deepEqual(plan.objects.slice(1,5).map(o=>o.key),['0',undefined,'5','99']);
  assert.equal(plan.objects.filter(o=>o.key).length,99);
  assert.equal(assign(plan.objects[2],roster[1]),false);
});
test('moving, locked positions, map edges, solid terrain and deliberate swaps',()=>{
  const plan=template(),a={...plan.objects[1]},b={...plan.objects[2]};
  assert.equal(move(structuredClone(plan),1,b.x,b.y),false);
  assert.ok(move(plan,1,b.x,b.y,false,true));
  assert.deepEqual(plan.objects[2],a);
  plan.objects[2].locked=true;
  assert.equal(move(plan,1,a.x,a.y,false,true),false);
  assert.equal(move(plan,0,600,700,true),false);
  assert.equal(move(template(),0,1,1,true),false);
  const clear=template(null);
  clear.objects.push({kind:'rock',x:505,y:500});assert.equal(validate(clear),false);
  clear.objects[1].x=506;assert.ok(validate(clear));
  assert.ok(move(clear,0,780,800,true));assert.equal(clear.objects[1].x,786);
});
test('plan imports are bounded and duplicate identities or malformed coordinates are rejected',()=>{
  const plan=template();assign(plan.objects[1],roster[0]);assign(plan.objects[2],roster[0]);
  assert.throws(()=>cleanPlan(plan));
  for(const bad of [{},null,[],{version:1,objects:[]},{version:1,objects:Array(251).fill({})}])assert.throws(()=>cleanPlan(bad));
  for(const change of [{x:2},{y:998},{x:null},{y:50.5},{kind:'constructor'},{kind:['center']},{locked:3}])
    assert.throws(()=>cleanPlan({version:1,objects:[{...template().objects[0],...change}]}));
});
test('saved plans contain only layout fields and always use the existing leadership draft revision',()=>{
  const plan=template();fill(plan,roster);plan.actors=['omit'];plan.objects[1].extra='omit';
  const req=draftRequest(plan,'Weekly',{id:'existing',revision:5});
  assert.equal(req.status,'draft');assert.equal(req.alliance,'NvSP');assert.equal(req.revision,5);
  assert.equal(req.id,'existing');assert.equal(req.startsAt,'');assert.equal(req.kind,'event');
  assert.ok(!JSON.stringify(req).includes('omit'));
  assert.deepEqual(cleanPlan(JSON.parse(JSON.stringify(req.payload.hivePlan))),req.payload.hivePlan);
});
test('coordinate exports handle aliases, quotes, formulas and former players',()=>{
  const plan=template();
  assign(plan.objects[1],roster[0]);assign(plan.objects[2],roster[1]);
  const csv=toCSV(plan,new Map([['0',' =1+"x"']]));
  assert.ok(csv.includes(`"' =1+""x"""`));assert.ok(csv.includes('Player 1'));
});
test('the associated R4 role and sidebar route to the native planner',()=>{
  assert.ok(responsibilityLinks('Hive positioning & alliance movement').some(x=>x.view==='hive'));
  assert.ok(sidebarGroups.find(([key])=>key==='planning')[3].includes('hive'));
});
