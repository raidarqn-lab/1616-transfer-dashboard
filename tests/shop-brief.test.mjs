import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeCalendar,briefGroups,dealIcon} from '../shop-brief.mjs';
import {shopTimeline} from '../shop-calendar-core.js';
const entry={title:'Bullseye Loot',aid:1030216,art:0,startsAt:'2026-12-22T02:00:00Z',endsAt:'2026-12-27T01:59:59Z',body:'Gear'};
test('Server dates are inclusive and duplicates collapse',()=>{
 const rows=mergeCalendar([],[entry,entry,null]);
 assert.equal(rows.length,1);
 assert.equal(rows[0].fromCalendar,true);
 for(const [day,k] of [[21,2],[22,1],[26,0],[27,3]])assert.equal(briefGroups(rows,'2026-12-'+day)[k].length,1);
 assert.match(shopTimeline(rows,'2026-12-26'),/deal-art/);
 assert.equal(dealIcon({dealArt:-1}),'');
});
test('Preserves staff edit targets and keeps drafts distinct',()=>{
 const staff={...entry,id:'staff',status:'published',body:'reviewed'};
 const rows=mergeCalendar([staff,{...staff,id:'draft',status:'draft'}],[entry]);
 assert.equal(rows.length,2);
 assert.equal(rows[0].body,'reviewed');
 assert.equal(rows[0].id,'staff');
 assert.equal(rows[0].dealArt,0);
 assert.equal(staff.dealArt,undefined);
});
import {selectOffers} from '../shop-brief.mjs';
test('Looking back uses the selected server date, including the last second',()=>{
 const rows=mergeCalendar([],[entry]);
 assert.equal(selectOffers(rows,'2026-12-26','active','gear').length,1);
 assert.equal(selectOffers(rows,'2026-12-27','active','gear').length,0);
 assert.equal(selectOffers(rows,'2026-12-27','past','gear').length,1);
 assert.equal(selectOffers(rows,'2026-12-26','draft','').length,0);
});
