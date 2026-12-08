import test from 'node:test';import assert from 'node:assert/strict';
import {scoreWeekStart,shiftScoreWeek,scoreWeekLabel} from '../score-week-navigation.mjs';
test('week navigation crosses month and year boundaries in seven-day increments',()=>{
 assert.equal(scoreWeekStart('2027-01-03'),'2026-12-28');assert.equal(shiftScoreWeek('2026-12-28',1),'2027-01-04');assert.equal(shiftScoreWeek('2027-01-04',-1),'2026-12-28');
 assert.equal(scoreWeekStart('2026-03-08'),'2026-03-02');assert.equal(shiftScoreWeek('2026-03-02',1),'2026-03-09');
 assert.equal(scoreWeekStart('2026-12-09'),'2026-12-07');assert.match(scoreWeekLabel('2026-12-28'),/2026/);assert.match(scoreWeekLabel('2026-12-28'),/2027/);
});
