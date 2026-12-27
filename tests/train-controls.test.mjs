import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fillPerformanceAwards} from '../train-awards-plan.mjs';
import {awardsPicker,suggestedAwards,recommendationReasons} from '../train-awards-picker.mjs';
import {weekLimits} from '../vs-daily-limits.mjs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const src=read('train-dashboard.js');
const part=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
class Element {
 constructor(tag){this.tag=tag;this.style={};this.children=[];this.dataset={};this.value='';this.classList={add(){},toggle(){}};this.textContent='';this.className='';}
 showModal(){this.open=true}
 close(){this.open=false}
 getBoundingClientRect(){return {left:0,bottom:20}}
 get options(){return this.children}
 get childNodes(){return this.children}
 get text(){return this.textContent+this.children.map(x=>x.text||'').join(' ')}
 append(...args){if(this.tag==='select'&&!this.children.length)this.value=args[0].value;this.children.push(...args)}
 replaceChildren(...args){this.children=args}
 getAttribute(k){return this[k]}
 setAttribute(k,v){this[k]=v}
 addEventListener(k,f){this['on'+k]=f}
 click(){this.onclick?.({target:this,stopPropagation(){},preventDefault(){}})}
 prepend(n){this.children.unshift(n)}
 remove(){this.removed=true}
 get isConnected(){return !this.removed}
 focus(){document.activeElement=this}
 closest(){return this.tag==='button'?this:null}
 find(cls){return this.className.split(' ').includes(cls)?this:this.children.map(x=>x.find?.(cls)).find(Boolean)}
 querySelectorAll(tag){return this.children.filter(x=>x.tag===tag)}
}
const document={createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),documentElement:{lang:'en'}};
globalThis.document=document;
const window={getSelection:()=>null};
const e=(t,label,c)=>Object.assign(new Element(t),{textContent:label||'',className:c||''});
const button=(label,fn,c)=>Object.assign(e('button',label,c),{onclick:fn});
test('History opens assignments without a report request and switches views',async()=>{
 const location={search:''},visualModes=new Map([['pocket','Pocket']]);
 const renderReview=eval('('+read('train-review.mjs').split('export function renderReview')[1].replace(/^/,'function renderReview')+')');
 const visualModeFor=()=> 'pocket';
 let calls=0;
 const root=e('main');
 renderReview(root,{e,button,records:a=>a.append(e('p','Assigned')),loadManifest:()=>{calls++;return {trips:[]}}});
 const tabs=root.find('tr-switch').children;
 assert.equal(tabs[0]['aria-pressed'],'true');assert.equal(calls,0);
 tabs[1].click();tabs[3].click();tabs[0].click();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,1);assert.equal(tabs[0]['aria-pressed'],'true');
});
test('History row toggles, profile click stays independent, date sort and clear work',()=>{
 const trainLabel=()=> 'Awards',departureSlot=r=>r.slot,appendAbsenceFlag=()=>{};
 const history=eval(part(read('train-history.js'),'let nextView','// Request private').replace('export function','function')+';renderTrainHistory');
 const root=e('main');let clicked;
 const rows=['A','B'].map((name,i)=>({name,playerKey:name,date:'2026-12-2'+i,slot:1,reason:'Reason '+name,status:'completed'}));
 history(root,rows,p=>clicked=p.key);
 const line=root.find('th-row'),link=line.find('th-player-link');
 assert.equal(link.text,'B');assert.match(line.text,/Reason B/);
 line.click();assert.equal(root.find('th-detail').hidden,false);
 link.click();line.onclick({target:link});assert.equal(clicked,'B');assert.equal(root.find('th-detail').hidden,false);
 root.find('th-summary').children[2].click();assert.equal(root.find('th-player-link').text,'A');
 const search=root.find('th-search');search.value='Reason B';search.oninput();
 assert.equal(root.find('th-detail').hidden,false);root.find('th-expand').click();assert.equal(root.find('th-detail').hidden,true);
 root.find('th-summary').children[1].click();assert.equal(search.value,'');assert.equal(root.find('th-player-link').text,'A');
});
test('Refresh updates automatic picks only and leaves uncertain seats for review',()=>{
 assert.doesNotMatch(src,/recalculateVs|Recalculate VS award/);
 const refresh=eval('('+part(src,'function refreshRecommendations','function autofillSchedule')+')');
 const row={day:0,slot:1,playerKey:'A',status:'scheduled',selectionSource:'previous-week-vs',reason:'Original',vipPlayerKey:'V'};
 const draft={rows:[row],mode:'win'},data={},context=()=>({week,players}),players=[{key:'A',name:'A',vs:11},{key:'B',name:'B',vs:11}];
 const before=structuredClone(row);assert.match(refresh().note,/Review/);assert.deepEqual(row,before);
 players[1].vs++;row.giftPlayerKey='C';assert.equal(refresh().updated,false);delete row.giftPlayerKey;
 data.published={};assert.equal(refresh().updated,false);delete data.published;
 assert.equal(refresh().updated,true);assert.equal(row.playerKey,'B');assert.equal(row.vipPlayerKey,'V');
 assert.equal(refresh().updated,false);
 row.selectionSource='suggested-award';players[0].vs=30;refresh();assert.equal(row.playerKey,'B');
 delete row.selectionSource;row.reason='Personal';refresh();assert.equal(row.reason,'Personal');
});
test('Clear seat releases only the conductor and gift after confirmation',()=>{
 const select=eval('('+part(src,'const select=(key,reason)=>','  const pickerArgs=').split('const select=')[1].trim().slice(0,-1)+')');
 const row={day:0,slot:1,playerKey:'A',name:'Alice',vipPlayerKey:'V',giftPlayerKey:'B',reason:'Keep',award:'Top VS Score'};
 const draft={mode:'win'},suggestedNotes=new Map(),lookup=()=>null,changed=()=>{},paint=()=>{},root={querySelector:()=>null},label='VS';
 let ok=false;const confirm=()=>ok;
 select('','');assert.equal(row.playerKey,'A');assert.equal(row.reason,'Keep');
 ok=true;select('','');assert.equal(row.playerKey,'');assert.equal(row.giftPlayerKey,undefined);assert.equal(row.vipPlayerKey,'V');assert.equal(row.reason,'');
});
import {setGift} from '../train-gifts.mjs';
import {applyAwardReason} from '../train-awards-picker.mjs';
test('Conserve explains both weeks and selects by key',()=>{
 const scores=(d,v)=>Object.fromEntries(Array.from({length:6},(_,i)=>['2026-12-'+(d+i),v]));
 let selected;
 const row={day:0,slot:1},players=['A','B'].map((key,i)=>({key,name:key,vsDays:scores(21,8e6+i),lastSaveDays:scores(14,73e5+i)}));
 const box=suggestedAwards({week:'2026-12-28',mode:'conserve',players,row,rows:[row],limits:weekLimits(),lastSaveWeek:{week:'2026-12-14',limits:weekLimits()},select:k=>selected=k});
 const pick=box.find('train-candidate');assert.match(pick.text,/Dec 21.*six daily minimums.*Dec 14.*600,000/);assert.match(pick.text,/A.*Last Awards train.*Last Rotation train.*Came closest/);
 assert.equal(pick.find('tl-reason-heading').text,'Why this player?');
 const list=pick.find('tl-reasons');
 assert.equal(list.tag,'ol');
 assert.deepEqual(list.children.map(node=>node.tag),['li','li','li']);
 assert.match(list.children[0].text,/Win \(conserve\)/);
 assert.match(list.children[1].text,/Save Week/);
 assert.match(list.children[2].text,/Came closest/);
 pick.click();assert.equal(selected,'A');
});

test('A runner-up is never described as the winner and a tie is explicit',()=>{
 const leaders=[{donations:800},{donations:700}],row={day:1};
 const why=x=>recommendationReasons({...x,metric:'donations'},row,'win','2026-12-28',leaders).join(' ');
 assert.match(why(leaders[1]),/100 points behind/);
 assert.doesNotMatch(why(leaders[1]),/Highest donation/);
 leaders[1].donations=800;assert.match(why(leaders[1]),/Tied/);
});
test('Standout evidence keeps real event precision, category and date',()=>{
 const x={metric:'meteorite',wins:[{title:'Helping',value:7,unit:'times'}],meteorite:{date:'2026-12-22',rank:3,round:2,score:'1.20M'}};
 assert.match(recommendationReasons(x,{day:2},'win','2026-12-28',[x]).join(' '),/#3.*Round 2.*Dec 22.*1.20M.*Helping winner.*7 times/);
});
test('Choose conductor opens the picker and an assigned seat only opens details',()=>{
 let selectedSeat,editing=false,opened=0;
 const trigger={focus(){},scrollIntoView(){},click(){opened++}};
 const preview={querySelector:()=>trigger,getBoundingClientRect:()=>({top:100})};
 const body={querySelector:q=>q==='.tl-preview'?preview:trigger},trainKey=r=>r.day,paint=()=>{},innerHeight=800;
 const openSeat=eval('('+part(src,'function openSeat','function editVip')+')');
 openSeat({day:2,playerKey:''});assert.equal(opened,1);assert.equal(editing,true);
 openSeat({day:3,playerKey:'B'});assert.equal(selectedSeat,3);assert.equal(opened,1);
});

test('Searching suggested conductors preserves the numbered comparison and selection',()=>{
 globalThis.innerWidth=390;globalThis.innerHeight=844;
 const players=['Anna','Rae'].map((name,i)=>({name,key:name,donations:900-i*100}));
 const row={day:1,slot:1};let key;
 const picker=awardsPicker({label:'Donations',players,row,rows:[row],week:'2026-12-28',mode:'win',select:k=>key=k});
 picker.find('train-awards-trigger').click();
 const search=picker.find('train-picker-head').children[0];search.value='Rae';search.oninput();
 const card=picker.find('tl-recommendation');
 assert.equal(card.tag,'article');assert.equal(card.find('tl-reasons').tag,'ol');
 assert.match(card.text,/100 points behind/);
 card.find('tl-select-action').click();assert.equal(key,'Rae');
});

import {normalizeTrainRows,isGoldenHammer,trainKey,TRAIN_DAYS as days} from '../train-schedule.mjs';
import {awardSuggestion,weekendTurn,weekdayAward} from '../train-awards-plan.mjs';
import {fillRotation} from '../train-rotation.mjs';
import {pointLabel} from '../vs-daily-limits.mjs';
const week='2026-12-28',shift=(w,n)=>new Date(Date.parse(w)+n*86400000).toISOString().slice(0,10);
test('One visible button fills both trains, preserves a gifted booking and skips manual seats',()=>{
 const eligible=eval('('+part(src,'function eligible','export function cooldownInfo')+')');
 const cooldownInfo=eval('('+part(src,'function cooldownInfo','const dateLabel')+')');
 const autofill=eval('('+part(src,'function autofillSchedule','function renderHoldHistory')+')');
 const players=Array.from({length:14},(_,i)=>({key:'p'+i,name:'Player '+i,rank:i<2?'R4':'R3',vs:999-i,donations:800+i}));
 const draft={mode:'win',rows:normalizeTrainRows()},data={cooldownDays:14},context=()=>({week,players,history:[]});
 const booking=draft.rows.find(r=>r.day===3&&r.slot===2);
 Object.assign(booking,{playerKey:'p8',giftPlayerKey:'p10',vipPlayerKey:'p5',reason:'Keep'});
 const busy=false,savingSettings=false,reading=false,body={querySelector:()=>null},paint=()=>{},announce=()=>{};
 let editing=false,selectedSeat,changes=0;
 const changed=()=>changes++;
 assert.match(src,/viewActions.append\(autofill\)/);
 assert.doesNotMatch(src,/Fill empty Awards slots|Fill empty rotation slots|tl-tools/);
 autofill();
 assert.equal(editing,true);assert.equal(changes,1);
 assert.deepEqual(draft.rows.filter(r=>r.slot===1&&r.playerKey).map(r=>r.day),[0,1,5,6]);
 assert.deepEqual(draft.rows.filter(r=>r.slot===2&&r.playerKey).map(r=>r.day),[1,2,3,4,5,6]);
 assert.equal(draft.rows.find(r=>r.day===3&&r.slot===2),booking);
 const snapshot=structuredClone(draft);autofill();assert.deepEqual(draft,snapshot);assert.equal(changes,1);
});
test('Always-visible plan preserves Monday exception and reports the actual six days',()=>{
 const paint=eval('('+part(src,'function paintVsSummary','function paintPlanner')+')');
 const limits=weekLimits(),body=e('div'),previousPlan='conserve',draft={mode:previousPlan},dateLabel=d=>d;
 limits.conserve[0].max=null;
 paint();
 assert.match(body.text,/2026-12-21.*2026-12-26.*Win \(conserve\)/);
 const rows=body.find('train-vs-limits').children;
 assert.deepEqual(rows[1].children.slice(1).map(n=>n.text),Array(6).fill('7.2M'));
 assert.deepEqual(rows[2].children.slice(1).map(n=>n.text),['No cap','30M','30M','30M','No cap','No cap']);
});

test('A cleared Monday does not reserve the top donor during refresh',()=>{
 const refresh=eval('('+part(src,'function refreshRecommendations','function autofillSchedule')+')');
 const draft={rows:normalizeTrainRows(),mode:'win'},data={};
 const donation=draft.rows[2];
 Object.assign(donation,{selectionSource:'previous-week-donations',playerKey:'B'});
 const context=()=>({week,players:[{key:'A',name:'Anna',donations:90,vs:20},{key:'B',name:'Bee',donations:80,vs:15}]});
 refresh();assert.equal(draft.rows[0].playerKey,'');assert.equal(donation.playerKey,'A');
});

test('Close restores focus, ignores repeated opens and leaves the seat alone',()=>{
 const row={day:1,slot:1,playerKey:'A'},players=[{key:'A',name:'A',donations:50}];
 const picker=awardsPicker({label:'Donations',players,row,rows:[row],week,mode:'win',select:()=>assert.fail('unexpected selection')});
 const trigger=picker.find('train-awards-trigger');
 trigger.click();trigger.click();assert.equal(picker.children.length,3);
 const panel=picker.children.at(-1);
 panel.find('train-picker-head').children.at(-1).click();
 assert.ok(panel.removed);assert.equal(panel.open,false);
 assert.equal(document.activeElement,trigger);assert.equal(trigger['aria-expanded'],'false');
 trigger.click();const next=picker.children.at(-1);assert.notEqual(next,panel);
 panel.onclose();assert.ok(next.open);next.oncancel({preventDefault(){}});
 assert.equal(next.open,false);assert.equal(row.playerKey,'A');
});
test('The chosen Standout category orders the whole picker, including fourth and fifth',()=>{
 const players=['Zoe','Yuki','Xena','Wren','Ava'].map((name,i)=>({name,key:name,donations:500-i,vs:i+1}));
 const row={day:2,slot:1};
 const args={label:'Standout',players,row,rows:[row],week,mode:'win',select:()=>{},loadStars:()=>new Promise(()=>{}),suggestionView:'donations'};
 const picker=awardsPicker(args);picker.find('train-awards-trigger').click();
 const cards=picker.find('train-picker-list').children;
 assert.deepEqual(cards.map(n=>n.dataset.key),players.map(p=>p.key));
 assert.match(cards[0].text,/Best match.*Zoe.*500 alliance donation/);
 assert.ok(cards.every(c=>c.find('tl-reasons').tag==='ol'));
});

test('Conserve ties remain visible for manual review and incomplete history has no best badge',()=>{
 const scores=d=>Object.fromEntries(Array.from({length:6},(_,i)=>['2026-12-'+(d+i),7300000]));
 const players=['A','B'].map(key=>({key,name:key,vsDays:scores(21),lastSaveDays:scores(14)}));
 const row={day:0,slot:1},open=()=>{
  const picker=awardsPicker({label:'VS',week,mode:'conserve',players,row,rows:[row],limits:weekLimits(),lastSaveWeek:{week:'2026-12-14',limits:weekLimits()},select:()=>{}});
  picker.find('train-awards-trigger').click();return picker;
 };
 const tied=open();assert.match(tied.text,/closest savers are tied/);
 assert.ok(tied.find('train-picker-list').children.every(card=>card.find('tl-best-match').text==='Tied for first'));
 delete players[1].lastSaveDays;const missing=open();
 assert.match(missing.text,/Missing Save Week scores/);assert.equal(missing.find('tl-best-match'),undefined);
});
