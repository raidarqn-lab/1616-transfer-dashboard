import {departureTime} from '../train-departures.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fillPerformanceAwards} from '../train-awards-plan.mjs';
import {suggestedAwards,recommendationReasons} from '../train-awards-picker.mjs';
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
 querySelector(){return null}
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
 const select=eval('('+part(src,'const select=(key,reason)=>','  if(row.slot===1&&row.day>=5){').split('const select=')[1].trim().slice(0,-1)+')');
 const body=e('div'),shortlistStates=new Map();const row={day:0,slot:1,playerKey:'A',name:'Alice',vipPlayerKey:'V',giftPlayerKey:'B',reason:'Keep',award:'Top VS Score'};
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
test('Choosing an empty seat opens the inline editor without clicking a popup',()=>{
 let selectedSeat,editing=false,opened=0;
 const trigger={focus(){},scrollIntoView(){},click(){opened++}};
 const preview={querySelector:()=>trigger,getBoundingClientRect:()=>({top:100})};
 const body={querySelector:q=>q==='.tl-preview'?preview:trigger},trainKey=r=>r.day,paint=()=>{},innerHeight=800;
 const openSeat=eval('('+part(src,'function openSeat','function editVip')+')');
 openSeat({day:2,playerKey:''});assert.equal(opened,0);assert.equal(editing,true);
 openSeat({day:3,playerKey:'B'});assert.equal(selectedSeat,3);assert.equal(opened,0);
});

test('Searching suggested conductors preserves the numbered comparison and selection',()=>{
 globalThis.innerWidth=390;globalThis.innerHeight=844;
 const players=['Anna','Rae'].map((name,i)=>({name,key:name,donations:900-i*100}));
 const row={day:1,slot:1};let key;
 const picker=suggestedAwards({label:'Donations',players,row,rows:[row],week:'2026-12-28',mode:'win',select:k=>key=k});
 
 const search=picker.find('tl-roster-search');search.value='Rae';search.oninput();
 const card=picker.find('tl-recommendation');
 assert.equal(card.tag,'article');assert.equal(card.find('tl-reasons').tag,'ol');
 assert.match(card.text,/100 points behind/);
 card.find('tl-select-action').click();assert.equal(key,'Rae');
});

import {normalizeTrainRows,isGoldenHammer,trainKey,TRAIN_DAYS as days} from '../train-schedule.mjs';
import {awardSuggestion,weekendTurn,weekdayAward,weekendSwap} from '../train-awards-plan.mjs';
import {fillRotation} from '../train-rotation.mjs';
import {pointLabel} from '../vs-daily-limits.mjs';
const week='2026-12-28',shift=(w,n)=>new Date(Date.parse(w)+n*86400000).toISOString().slice(0,10);
test('One visible button fills both trains, preserves a gifted booking and skips manual seats',()=>{
 const eligible=eval('('+part(src,'function eligible','export function cooldownInfo')+')');
 const cooldownInfo=eval('('+part(src,'function cooldownInfo','const dateLabel')+')');
 const autofill=eval('('+part(src,'function autofillSchedule','function renderHoldHistory')+')');
 const players=Array.from({length:14},(_,i)=>({key:'p'+i,name:'Player '+i,rank:i<3?'R4':'R3',vs:999-i,donations:800+i}));
 const holdOver=[];
 const draft={mode:'win',rows:normalizeTrainRows()},data={cooldownDays:14,adjacentAwards:[]},context=()=>({week,players,history:[],holdOver,adjacentAwards:data.adjacentAwards});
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
 // Block the top VS scorer, donor, and one weekend leader, then refill empty seats.
 draft.rows=normalizeTrainRows();
 holdOver.push(...['p0','p13'].map(playerKey=>({...breach,playerKey})));
 autofill();
 assert.ok(draft.rows.filter(r=>r.slot===1).every(r=>!['p0','p13'].includes(r.playerKey)));
 assert.equal(draft.rows.filter(r=>r.slot===1&&r.day>=5&&r.playerKey).length,1);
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

test('Day and train controls follow departures and retain the edited record',()=>{
 const phone=eval('('+part(src,'function phoneNavigator','function updateCaption')+')');
 const rows=normalizeTrainRows(),dateLabel=d=>d,body={querySelector:()=>null};
 const departureDay=r=>r.day,departureSlot=r=>r.slot,byDeparture=(a,b)=>a.slot-b.slot;
 const conductorName=r=>r.name;
 let selectedSeat='0-1',nav;
 const paint=()=>nav=phone(rows,rows.find(r=>trainKey(r)===selectedSeat));
 rows[0].reason='Keep my note';paint();
 assert.equal(nav.find('tl-phone-days').children.length,7);
 nav.find('tl-phone-days').children[4].click();assert.equal(selectedSeat,'4-1');
 nav.find('tl-phone-trains').children[1].click();assert.equal(selectedSeat,'4-2');
 nav.find('tl-phone-days').children[0].click();assert.equal(selectedSeat,'0-2');
 nav.find('tl-phone-trains').children[0].click();assert.equal(selectedSeat,'0-1');
 assert.equal(rows[0].reason,'Keep my note');
 assert.doesNotMatch(src,/train-awards-trigger|train-awards-menu/);
});

test('The chosen Standout category orders the whole picker, including fourth and fifth',async()=>{
 const players=['Zoe','Yuki','Xena','Wren','Ava'].map((name,i)=>({name,key:name,donations:500-i,vs:i+1}));
 const row={day:2,slot:1};
 const args={label:'Standout',players,row,rows:[row],week,mode:'win',select:()=>{},loadStars:async()=>null,suggestionView:'donations'};
 const picker=suggestedAwards(args);
 await Promise.resolve();const cards=picker.find('tl-suggestion-list').children;
 assert.deepEqual(cards.map(n=>n.dataset.key),players.slice(0,3).map(p=>p.key));
 picker.querySelector=()=>null;picker.scrollIntoView=()=>{};picker.find('tl-suggestion-pages').children.at(-1).click();
 assert.deepEqual(picker.find('tl-suggestion-list').children.map(n=>n.dataset.key),['Wren','Ava']);
 assert.match(cards[0].text,/Best match.*Zoe.*500 alliance donation/);
 assert.ok(cards.every(c=>c.find('tl-reasons').tag==='ol'));
});

test('Conserve ties remain visible for manual review and incomplete history has no best badge',()=>{
 const scores=d=>Object.fromEntries(Array.from({length:6},(_,i)=>['2026-12-'+(d+i),7300000]));
 const players=['A','B'].map(key=>({key,name:key,vsDays:scores(21),lastSaveDays:scores(14)}));
 const row={day:0,slot:1},open=()=>{
  const picker=suggestedAwards({label:'VS',week,mode:'conserve',players,row,rows:[row],limits:weekLimits(),lastSaveWeek:{week:'2026-12-14',limits:weekLimits()},select:()=>{}});
  return picker;
 };
 const tied=open();assert.match(tied.text,/closest savers are tied/);
 assert.ok(tied.find('tl-suggestion-list').children.every(card=>card.find('tl-best-match').text==='Tied for first'));
 delete players[1].lastSaveDays;const missing=open();
 assert.match(missing.text,/Missing Save Week scores/);assert.equal(missing.find('tl-best-match'),undefined);
});

test('Roster search keeps cooldown restrictions',()=>{
 const row={day:1,slot:1},players=[{name:'Ada',key:'A',donations:500},{name:'Bee',key:'B',donations:400}];
 const box=suggestedAwards({week,mode:'win',players,row,rows:[row],history:[{playerKey:'A',slot:1,date:'2026-12-23',status:'completed'}],select:()=>assert.fail()});
 const input=box.find('tl-roster-search');input.value='Ada';input.oninput();
 assert.equal(box.find('train-candidate').disabled,true);
});
test('Returning to Standout ignores an older results request',async()=>{
 const state={view:'donations',offset:0,query:''},row={day:2,slot:1};
 const args={week,mode:'win',players:[{name:'Ada',key:'A',donations:500}],row,rows:[row],state,select:()=>assert.fail()};
 let resolve;
 const old=suggestedAwards({...args,loadStars:()=>new Promise(r=>resolve=r)});
 const fresh=suggestedAwards({...args,loadStars:async()=>null});
 await Promise.resolve();resolve(null);await Promise.resolve();
 assert.equal(old.find('tl-suggestion-list').children.length,0);
 assert.equal(fresh.find('tl-suggestion-list').children[0].dataset.key,'A');
});

import {qualifiedHold} from '../train-rotation.mjs';
import {candidates,rankSuggestions} from '../train-awards-picker.mjs';
const breach={playerKey:'A',week:'2026-12-21',firstDate:'2026-12-22',date:'2026-12-23',
 firstScore:53000000,score:42000000,firstMax:30000000,max:30000000,active:true};
const roster=['A','B','C'].map((key,i)=>({key,name:key+' leader',leadershipRotation:true,donations:500-i,vs:800-i,lastTrain:'2026-11-01'}));
test('Two confirmed overages exclude all automatic Awards for exactly the next week',()=>{
 const ctx={players:roster,week,mode:'win',holdOver:[breach],ceremony:{wins:new Map([['A',[{title:'Star'}]]]),meteorite:new Map([['A',{rank:1}]])}};
 for(let day=0;day<7;day++){
  const row={day,slot:1},args={...ctx,row,rows:[row]},items=candidates(args);
  for(const view of ['suggested','stars','meteorite','vs','donations','wait']){
   assert.ok(!rankSuggestions(items,args,view).some(x=>x.player.key==='A'),day+' '+view);
  }
  assert.notEqual(awardSuggestion(roster,day,ctx).player?.key,'A');
 }
 const rows=[{day:0,slot:1},{day:1,slot:1}];
 assert.deepEqual(fillPerformanceAwards(rows,ctx).rows.map(x=>x.playerKey),['B','C']);
 const booking={...rows[1],playerKey:'A',reason:'Kept',vipPlayerKey:'B',giftPlayerKey:'C'};
 assert.deepEqual(fillPerformanceAwards([booking],ctx).rows[0],booking);
 assert.equal(awardSuggestion(roster,1,{...ctx,week:'2027-01-04'}).player.key,'A');
 for(const change of [{firstDate:breach.date},{active:false},{firstMax:null},{score:30000000},{mode:'win'}]){
  const holdOver=[{...breach,...change}].filter(qualifiedHold);
  assert.equal(awardSuggestion(roster,1,{...ctx,holdOver}).player.key,'A');
 }
});
test('Search requires a manual decision, keeps the warning private and preserves Monday qualification',()=>{
 const row={day:1,slot:1},selected=[],args={week,mode:'conserve',row,rows:[row],players:roster,holdOver:[breach],select:(...v)=>selected.push(v)};
 const search=()=>{
  const box=suggestedAwards(args),input=box.find('tl-roster-search');
  input.value='A leader';input.oninput();return box.find('train-candidate');
 };
 const card=search();assert.match(card.text,/two unprotected days/);
 const prev=globalThis.confirm;
 try{
  globalThis.confirm=()=>false;card.click();assert.equal(selected.length,0);
  globalThis.confirm=()=>true;card.click();assert.deepEqual(selected,[['A','']]);
  row.day=0;assert.equal(search().disabled,true);
 }finally{globalThis.confirm=prev;}
});

import {leadershipRoster} from '../train-settings.mjs';
test('Weekend shortlist and autofill swap Saturdays only, then restore the other half next week',()=>{
 const eligible=eval('('+part(src,'function eligible','export function cooldownInfo')+')');
 const cooldownInfo=eval('('+part(src,'function cooldownInfo','const dateLabel')+')');
 const autofill=eval('('+part(src,'function autofillSchedule','function renderHoldHistory')+')');
 const order=Array.from({length:16},(_,i)=>'L'+String(i).padStart(2,'0'));
 const roster=order.map(key=>({key,name:key,rank:'R4'}));
 // With this approved order, L15/L00 are up this weekend and L01/L02 the next.
 let week='2026-12-28',players=leadershipRoster(roster,{},order,week);
 const draft={mode:'manual',rows:normalizeTrainRows([{day:0,slot:1,playerKey:'L15',vipPlayerKey:'L01'}])};
 const data={cooldownDays:14,adjacentAwards:[]};
 const context=()=>({week,players,history:[],holdOver:[],adjacentAwards:data.adjacentAwards});
 const busy=false,savingSettings=false,reading=false,body={querySelector:()=>null},paint=()=>{},announce=()=>{};
 let editing=false,selectedSeat,changes=0,chosen='';
 const changed=()=>changes++;
 const seat=day=>draft.rows.find(r=>r.day===day&&r.slot===1);
 const picker=day=>{
  const row=seat(day),names=players,options=names.slice(),card=e('div');
  eval(part(src,'  if(row.slot===1&&row.day>=5){','  const pickerArgs='));
  return suggestedAwards({...context(),players:options,row,rows:draft.rows,mode:draft.mode,select:key=>chosen=key});
 };
 const saturday=picker(5),input=saturday.find('tl-roster-search');
 input.value='L15';input.oninput();
 assert.equal(saturday.find('train-candidate').disabled,true,'the Monday winner cannot be booked again');
 input.value='';input.oninput();
 saturday.find('tl-select-action').click();
 assert.equal(chosen,'L01','the next Saturday conductor is first, not this Sunday’s');
 autofill();
 assert.deepEqual([seat(0).playerKey,seat(0).vipPlayerKey,seat(5).playerKey,seat(6).playerKey],['L15','L01','L01','L00']);
 const dice=picker(3),search=dice.find('tl-roster-search');
 search.value='L01';search.oninput();assert.equal(dice.find('train-candidate').disabled,true);
 autofill();assert.equal(changes,1);
 data.adjacentAwards=draft.rows.filter(r=>r.slot===1&&r.playerKey).map(({day,playerKey})=>({week,day,playerKey,published:true}));
 week=shift(week,7);
 players=leadershipRoster(roster,{},order,week);
 draft.rows=normalizeTrainRows();
 picker(5).find('tl-select-action').click();assert.equal(chosen,'L15');
 autofill();assert.deepEqual([seat(5).playerKey,seat(6).playerKey],['L15','L02']);
 week=shift(week,-7);
 players=leadershipRoster(roster,{},order,week);
 draft.rows=normalizeTrainRows([{day:0,slot:1,playerKey:'L15'}]);
 data.adjacentAwards=[{week:shift(week,7),day:5,playerKey:'L01',published:true}];
 autofill();
 assert.equal(seat(5).playerKey,'','an already published next Saturday needs review');
 assert.equal(seat(6).playerKey,'L00','Sunday remains unchanged');
});

import {editDepartures} from '../train-departures.mjs';
import {trainLabel} from '../train-schedule.mjs';
test('edit clocks, resolve a collision, swap, undo, reset and recover from a failed publish',async()=>{
 const week='2026-12-28',rows=normalizeTrainRows([{day:0,slot:1,playerKey:'a',name:'Alpha'},{day:0,slot:2,playerKey:'b',name:'Beta'},{day:1,slot:1,status:'completed'}]);
 const before=structuredClone(rows),calls=[];
 const make=(...args)=>{
  const n=e(...args);n.classList.remove=()=>{};
  n.close=()=>{n.open=false;n.onclose?.();};
  if(n.tag==='input'){n.validity={valid:true};n.reportValidity=()=>true;}
  return n;
 };
 const previous=document.body;
 try{
  document.body=make('body');
  editDepartures({rows,week,today:week,players:[],e:make,button:(...args)=>Object.assign(button(...args),{addEventListener(){}}),trainLabel,canRetime:true,save:async(order,times)=>{
   calls.push({order,times});if(calls.length===1)throw Error('Try again');
  }});
  const board=document.body.children[0],cells=board.find('td-grid').children.filter(n=>n.className==='td-stop');
  const [undo,submit]=board.children.at(-1).children;
  assert.equal(cells.length,14);assert.equal(cells[2].children[0].disabled,true);
  const set=(index,value)=>{
   const clock=cells[index].children[0];clock.click();
   const panel=document.body.children.at(-1),input=panel.querySelectorAll('label')[0].children[0];
   const [reset,apply]=panel.children.at(-1).children;
   if(value){input.value=value;input.oninput();apply.click();}
   else reset.click();
   assert.equal(document.activeElement,clock);
  };
  set(0,'06:00');assert.equal(submit.disabled,true);
  set(0,'01:37');assert.equal(submit.disabled,false);
  cells[0].children[1].onclick();cells[1].children[1].onclick();
  assert.match(cells[0].children[0]['aria-label'],/01:37.*Beta/);
  undo.click();assert.match(cells[0].children[0]['aria-label'],/01:37.*Alpha/);
  set(0);assert.equal(submit.disabled,true);
  undo.click();await submit.onclick();assert.ok(board.open);assert.equal(submit.disabled,false);
  await submit.onclick();assert.equal(board.open,false);assert.deepEqual(calls[0],calls[1]);
  assert.deepEqual(calls[1].times.slice(0,4),['01:37','06:00','00:00','06:00']);
  assert.deepEqual(calls[1].order,rows.map((_,i)=>i));
  assert.deepEqual(rows,before);
 }finally{document.body=previous;}
});

test('search cannot bypass an Awards restriction, including dice winner selection',()=>{
 const players=['Anna','Rae'].map((name,i)=>({name,key:name,donations:900-i*100}));
 for(const day of [1,3]){
  const row={day,slot:1};let key;
  const picker=suggestedAwards({label:'Awards',players,row,rows:[row],week,mode:'win',select:k=>key=k,
   awardBans:[{playerKey:'Anna',start:week,end:shift(week,14)}]});
  const search=picker.find('tl-roster-search');search.value='Anna';search.oninput();
  const card=picker.find('train-candidate');
  assert.equal(card.disabled,true);assert.equal(card.onclick,null);
  assert.match(card.text,/Ineligible for this Awards Train/);
  card.click();assert.equal(key,undefined);
  search.value='Rae';search.oninput();
  (picker.find('tl-select-action')||picker.find('train-candidate')).click();assert.equal(key,'Rae');
 }
});
