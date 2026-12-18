// This public page uses the same renderer as the Hub, with local examples only.
import {openMemberReply} from './member-reply.mjs?v=training-1';

const player={key:'fixture',name:'Mira'},events={},history=[];
function event(mode,date,lane,team,signup){
 const id='event'+history.length,status=lane?'done':'locked';
 const e=events[id]={id,mode,status,date,times:{A:'10:00',B:'20:00'},teams:{A:{start:[],sub:[]},B:{start:[],sub:[]}},noShows:[],registrations:{7:signup}};
 if(lane){e.teams[team][lane].push('7');e.noShows=['7'];}
 history.push({id,status,mode,date,...(lane?{team,lane,presence:'noShow'}:{})});
}
event('canyon','2026-12-17',null,null,'A');
event('canyon','2026-12-10','sub','B',null);
event('canyon','2026-11-05','start','A','A');
event('desert','2026-12-18',null,null,'B');
const fixtures={
 'player-search':{allowed:true,today:'2026-12-17',players:[player]},
 'hub-squad-history':{current:{preferredLanguage:'es'}},
 'nvsp-player':{uid:'7',events:history},
 'nvsp-draft':{players:{7:player},events,settings:{fairness:{banScope:1}}},
 'train-load':{players:[player],trainToday:'2026-12-17',history:[],holdOver:[{playerKey:'fixture',week:'2026-12-14',firstDate:'2026-12-14',date:'2026-12-16',firstScore:15000000,score:17000000}]},
 'train-history':[{date:'2026-12-09',status:'no-show',playerKey:'fixture'}]
};

const storm='In Canyon/Desert Storm, use the button above the lineup board.';
const hold={
 title:'Hold week · Dec 14–17',stats:[['14M','Daily limit'],['2','Days over'],['06:00','Rotation train']],
 sub:'Qualifying VS scores',rows:[['Dec 14','Monday','15,000,000','+1M'],['Dec 16','Wednesday','17,000,000','+3M']],
 note:'Two unexcused days over 14M from Monday to Thursday in the same Hold week move the member to the back for one full rotation. A train booked that week stays theirs. The delay starts at their next regular turn.',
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
const $=s=>document.querySelector(s);
let topic;
function choose(key){
 topic=key;
 const data=scenarios[key],scene=$('#case');
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===key));
 scene.dataset.topic=key;
 scene.classList.remove('run');void scene.offsetWidth;scene.classList.add('run');
 $('#case .mr-event').textContent=data.name;
 for(const k of ['question','title','sub','note','where','reason','verify'])$('#'+k).textContent=data[k];
 $('.stats').innerHTML=data.stats.map(([v,l])=>'<div><b>'+v+'</b><small>'+l+'</small></div>').join('');
 $('#rows').innerHTML=data.rows.map(([d,s,t,r])=>'<div class="row"><b>'+d+'</b><span>'+s+'</span><i>'+t+'</i><strong>'+r+'</strong></div>').join('');
 $('#share').textContent='Copy training link';
 $('#share-url').hidden=true;
 $('#live').href='./alliance-hub.html#'+(['canyon','desert'].includes(key)?'pvp':key);
}

function selectFromLink(){
 const key=location.hash.slice(1);
 choose(Object.hasOwn(scenarios,key)?key:'canyon');
}
for(const button of document.querySelectorAll('[data-mode]')){
 button.onclick=()=>{location.hash=button.dataset.mode;};
}
window.addEventListener('hashchange',selectFromLink);
selectFromLink();

$('#share').onclick=async()=>{
 const link=new URL(location.pathname,location.origin);
 link.hash=topic;
 try{
  await navigator.clipboard.writeText(link.href);
  $('#share').textContent='Link copied';
 }catch{
  const input=$('#share-url');
  input.value=link.href;input.hidden=false;input.select();
 }
};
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
