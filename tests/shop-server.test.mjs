import test from 'node:test';
import assert from 'node:assert/strict';
import {shopValue,shopToUtc,shopTimeline,shopIcon} from '../shop-calendar-core.js';
test('Hot Deals uses Sunday through Saturday and a fixed UTC−2 reset',()=>{
 const close='2026-12-19T23:59:59';
 assert.equal(shopToUtc(close),'2026-12-20T01:59:59.000Z');
 assert.equal(shopValue(shopToUtc(close)),close);
 assert.equal(shopToUtc('2026-07-05T00:00:00'),'2026-07-05T02:00:00.000Z');
 const rows=['market','overlord','energy'].map((type,i)=>({title:type+'Offer',payload:{shopIcon:type},startsAt:shopToUtc('2026-12-'+(i?14:15)+'T00:00:00'),endsAt:shopToUtc(close)}));
 const week=shopTimeline(rows,'2026-12-15');
 assert.match(week,/Sun, Dec 13/);assert.match(week,/Sat, Dec 19/);
 for(const [i,row] of rows.entries()){
  assert.equal(week.split(row.title).length-1,1);
  assert.ok(week.includes('grid-column:'+(i?2:3)+' / span '+(i?6:5)));
  assert.notEqual(shopIcon(row.payload.shopIcon),shopIcon('custom'));
 }
 assert.ok(!shopTimeline(rows,'2026-12-20').includes('Offer'));
});

test('one bar per offer, clipped to the server week with real dates retained',()=>{
 const event=(start,end)=>({title:'<Offer>',payload:{shopIcon:'market'},startsAt:shopToUtc(start),endsAt:shopToUtc(end)});
 const html=shopTimeline([
  event('2026-12-12T12:00:00','2026-12-14T20:15:00'),
  event('2026-12-16T00:00:00','2026-12-16T23:59:59'),
  event('2026-12-19T12:00:00','2026-12-21T00:00:00'),
  event('2026-12-20T00:00:00','2026-12-21T00:00:00')
 ],'2026-12-18');
 assert.equal(html.match(/class="shop-bar /g).length,3);
 assert.equal(html.match(/class="shop-icon shop-illustration"/g).length,3);
 assert.match(html,/shop-before" style="grid-column:1 \/ span 2"/);
 assert.match(html,/grid-column:4 \/ span 1"/);
 assert.match(html,/shop-after" style="grid-column:7 \/ span 1"/);
 assert.ok(html.includes('&lt;Offer&gt;')&&!html.includes('<Offer>'));
 assert.match(shopTimeline([],'2026-12-18'),/shop-blank/);
});
