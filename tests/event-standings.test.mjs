import test from 'node:test';
import assert from 'node:assert/strict';
import {selectRows,periodStart} from '../event-standings.mjs';

const uid='10000000000000000001';
const one={kind:'street',day:'2026-11-23',time:'00:00',meta:{},rows:[{name:'River',uid,rank:1,score:400},{name:'Sky',uid:'2',rank:2,score:300}]};
const two={...one,day:'2026-11-30',rows:[{name:'Cloud',uid,rank:1,score:500}]};
test('Street Rush keeps snapshots, aliases, Unicode and exact text IDs separate from the server top 100',()=>{
 const reports=[one,two,{...one,kind:'server'}], profiles={[uid]:{name:'Éclair'}};
 assert.deepEqual(selectRows(reports,profiles,{kind:'street'}).map(x=>x.p.score),[500,400,300]);
 assert.equal(selectRows(reports,profiles,{kind:'street',query:'eclair'}).length,2);
 assert.equal(selectRows(reports,profiles,{kind:'street',query:uid,date:'2026-11-23 00:00'}).length,1);
 assert.equal(selectRows(reports,profiles,{kind:'server'}).length,2);
});
test('Canyon separates alliance results from allied players, preserves distinct matches and omits invented ranks',()=>{
 const canyon={...one,kind:'canyon',rows:[{tag:'NvSP',score:50,name:'One'},{tag:'Other',score:60,name:'Two'}]};
 const reports=[canyon,{...canyon,time:'12:00'}];
 const members=selectRows(reports,{}, {kind:'canyon',own:true});
 assert.equal(members.length,2);
 assert.equal(members[0].p.rank,undefined);
 assert.equal(selectRows(reports,{}, {kind:'canyon',date:'2026-11-23 12:00'}).length,2);
});
test('Code Boss uses the selected code, separate from personal VS',()=>{
 const reports=[{...one,kind:'boss',meta:{code:39}},{...two,kind:'boss',meta:{code:87}},{...two,kind:'vs'}];
 assert.equal(selectRows(reports,{}, {kind:'boss',code:'87'}).length,1);
});
test('Code Boss filters by report day and by period',()=>{
 const boss=(day,code)=>({...one,kind:'boss',day,meta:{code},rows:[{name:'River',uid,rank:1,score:1}]});
 const reports=[boss('2026-12-15',64),boss('2026-12-14',87),boss('2026-12-01',64),boss('2026-09-01',39)];
 assert.equal(selectRows(reports,{}, {kind:'boss',day:'2026-12-14'}).length,1);
 assert.equal(selectRows(reports,{}, {kind:'boss',from:'2026-12-09'}).length,2);
 assert.equal(selectRows(reports,{}, {kind:'boss',code:'64',from:'2026-11-16'}).length,2);
 assert.equal(selectRows(reports,{}, {kind:'boss'}).length,4);
 const now=Date.parse('2026-12-15T12:00:00Z');
 assert.equal(periodStart(7,now),'2026-12-09');
 assert.equal(periodStart(90,now),'2026-09-17');
 // 01:00 UTC is still the previous server day (UTC-2)
 assert.equal(periodStart(1,Date.parse('2026-12-15T01:00:00Z')),'2026-12-14');
});
