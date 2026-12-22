import {initialAccess} from './hub-entry.mjs?v=remember-1';
import {openMemberReply} from './member-reply.mjs?v=dated-1';

const player={key:'fixture',name:'Mira'},events={},history=[];
function event(mode,date,lane,team,signup,presence='noShow'){
 const id='event'+history.length,status=lane?'done':'locked';
 const e=events[id]={id,mode,status,date,times:{A:'10:00',B:'20:00'},teams:{A:{start:[],sub:[]},B:{start:[],sub:[]}},noShows:[],registrations:{7:signup}};
 if(lane){e.teams[team][lane].push('7');e[presence==='attended'?'attended':'noShows']=['7'];}
 history.push({id,status,mode,date,...(lane?{team,lane,presence}:{})});
}
event('canyon','2026-12-17',null,null,'A');
event('canyon','2026-12-10','sub','B',null);
event('canyon','2026-11-05','start','A','A');
for(const date of ['2026-11-12','2026-11-19','2026-12-03'])event('canyon',date,'start','A','A','attended');
event('desert','2026-12-18',null,null,'B');
const fixtures={
 'player-search':{allowed:true,today:'2026-12-17',players:[player]},
 'hub-squad-history':{current:{preferredLanguage:'es'}},
 'nvsp-player':{uid:'7',events:history},
 'nvsp-draft':{players:{7:player},events,settings:{fairness:{banScope:1}}},
 'train-load':{players:[player],trainToday:'2026-12-24',history:[],holdOver:[{playerKey:'fixture',week:'2026-12-21',firstDate:'2026-12-21',date:'2026-12-23',firstScore:16000000,score:17000000}]},
 'train-history':[{date:'2026-12-09',status:'no-show',playerKey:'fixture'}]
};

const storm='Above the lineup board, check the Storm selector and choose Member reply.';
const hold={
 title:'Hold week · Dec 21–24',stats:[['15M','Daily limit'],['2','Days over'],['06:00','Rotation train']],
 sub:'Qualifying VS scores',rows:[['Dec 21','Monday','16,000,000','+1M'],['Dec 23','Wednesday','17,000,000','+2M']],
 note:'Two unexcused days over 15M from Monday to Thursday in the same Hold week move the member to the back for one full rotation. A train booked that week stays theirs. The delay starts at their next regular turn.',
 reason:'Check VS rotation delay',verify:'Verify both dates and scores. For the rule alone, choose Hold week limit.'};
const scenarios={
 canyon:{name:'Canyon Storm',question:'“I signed up for Team A. Why am I sitting out?”',title:'Dec 17 · Registration',
 stats:[['Team A','Signed up'],['2','No-shows'],['14 days','Suspension']],
 sub:'Missed lineups',rows:[['Dec 10','Signed up A/B','Team B','Substitute'],['Nov 05','Signed up A','Team A','Starter']],
 note:'Mira missed her Dec 10 spot, so the 14-day suspension applies on Dec 17. Ask members to tell an R4 before places are confirmed so someone else can play.',
 where:storm,reason:'Choose No-show suspension',verify:'Select Dec 17 · A. Check the Dec 10 substitute spot on Team B. Use History if you only need the past record.'},
 desert:{name:'Desert Storm',question:'“I signed up for Team B. Did I miss a game?”',title:'Dec 18 · Registration',
 stats:[['Team B','Signed up'],['0','No-shows'],['30','Places per team']],
 sub:'Team B · example lineup',rows:[['20','Starter spots','20 / 20','Full'],['10','Substitute spots','10 / 10','Full']],
 note:'In this example the R4 confirmed that both lists were full. After fixed places, Mira gets priority at her next sign-up. A spot is still not guaranteed.',
 where:storm,reason:'Choose No space',verify:'Select Dec 18 · B only after checking the lineup was full. An empty assignment alone doesn’t tell you why.'},
 trains:{...hold,name:'Trains',question:'“Why did my turn move back?”',where:'In Trains, use Member reply. In Rotation queue, use the button beside a flagged player to skip the search.',verify:'Match both scores to the Hold week. Choose Rotation queue to explain the general rule.'},
 vs:{...hold,name:'VS',question:'“Does my VS score affect the train?”',where:'In VS, open More and choose Member reply.'}};

// Mounted only by the signed-in Hub. A shadow root keeps the training layout
// independent of the underlying profile, tutorial, or live reply dialog.
export async function openPractice(initial){
 const access=await initialAccess;
 if(!access?.role||access.allowed===false||document.querySelector('.mr-training'))return;
 const dialog=document.createElement('dialog');
 dialog.className='mr-training';
 dialog.translate=false;dialog.lang='en';dialog.dir='ltr';
 dialog.setAttribute('aria-label','Member reply training');
 const host=document.createElement('div');
 const root=host.attachShadow({mode:'open'});
 dialog.append(host);
 const $=selector=>root.querySelector(selector);
 root.innerHTML=`<main id="guide">
<header id="brand"><span><i id="insignia"></i><b>NvSP</b><em>R4 training</em></span><span><span class="chip">Fictional records</span>
<button id="lesson-theme" class="hub-theme-toggle" type="button" role="switch" aria-checked="false" aria-label="Dark mode"><span data-theme-label>Light</span></button><button id="exit" type="button">Close</button></span></header>
<nav aria-label="Choose a practice event"><button data-mode="canyon">Canyon Storm</button><button data-mode="desert">Desert Storm</button><button data-mode="trains">Trains</button><button data-mode="vs">VS</button></nav>

<section id="case" aria-live="polite">
<header class="mr-scene"><div class="label">Member reply &nbsp; / &nbsp; Mira</div><h1 class="mr-event"></h1><p id="question"></p></header>
<div class="layout"><section class="board"><div class="chapter"><h2 id="title"></h2><span>Español + English</span></div>
<div class="stats"></div><div class="label" id="sub"></div><div id="rows"></div><p id="note"></p></section>
<section class="instructions"><ol>
<li><b>Open Member reply</b><span id="where"></span></li>
<li><b>Find Mira</b>Search her name and check her language, Español. Opening Member reply from a player profile skips the search.</li>
<li><b id="reason"></b><span id="verify"></span></li>
<li><b>Check both versions</b>Copy her Spanish message for a private chat, or download one PNG with both languages.</li>
</ol>
<div class="go"><button id="practice">Try it as R4</button><button id="sample">See the reply</button></div>
</section></div></section>
<footer>Practice only · Mira’s records are fictional. Nothing is sent to a member.</footer>
 </main>`;
 const theme=$('#lesson-theme');
 function syncTheme(){
  const mode=document.documentElement.dataset.hubTheme;
  $('#guide').dataset.hubTheme=mode;
  theme.setAttribute('aria-checked',String(mode==='dark'));
  theme.querySelector('span').textContent=mode==='dark'?'Dark':'Light';
 }
 theme.onclick=()=>document.getElementById('hub-theme-toggle').click();
 $('#exit').onclick=()=>dialog.close();
 const styles=['./member-reply.css?v=reply-entry-1','./hub-reply-practice.css?v=1'];
 document.body.append(dialog);
 try{
  await Promise.all(styles.map(href=>new Promise((resolve,reject)=>{
   const link=document.createElement('link');
   link.rel='stylesheet';link.href=href;link.onload=resolve;link.onerror=reject;root.append(link);
  })));
 }catch(error){dialog.remove();throw error;}
 syncTheme();
 window.addEventListener('nova-theme-change',syncTheme);
 dialog.onclose=()=>{window.removeEventListener('nova-theme-change',syncTheme);dialog.remove();};
 let topic;
 function choose(key){
  topic=key;
  const data=scenarios[key],scene=$('#case');
  root.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===key));
  scene.dataset.topic=key;
  scene.classList.remove('run');void scene.offsetWidth;scene.classList.add('run');
  $('#case .mr-event').textContent=data.name;
  for(const k of ['question','title','sub','note','where','reason','verify'])$('#'+k).textContent=data[k];
  $('.stats').innerHTML=data.stats.map(([v,l])=>'<div><b>'+v+'</b><small>'+l+'</small></div>').join('');
  $('#rows').innerHTML=data.rows.map(([d,s,t,r])=>'<div class="row"><b>'+d+'</b><span>'+s+'</span><i>'+t+'</i><strong>'+r+'</strong></div>').join('');
 }
 for(const button of root.querySelectorAll('[data-mode]')){
  button.onclick=()=>choose(button.dataset.mode);
 }
 choose(Object.hasOwn(scenarios,initial)?initial:'canyon');
 const examples={canyon:'absence',desert:'space',trains:'hold',vs:'hold'};
 function practice(sample){
  openMemberReply(async q=>fixtures[q.kind||q.action],topic,sample?player.key:undefined,{
   example:sample?examples[topic]:undefined,
   hint(key,reason){
    if(!reason)return 'Find Mira and select her name to open the record.';
    if(reason===examples[key])return 'Check the dates, read both versions, then try Copy message or Download PNG.';
    return scenarios[key].reason+'. '+scenarios[key].verify;
   }
  });
 }
 $('#practice').onclick=()=>practice(false);
 $('#sample').onclick=()=>practice(true);
 dialog.showModal();
}
