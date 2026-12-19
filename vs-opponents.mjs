import {mondayOf} from './hub-directory-data.mjs?v=tag-library-1';
import {serverDay} from './member-absences-core.mjs?v=server-utc2-1';
import {vsPopover} from './vs-popover.mjs?v=compact-1';
import {rosterPhotoUrl} from './roster-photo.mjs?v=1';
import {opponentBookmark,opponentLookupUrl} from './vs-roster-bookmark.mjs?v=photos-1';
import {mountThunderstrike} from './vs-thunderstrike.mjs?v=1';
export {opponentBookmark,opponentLookupUrl};
export function opponentRequestError(error,operation){
 const message=String(error?.message||'');
 if(message.includes('selected screenshots')||!message||error?.name==='TimeoutError'||error?.name==='AbortError')return operation==='preview'?'The Hub could not check this roster. Your pasted roster is still here. Retry Review Roster; you do not need to copy it from LWServers again.':'The Hub could not confirm the roster import. Your roster is still here. Check this week’s imported player count before retrying; do not start a new export.';
 return message;
}
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
export function parseOpponentRoster(value,opponent,now=Date.now()){
 if(typeof value!=='string'||value.length>500000)throw Error('Paste an export smaller than 500 KB.');let raw;try{raw=JSON.parse(value);}catch{throw Error('Paste the roster JSON copied from LWServers.');}
 if(raw?.vsRoster!==1||Number(raw.wz)!==Number(opponent.server)||String(raw.alliance).toLowerCase()!==opponent.tag.toLowerCase())throw Error('This roster belongs to another opponent. Check the alliance and server.');
 const at=Date.parse(raw.at);if(!Number.isFinite(at)||at>now+600000||at<now-30*86400000)throw Error('Copy a fresh roster from LWServers.');
 if(!Array.isArray(raw.members)||!raw.members.length||raw.members.length>150)throw Error('Use a full roster of 1–150 players.');const ids=new Set();
 const members=raw.members.map(p=>{if(typeof p.uid!=='string'||!/^\d{1,30}$/.test(p.uid)||ids.has(p.uid)||typeof p.name!=='string'||!p.name.trim()||p.name.length>160)throw Error('The roster needs unique player IDs and names. Copy it again.');ids.add(p.uid);return {uid:p.uid,name:p.name.trim(),...(rosterPhotoUrl(p.avatarUrl)?.startsWith('https:')?{avatarUrl:rosterPhotoUrl(p.avatarUrl)}:{})};});
 return {vsRoster:1,wz:Number(opponent.server),alliance:opponent.tag,at:new Date(at).toISOString(),members};
}
// Snapshots enrich exact player IDs only; the full roster remains authoritative for names and membership.
export function opponentSnapshotUrl(server){
 const n=Number(server);if(!Number.isInteger(n)||n<1||n>999999)throw Error('Invalid opponent server.');
 const start=n<=164?1:165+128*Math.floor((n-165)/128),end=n<=164?164:start+127;
 return `https://lwservers.com/data/snapshots/${start}-${end}/players/${n}.json`;
}
export function enrichOpponentPhotos(roster,snapshot){
 if(!Array.isArray(snapshot))throw Error('Player photos could not be read.');
 const photos=new Map();for(const p of snapshot){const uid=String(p.uid??'');if(photos.has(uid))throw Error('Conflicting player photo IDs.');photos.set(uid,rosterPhotoUrl(p.avatarUrl));}
 return {...roster,members:roster.members.map(p=>{const photo=photos.get(p.uid);return photo?.startsWith('https:')?{...p,avatarUrl:photo}:p;})};
}
export async function refreshOpponentPhotos(roster,fetcher=fetch){
 const response=await fetcher(opponentSnapshotUrl(roster.wz),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Player photos are temporarily unavailable.');
 return enrichOpponentPhotos(roster,await response.json());
}
export async function getWeekOpponent(call,week){const data=await call({action:'hub-content-list',kind:'vs-opponents',week});if(data.error)throw Error(data.error);if(!Array.isArray(data.members))throw Error('Opponent setup is unavailable.');return data;}
export function opponentMatchingRoster(data){if(!data?.opponent||!data.members?.length)return null;return {tag:data.opponent.tag,server:data.opponent.server,retrievedAt:data.retrievedAt,members:data.members.map(p=>({...p,key:p.contactKey||'',sourceUid:p.uid,preferredMatchingName:p.name,matchingNames:[p.contactName,...(p.aliases||[]).map(n=>typeof n==='string'?n:n.name)].filter(Boolean)}))};}
export function waitingForScout(data,week,now=new Date()){
 if(!data?.opponent||data.opponent.server===1616||data.retrievedAt||!Number.isSafeInteger(data.revision))return false;
 const monday=mondayOf(serverDay(now));
 return week===monday||week===new Date(Date.parse(monday)+7*86400000).toISOString().slice(0,10);
}
function rivalryBanner(opponent){
 const stage=el('div');stage.className='vs-rivalry-stage';stage.setAttribute('role','group');stage.setAttribute('aria-label',opponent?'NvSP versus '+opponent.tag:'Loading this week’s opponent…');
 const team=(tag,server,side)=>{const node=el('span');node.className='vs-rivalry-team '+side;node.append(el('strong',tag),el('small',server?'Server '+server:'Loading…'));return node;};

 const versus=el('span','VS');versus.className='vs-rivalry-versus';versus.setAttribute('aria-hidden','true');
 stage.append(team('NvSP','1616','own'),team(opponent?.tag||'…',opponent?.server,'opponent'),versus);return stage;
}
// Searches rebuild the header inside the same results panel. Only animate
// when the matchup changes, including navigation to a different week.
const displayedMatchup=new WeakMap();
export function drawWeekOpponent(root,{week,call,onSaved,onLoaded,strategyPanel,initialOpponent}){
 const box=el('section');box.className='score-opponent';box.setAttribute('aria-label','Weekly VS Opponent');root.append(box);let data,stopThunderstrike=()=>{};
 const workspace=root.parentElement||root;
 const legend=root.querySelector('.vs-rescue');
 function controls(){
  const bar=el('div');bar.className='vs-match-tools';
  if(strategyPanel)bar.append(strategyPanel);
  if(legend)bar.append(legend);
  return bar;
 }
 async function refresh(){
  const initial=initialOpponent;initialOpponent=null;
  // Reserve the real banner and let the plan appear while the opponent loads.
  const pending=rivalryBanner(null),head=controls();
  box.classList.add('has-rivalry');
  box.replaceChildren(head,pending);

  try{
   data=await getWeekOpponent(initial?()=>initial:call,week);
  }catch(e){
   box.classList.remove('has-rivalry');
   const retry=el('button','Retry Opponent Setup');retry.onclick=refresh;
   box.replaceChildren(controls(),el('p',e.message),retry);
   return;
  }
  if(box.isConnected)paint();
 }
 // Recheck only an unfilled, visible week. A delayed read cannot replace a
 // newly saved matchup or interrupt a manual review.
 let stopWaiting=()=>{};
 function watchEmptyWeek(expected){
  let busy=false;
  const visible=()=>box.isConnected&&!document.hidden&&location.hash==='#vs'&&
    !box.closest('[hidden]')&&!document.querySelector('dialog[open]');
  async function check(){
   if(!box.isConnected||!waitingForScout(expected,week))return stop();
   if(busy||!visible())return;
   busy=true;
   try{
    const next=await getWeekOpponent(call,week);
    if(data===expected&&visible()&&next.week===week&&next.revision>expected.revision){
     data=next;paint();onSaved?.();
    }
   }catch{ /* Keep the manual import available during an interrupted read. */ }
   finally{busy=false;}
  }
  const timer=setInterval(check,20000);
  document.addEventListener('visibilitychange',check);
  window.addEventListener('focus',check);
  function stop(){
   clearInterval(timer);
   document.removeEventListener('visibilitychange',check);
   window.removeEventListener('focus',check);
  }
  return stop;
 }
 function paint(){
  stopWaiting();
  const waiting=waitingForScout(data,week);
  if(waiting)stopWaiting=watchEmptyWeek(data);
  stopThunderstrike();box.replaceChildren();box.classList.toggle('has-rivalry',!!data.opponent);
  const head=controls();
  const edit=el('button',data.opponent?'Change Opponent':'Set Opponent');edit.type='button';edit.onclick=()=>editOpponent();box.append(head);
  if(data.opponent){
   const banner=rivalryBanner(data.opponent),matchup=JSON.stringify([week,data.opponent.server,data.opponent.tag]);box.append(banner);
   stopThunderstrike=mountThunderstrike(banner,{animate:matchup!==displayedMatchup.get(workspace)});
   displayedMatchup.set(workspace,matchup);
   const linked=data.members.filter(p=>p.linkState==='linked').length,info=el('p',waiting?'With Nova Scout connected, open the full alliance member list in the game. New player IDs get general contacts.':data.members.length?(linked===data.members.length?data.members.length+' opponent players ready':data.members.length+' players · '+linked+' linked contacts'):'Import the opponent roster to match screenshots.');
   const refresh=el('button',data.members.length?'Refresh Roster':'Import Roster');refresh.type='button';refresh.onclick=()=>importRoster();const foot=el('div'),manage=el('button','Opponent');
   foot.className='vs-tools';manage.className='vs-manage-opponent';manage.title='Opponent';
   if(data.rosterSource==='scout')foot.append(el('strong','Synced by Nova Scout'));
   foot.append(info,edit,refresh);
   head.append(manage,foot);vsPopover(manage,foot,{end:true});
   if(waiting||!data.members.length||linked!==data.members.length){
    const notice=el('div');notice.className='vs-roster-alert';notice.setAttribute('role','status');notice.append(info);
    if(!data.members.length)notice.append(refresh);
    box.append(notice);
   }

  }else {head.append(edit);box.append(el('p','One opponent per week. Previous weeks keep their own setup and roster.'));}
  onLoaded?.(data);
 }

 function modal(title){const d=el('dialog');d.className='opponent-dialog';d.setAttribute('aria-label',title);const header=el('header'),close=el('button','Close');close.type='button';close.onclick=()=>d.close();header.append(el('h2',title),close);d.append(header);d.onclose=()=>d.remove();document.body.append(d);return d;}
 function editOpponent(){const d=modal('Set Weekly VS Opponent'),form=el('form'),fields=el('div');fields.className='opponent-fields';const nameLabel=el('label','Alliance Tag'),name=el('input'),serverLabel=el('label','Server'),server=el('input');name.required=true;name.maxLength=40;name.value=data.opponent?.tag||'';name.placeholder='e.g. ABCD';server.type='number';server.min=1;server.max=999999;server.required=true;server.value=data.opponent?.server||'';nameLabel.append(name);serverLabel.append(server);fields.append(nameLabel,serverLabel);const help=el('p','Week beginning '+week+'. Changing the opponent clears this week’s roster snapshot. Imported scores and older weeks are preserved.'),feedback=el('p'),save=el('button','Save Opponent');save.className='primary';form.append(fields,help,feedback,save);form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{const next=await call({action:'hub-content-save',kind:'vs-opponents',operation:'set',week,revision:data.revision,tag:name.value.trim(),server:Number(server.value)});if(next.error)throw Error(next.error);data=next;paint();d.close();onSaved?.();}catch(e){feedback.textContent=e.message;}finally{save.disabled=false;}};d.append(form);d.showModal();name.focus();}
 function importRoster(){const d=modal('Refresh Opponent Roster'),intro=el('p','One bookmark for every opponent. This week: '+data.opponent.tag+' · Server '+data.opponent.server+'.'),setup=el('details');setup.append(el('summary','One-Time Setup · Reusable Roster Bookmark'));const bookmark=el('a','Alliance Roster → Hub');bookmark.href=opponentBookmark();bookmark.draggable=true;bookmark.onclick=e=>{e.preventDefault();feedback.textContent='Save this bookmark once. It works for every week and alliance.';};const copy=el('button','Copy Bookmark Code');copy.type='button';copy.onclick=async()=>{try{await navigator.clipboard.writeText(bookmark.href);feedback.textContent='Save as Alliance Roster → Hub. If you saved the old opponent-specific bookmark, replace its URL once. Reuse it every week.';}catch{code.hidden=false;code.focus();code.select();}};const code=el('textarea');code.setAttribute('aria-label','Reusable Roster Bookmark Code');code.readOnly=true;code.hidden=true;code.value=bookmark.href;setup.append(el('p','Save once: drag this link to the bookmarks bar, or copy its code into a bookmark’s URL. Replace the older opponent-specific bookmark once; no weekly setup is needed.'),bookmark,copy,code);const source=el('a','1 · Open '+data.opponent.tag+' in LWServers ↗');source.className='opponent-source-link';source.href=opponentLookupUrl(data.opponent);source.target='_blank';source.rel='noopener';const instructions=el('ol');instructions.className='opponent-import-steps';instructions.append(el('li','Open the opponent using the link below. Sign in to LWServers if needed.'),el('li','Click your saved Alliance Roster → Hub bookmark. It searches this week’s server and alliance. Confirm the matching alliance, then choose Copy Roster.'),el('li','Return here, paste the roster and choose Review Roster.'));const label=el('label','3 · Paste Opponent Roster'),input=el('textarea');input.setAttribute('aria-label','Opponent Roster Export');input.spellcheck=false;label.append(input);const preview=el('div');preview.className='opponent-preview';preview.hidden=true;const feedback=el('p');feedback.setAttribute('role','status');const review=el('button','Review Roster'),apply=el('button','Import Roster & Link Contacts');review.type=apply.type='button';apply.className='primary';apply.hidden=true;let prepared;
 review.onclick=async()=>{review.disabled=true;try{prepared=parseOpponentRoster(input.value,data.opponent);let photoWarning='';try{prepared=await refreshOpponentPhotos(prepared);}catch{photoWarning=' Photo refresh was unavailable; saved photos will be kept.';}const result=await call({action:'hub-content-save',kind:'vs-opponents',operation:'preview',week,revision:data.revision,roster:prepared});if(result.error)throw Error(result.error);preview.replaceChildren(el('strong',result.total+' players · '+result.existing+' existing contacts · '+result.newContacts+' new contacts'),el('p','Existing contacts are linked by player ID. Their names, ranks and membership will not be overwritten.'));for(const p of prepared.members)preview.append(el('div',p.name+' · '+p.uid));preview.hidden=false;apply.hidden=false;input.readOnly=true;review.hidden=true;feedback.textContent='Check the roster, then import. Any missing contacts will be created for these player IDs.'+photoWarning;}catch(e){feedback.textContent=opponentRequestError(e,'preview');}finally{review.disabled=false;}};
 apply.onclick=async()=>{apply.disabled=true;try{const next=await call({action:'hub-content-save',kind:'vs-opponents',operation:'import',week,revision:data.revision,roster:prepared,createMissing:true});if(next.error)throw Error(next.error);data=next;paint();d.close();onSaved?.();}catch(e){feedback.textContent=opponentRequestError(e,'import');}finally{apply.disabled=false;}};d.append(intro,instructions,source,setup,label,preview,feedback,review,apply);d.showModal();}
 refresh();return box;
}
