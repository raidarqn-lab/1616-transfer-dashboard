import test from 'node:test';
import assert from 'node:assert/strict';
import {shiftRows,pickFrames,observeFrame,recoverScreens,screenSample} from '../score-video.mjs';
import {coverage,checkScoreOrder} from '../score-coverage.mjs';
import {completeSlots,detectLeaderboardBands,reconcileCells,parseLeaderboardTsv} from '../nova-bounty-ocr.js';
import {portalRoster} from '../vs-import-core.mjs';
import {applyAutomaticRosterMatches,readableScore} from '../vs-auto-match.mjs';
import {screenshotRowBounds} from '../screenshot-lanes.js';

const sample=(time,start,count=7)=>({time,count,rows:Array.from({length:count},(_,i)=>{
 const signature=new Uint8Array(260);signature[start+i]=130;return signature;
})});
test('stationary, reverse and forward scroll and disconnected scenes',()=>{
 const a=sample(0,10);
 for(const offset of [0,1,-1,3,-4])assert.equal(shiftRows(a.rows,sample(1,10+offset).rows),offset);
 assert.equal(shiftRows(a.rows,sample(2,100).rows),null);
 const result=pickFrames([a,a,sample(2,16),sample(3,10),sample(4,120)]);
 assert.equal(result.runs,2);assert.deepEqual(result.frames.map(r=>r.time),[0,2,4]);
});
test('keep overlaps where possible and never silently drop the tail of a long scan',()=>{
 const recording=Array.from({length:194},(_,i)=>sample(i,i));
 const {frames}=pickFrames(recording);
 assert.equal(frames.length,29);
 for(let i=0;i<200;i++)assert.ok(frames.some(f=>f.start<=i&&i<f.end));
 assert.ok(pickFrames(recording,5).frames.length>5);
 assert.equal(pickFrames(recording.slice(0,25)).frames[1].start,6);
 assert.deepEqual(pickFrames([]).frames,[]);
});
test('the green scrolling row is included once and the pinned copy is ignored',()=>{
 const frame={width:360,height:800,data:new Uint8ClampedArray(360*800*4)};
 for(let row=0;row<8;row++){
  for(let y=150+row*64;y<207+row*64;y++){
   for(let x=0;x<360;x++){
    const rgb=x>95&&x<125?[15,15,15]:[2,7].includes(row)?[174,240,142]:[200,210,230];
    frame.data.set(rgb,(y*360+x)*4);
   }
  }
 }
 const bands=detectLeaderboardBands(frame);
 assert.equal(observeFrame(frame,0).count,7);
 assert.equal(bands[6].top,278);
 const old={ocrSlot:2};
 assert.equal(screenshotRowBounds(old,[old],bands).top,342);
});
test('cut cards do not renumber the evidence slots',()=>{
 const bands=[32,58,57,58,57,31].map((h,i)=>({top:i*64,bottom:i*64+h}));
 assert.deepEqual(completeSlots(bands,360),[1,2,3,4]);
});
test('ignore the rank badge in a weekly donation name and retain a zero',()=>{
 const tsv=['level page_num block_num par_num line_num word_num left top width height conf text','5 1 1 1 1 1 313 6 20 10 95 R4','5 1 1 1 1 2 390 6 82 10 95 Test','5 1 1 1 1 3 864 6 15 10 95 0'].join('\n').replaceAll(' ','\t');
 const [row]=parseLeaderboardTsv(tsv,{width:1000,height:70,bands:[{top:0,bottom:70}],donations:true});
 assert.equal(row.name,'Test');assert.equal(row.score,'0');assert.equal(row.alliance,'');
});
test('isolated digits never override a conflicting reading or turn a blank into zero',()=>{
 const row={rank:3,score:'7600'};
 reconcileCells(row,'8','76000');
 assert.equal(row.score,'7600');assert.equal(row.rank,3);
 assert.deepEqual(row.ocrRankAlternatives,[8]);assert.deepEqual(row.ocrScoreAlternatives,['76000']);
 assert.equal(readableScore(row),false);
 assert.equal(reconcileCells({score:''},'','').score,'');
 assert.equal(reconcileCells({score:''},'','0').score,'0');
});
test('partial batches report only observed gaps, unread pages, repeats and unknown positions',()=>{
 const rows=[{page:1,rank:23},{page:1,rank:24},{page:3,rank:27},{page:3,rank:0},{page:3,rank:24,excluded:true,autoDuplicate:true}];
 assert.deepEqual(coverage(rows,3),{range:'23–27',gaps:['25–26'],empty:[2],unknown:1,repeats:1});
});
test('a score inversion needs review and tied points are safe',()=>{
 const rows=checkScoreOrder(['410','410','30','370','0'].map((score,i)=>({rank:i+1,score})));
 assert.deepEqual(rows.map(readableScore),[true,true,false,false,true]);
});
test('different observed ranks cannot silently collapse into one player',()=>{
 const roster=portalRoster([{key:'one',name:'Test user',server:1616,alliance:'NvSP'}]);
 const rows=[1,3].map(rank=>({name:'Test user',rank,score:'500',page:rank}));
 assert.equal(applyAutomaticRosterMatches(rows,[roster]).changed,0);
 assert.ok(rows.every(r=>!r.excluded&&!r.playerKey));
});
test('an OCR fragment or weak medal reading cannot claim a numeric position',()=>{
 const tsv=['level page_num block_num par_num line_num word_num left top width height conf text','5 1 1 1 1 1 50 2 20 10 91 R4','5 1 1 1 2 1 50 12 20 10 36 1','5 1 1 1 3 1 50 22 20 10 90 6'].join('\n').replaceAll(' ','\t');
 const rows=parseLeaderboardTsv(tsv,{width:1000,height:30,bands:[0,10,20].map(top=>({top,bottom:top+10})),strictRanks:true});
 assert.deepEqual(rows.map(r=>r.rank),[0,0,6]);
});

const screen=(time,value,detected=false,sharpness=100)=>({
 time,pixels:new Uint8Array(100).fill(value),detected,sharpness
});
test('recover a missed page between recognized pages and prefer the sharpest pause',()=>{
 const frames=[{time:0},{time:4}];
 const result=recoverScreens([screen(0,10,true),screen(1,12,true),screen(2,70),
  screen(3,72,false,300),screen(4,160,true),screen(5,10)],frames);
 assert.deepEqual(result.frames.map(f=>f.time),[0,3,4]);
 assert.ok(result.recovered);assert.equal(result.limited,false);
});
test('recover unrecognized layouts without repeats or empty frames',()=>{
 const screens=[screen(0,0,false,0),screen(1,50),screen(2,51),screen(3,180),screen(4,50)];
 assert.deepEqual(recoverScreens(screens,[]).frames,[{time:1},{time:3}]);
 assert.deepEqual(recoverScreens([],[]),{frames:[],recovered:false});
 const frame={width:360,height:800,data:new Uint8ClampedArray(360*800*4)};
 const sample=screenSample(frame,0);
 assert.equal(sample.sharpness,0);assert.equal(recoverScreens([sample],[]).frames.length,0);
});
test('a missed row in an otherwise recognized pause is included without flooding normal scrolls',()=>{
 const result=recoverScreens([screen(0,30,true),screen(1,70,true),screen(2,120,true),
  screen(3,121,true),screen(4,175,true)],[{time:0},{time:4}]);
 assert.deepEqual(result.frames.map(f=>f.time),[0,2,4]);
});
test('keep selected evidence at capacity and flag any incomplete coverage',()=>{
 const frames=[{time:0},{time:2}],screens=[screen(0,20,true),screen(1,90),screen(2,180,true)];
 const result=recoverScreens(screens,frames,2);
 assert.ok(result.limited);assert.deepEqual(result.frames,frames);
});
test('an overfull recording still offers 30 previews including both ends',()=>{
 const screens=Array.from({length:100},(_,time)=>({
  time,sharpness:100,pixels:Uint8Array.from({length:100},(_,i)=>(time>>(i%7)&1)*255)
 }));
 for(const frames of [[],screens.map(({time})=>({time}))]){
  const result=recoverScreens(screens,frames);
  assert.ok(result.limited);
  assert.equal(result.frames.length,30);assert.equal(result.frames[0].time,0);
  assert.equal(result.frames.at(-1).time,99);
 }
});

test('a partially recognized screen is retained when multiple rows disappear',()=>{
 const screens=[7,4,7].map((rowCount,i)=>({...screen(i,10+i*60,true),rowCount}));
 const result=recoverScreens(screens,[{time:0},{time:2}]);
 assert.deepEqual(result.frames.map(f=>f.time),[0,1,2]);
});
