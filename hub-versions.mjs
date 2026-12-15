// GitHub Pages automatically builds main. The original actor is the account
// behind that build, even if somebody else retries it. Git authors can differ.
const repository='raidarqn-lab/1616-transfer-dashboard';
const feed='https://api.github.com/repos/'+repository+'/actions/runs?branch=main&event=dynamic&per_page=30';
const handles=new Map([[1658856,'Sunnyharry'],[329330728,'raidarqn-lab']]);

// Reviewed release copy only. Never render arbitrary Git messages, author
// names, email addresses, branch names, or GitHub profile fields.
const notes=new Map([
 [269,'Share a single PvP lineup without requiring sign-in.'],
 [268,'The PvP planner now builds directly from NovaPVP.'],
 [267,'Added the project credit to page footers.'],
 [266,'Added a second Master while keeping account management owner-only.'],
 [265,'Added a comet animation to the Alliance Hub loading screen.'],
 [264,'Made portal navigation easier to use on mobile.'],
 [263,'Adjusted the VS roster for players who left at the start of the week.'],
 [262,'Clarified Dig Alerts and added a switch for leaders.'],
 [261,'Leaders can edit Discord usernames in player profiles.'],
 [260,'Added Dig Alerts settings and alert history to player profiles.'],
 [259,'Added a practice week for train swaps and assignments.'],
 [258,'Unified the Alliance Hub loading screen.'],
 [257,'Separated train conductor edits from departure swaps.'],
 [256,'Updated rotation skips, exemptions and leadership decisions.'],
 [255,'Separated weekend leadership turns from weekday awards.'],
 [254,'Recovered skipped VS and donation screenshots from recordings.'],
 [253,'Separated weekend leadership rotation from ranks and permissions.'],
 [252,'Locked past absence changes after server reset.'],
 [251,'Published the new HQ and profession minimums in all member languages.'],
 [250,'Limited member Storm results to team assignments.'],
 [249,'Added starter and substitute roles to the Storm feed.'],
 [248,'Added round results for Meteorite and grouped Storm signups.'],
 [247,'Added weekly results to the member leaderboard.'],
 [246,'Paired train suggestion ranks with recorded scores.'],
 [245,'Added Meteorite suggestions and multilingual train exports.'],
 [244,'Added reasons for Alliance Standout awards to the train schedule.'],
 [243,'Train suggestions now fill in editable award reasons.'],
 [242,'Added the latest rotation turn to train suggestions and search.'],
 [241,'Added pages and evidence filters to train suggestions.'],
 [240,'Updated the weekly ledger and enabled VIP edits in both previews.']
]);

// Unreviewed pushes still get a version, change link and a safe topic.
const topics=[
 [/\bdig alerts?\b|discord/i,'Discord'],[/\bpvp\b|nvsp draft|novapvp/i,'PvP Events'],
 [/\btrains?\b|conductor/i,'Train'],[/\bvs\b/i,'VS'],[/\bbount(y|ies)\b/i,'Bounties'],
 [/\bpassport\b|roster|member/i,'Members'],[/\baccess\b|sign.in/i,'Portal access'],
 [/announcement/i,'Announcements'],[/attendance/i,'Attendance'],[/\bsearch\b/i,'Search']
];
function description(subject,pr){
 if(notes.has(pr))return notes.get(pr);
 if(subject.startsWith('Add Alliance Hub portal update history'))return 'Added version history to the Alliance Hub footer.';
 return null;
}

export function publishedUpdates(runs){
 const entries=[],seen=new Set();
 for(const run of runs){
  if(run?.path!=='dynamic/pages/pages-build-deployment'||run.event!=='dynamic'||
     run.head_branch!=='main'||run.conclusion!=='success'||run.status!=='completed')continue;
  const {head_sha:sha,run_number:version,actor,created_at:date}=run;
  if(!/^[0-9a-f]{40}$/.test(sha)||seen.has(sha)||!Number.isSafeInteger(version)||version<1||!Number.isFinite(Date.parse(date)))continue;
  const subject=String(run.head_commit?.message||'').split(/\r?\n/,1)[0];
  const pr=Number(subject.match(/\(#(\d{1,9})\)$/)?.[1]||0);
  // Unknown or renamed accounts get their stable GitHub ID until reviewed.
  const handle=handles.get(actor?.id);
  const account=handle&&handle.toLowerCase()===actor?.login?.toLowerCase()?'@'+handle:
   Number.isSafeInteger(actor?.id)?'GitHub #'+actor.id:null;
  const note=description(subject,pr);
  const title=note||topics.find(([pattern])=>pattern.test(subject))?.[1]||'Alliance Hub';
  entries.push({sha,version,date,account,pr,title,topic:!note});
  seen.add(sha);
 }
 return entries.sort((a,b)=>b.version-a.version);
}

export async function fetchUpdates(request=fetch){
 const response=await request(feed,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('History unavailable');
 const entries=publishedUpdates((await response.json()).workflow_runs);
 if(!entries.length)throw Error('No published versions');
 return entries;
}

export function setupUpdates(root){
 const list=root.querySelector('ol'),more=root.querySelector('button[data-more]');
 const loading=root.querySelector('[data-loading]'),failure=root.querySelector('[data-failure]');
 const badge=root.querySelector('summary code');
 let entries=[],count=0,busy=false,loadedAt=0;
 function render(){
  const format=new Intl.DateTimeFormat(document.documentElement.lang||'en',{
   timeZone:'UTC',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  });
  list.replaceChildren();
  for(const row of entries.slice(0,count)){
   const item=document.createElement('li');
   const version=document.createElement('code');
   version.textContent='v'+row.version;
   const title=document.createElement('strong');
   title.textContent=row.title;
   if(!row.topic){title.lang='en';title.dir='ltr';title.translate=false;}
   const date=document.createElement('time');
   date.dateTime=row.date;date.translate=false;
   date.textContent=format.format(new Date(row.date))+' UTC';
   const actor=document.createElement('bdi');
   actor.translate=false;actor.textContent=row.account||'—';
   const link=document.createElement('a');
   link.href='https://github.com/'+repository+(row.pr?'/pull/'+row.pr+'/files':'/commit/'+row.sha);
   link.target='_blank';link.rel='noopener noreferrer';link.dir='ltr';link.translate=false;
   link.textContent=(row.pr?'#'+row.pr:row.sha.slice(0,7))+' ↗';
   item.append(version,title,actor,date,link);
   list.append(item);
  }
  more.hidden=count>=entries.length;
 }
 async function load(){
  if(busy||Date.now()-loadedAt<300000)return;
  busy=true;loading.hidden=false;failure.hidden=true;
  try{
   entries=await fetchUpdates();
   badge.textContent='v'+entries[0].version;badge.hidden=false;
   count=5;render();loadedAt=Date.now();
  }catch{badge.hidden=true;failure.hidden=false;}
  finally{busy=false;loading.hidden=true;}
 }
 root.addEventListener('toggle',()=>{if(root.open)load();});
 root.querySelector('[data-retry]').onclick=load;
 more.addEventListener('click',()=>{count+=5;render();});
 window.addEventListener('nova-language-change',()=>{if(entries.length)render();});
 if(root.open)load();
}
