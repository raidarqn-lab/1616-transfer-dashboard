import {paintStatus,syncStatus,statusLabel} from './player-status.mjs?v=1';
import {canLeaveRecord} from './player-record-ui.mjs?v=1';
import {matchingCopy,displayCopy} from './player-photos.mjs?v=1';
// An account can span several people. The server issues a separate profile ID
// for every confirmed handoff and returns only non-sensitive profile facts.
const tr=s=>window.NovaHubI18n?.t(s)||s;
function el(tag,text,cls){
 const n=document.createElement(tag);
 if(text)n.textContent=tr(text);
 if(cls)n.className=cls;
 return n;
}
function literal(value,tag='span'){
 const n=el(tag);n.translate=false;n.dir='auto';n.textContent=value;return n;
}
function button(label,fn){
 const b=el('button',label);b.type='button';b.onclick=fn;return b;
}
const labels={
 same:'Same user with new name',passed:'RETIRED FROM GAME & PASSED ACCOUNT',
 stale:'RETIRED FROM GAME (ACCOUNT STALE)',deleted:'RETIRED FROM GAME & DELETED',
 sold:'Retired – Sold account',sold_passed:'Retired – Sold account',quit:'RETIRED FROM GAME',returned:'Returned to game'
};
const choice=k=>k==='passed'?'New user with different name':k==='sold_passed'?'Sold to a new owner':k==='same'?labels.same:statusLabel(k);
const stamp=v=>v&&Number.isFinite(Date.parse(v))?new Date(Date.parse(v)-(v.length>10?7200000:0)).toLocaleDateString(document.documentElement.lang||'en',{dateStyle:'medium',timeZone:'UTC'}):'';
const read=(call,args)=>call({action:'hub-content-list',kind:'account-ownership',...args});
function byline(a,b){
 const n=el('div',null,'owner-names');n.append(literal(a,'strong'));
 if(b)n.append(' → ',literal(b,'strong'));
 return n;
}
function facts(host,values){
 const dl=el('dl');
 for(const [title,value] of values){
  if(!value)continue;
  const div=el('div');div.append(el('dt',title),literal(value,'dd'));dl.append(div);
 }
 if(dl.childElementCount)host.append(dl);
}
function ownerPicture(line,photos,name,until){
 if(!photos)return;
 photos.then(rows=>{
  const src=matchingCopy(rows,name,until);
  if(!src||!line.isConnected)return;
  const node=el('span',null,'owner-picture');line.prepend(node);displayCopy(node,src);
 });
}
function formerProfile(row,history,photos){
 const details=el('details',null,'owner-profile'),title=el('summary','Former owner profile');
 details.id='former-'+row.owner;
 ownerPicture(title,photos,row.name,row.seen||row.recorded);title.append(' · ',literal(row.name));const mark=el('strong',labels[row.decision],'former-stamp');details.append(title,mark);
 const s=row.snapshot||{},names=[...new Set(history.filter(x=>x.owner===row.owner).map(x=>x.name))];
 facts(details,[['Previous in-game names',names.join(' · ')],['Server',s.server],['Alliance',s.alliance],
  ['HQ',s.hq],['Power',s.power],['Kills',s.kills],['Profession',s.profession],
  ['Last updated',stamp(s.asOf)],['Name change',stamp(row.seen)],['Recorded',stamp(row.recorded)]]);
 return details;
}
const handoff=k=>k==='passed'||k==='sold_passed';
function timeline(box,d,photos){
 const events=[],unknown=[];
 for(const row of d.moves||[]){
  if(!row.observed){unknown.push(row);continue;}
  const node=el('li',null,'player-event');
  node.dataset.kind='alliance';
  const from=row.source==='Scout'?'Nova Scout':row.source;
  const meta=el('div',null,'event-meta');
  meta.append(el('span',row.before?'Move first observed':'Alliance first observed'),literal(stamp(row.observed),'time'));
  const detail=el('div',null,'event-source');
  detail.append(el('span',from));if(row.server)detail.append(literal('#'+row.server));
  node.append(meta,byline(row.before||row.after,row.before?row.after:null),detail);
  events.push({at:row.observed,node});
 }
 for(const row of d.history||[]){
  const node=el('li',null,'player-event'),meta=el('div',null,'event-meta');
  node.dataset.kind='ownership';
  meta.append(el('span','Recorded'),literal(stamp(row.recorded),'time'));
  node.append(meta,byline(row.name,row.next),el('strong',handoff(row.decision)?'Account transferred':labels[row.decision]));
  if(handoff(row.decision))node.append(formerProfile(row,d.history,photos));
  else if(row.seen)facts(node,[['Name change',stamp(row.seen)]]);
  events.push({at:row.recorded,node});
 }
 const track=el('section',null,'owner-card history-track');
 track.append(el('h3','Timeline'));
 if(events.length){
  const list=el('ol',null,'player-events');
  for(const e of events.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)))list.append(e.node);
  if(events.some(e=>e.node.dataset.kind==='alliance'))track.append(el('p','Move dates show when a change was first observed in server time.'));
  if(events.length>5&&d.moves?.length&&d.history?.length){
   const tools=el('div',null,'owner-actions');
   const filters=[['','All'],['alliance','Alliance history'],['ownership','Account Ownership']];
   for(const [kind,label] of filters){
    const target=button(label,()=>{
     for(const b of tools.children)b.setAttribute('aria-pressed',String(b===target));
     for(const e of events)e.node.hidden=!!kind&&e.node.dataset.kind!==kind;
     const earlier=track.querySelector('.history-earlier');
     if(earlier)earlier.hidden=kind==='ownership';
    });
    target.setAttribute('aria-pressed',String(!kind));tools.append(target);
   }
   track.append(tools);
  }
  track.append(list);
 }
 if(unknown.length){
  const earlier=el('div',null,'history-earlier'),chain=el('div',null,'owner-names');
  earlier.append(el('h4','Alliance history'),el('p','Move dates unknown'));
  let last;
  for(const row of unknown.reverse()){
   if(row.before&&last!==row.before)chain.append(literal(row.before,'strong'));
   if(chain.childElementCount)chain.append(' → ');
   const tag=literal(row.after,'strong');
   chain.append(tag);
   if(row.uncertain){tag.append(' ?');chain.append(el('small','Unconfirmed'));}
   last=row.after;
  }
  earlier.append(chain);
  for(const source of new Set(unknown.map(r=>r.source)))earlier.append(el('small',source==='Scout'?'Nova Scout':source));
  track.append(earlier);
 }
 if(!d.moves?.length)track.append(el('p','No alliance changes recorded.'));
 box.append(track);
}
// A historical profile can navigate to the buyer without borrowing the
// account ID. Only navigate to a server-verified counterpart, by record key.
function linkedOwner(box,key,link,header){
 if(!link?.key||link.key===key||!link.name)return;
 const panel=el('section',null,'owner-card'),actions=el('div',null,'owner-actions');
 panel.append(el('h3',link.former?'Sold to a new owner':'Former owner profile'));
 const names=byline(link.former?link.historicalName:link.name,link.former?link.name:link.currentName);
 panel.append(names);
 if(link.former)facts(panel,[['Alliance',link.historicalAlliance],['Status',link.inactive&&tr('Inactive')]]);
 const target=button('Open profile',()=>{
  const dialog=header.closest('dialog');
  if(!dialog?.open||!target.isConnected)return;
  const {key,name,server,alliance}=link;
  const go=()=>{
   if(dialog.open&&target.isConnected)window.dispatchEvent(new CustomEvent('nova-search-player-open',{detail:{member:{key,name,server,alliance}}}));
  };
  if(canLeaveRecord(dialog,go))go();
 });
 target.append(' · ',literal(link.name));actions.append(target);panel.append(actions);box.append(panel);
}
export function attachOwnership({call,key,header,badges,photos,open}){
 let active=null,data,rev=0,failed=false;
 const banner=button('Player history',open),edit=button('Change status',()=>{
  open();
  active?.querySelector('.owner-actions :is(select,button)')?.focus();
 });
 banner.className='player-stamp';banner.hidden=true;header.querySelector('.player-identity').after(banner);
 edit.className='owner-flag';edit.hidden=true;badges.append(edit);
 function draw(d){
  data=d;
  const current={key,status:d.status,decision:d.history?.[0]?.decision,name:d.directory,ownerName:d.name};
  const heading=header.querySelector('.player-name-line h2');
  const showRetired=['deleted','stale','quit'].includes(d.status)&&d.name&&d.name!==d.directory;
  if(heading&&d.directory&&(showRetired||heading.dataset.retired)){
   if(showRetired)heading.dataset.retired="true";else delete heading.dataset.retired;
   heading.textContent=showRetired?d.name:d.directory;
   heading.title=showRetired?d.name+' · '+d.directory:d.directory;
  }
  paintStatus(banner,showRetired?{...current,ownerName:d.directory,name:d.name}:current);
  if(!d.unavailable&&d.version)syncStatus(current);
  edit.hidden=!d.change&&!d.editable;
  edit.textContent=tr(d.change?'Review name change':'Change status');
  const box=active;
  if(!box?.isConnected)return;
  box.replaceChildren();
  if(d.linkedProfile?.former){
   linkedOwner(box,key,d.linkedProfile,header);
   if(d.moves?.length)timeline(box,d,photos);
   return;
  }
  if(d.unavailable||!d.version){box.append(el('p','A unique account ID is required.'));timeline(box,d,photos);return;}
  const card=el('section',null,'owner-card owner-current');
  const caption=byline(d.name);
  caption.append(el('span',statusLabel(d.status)||'Current owner','owner-caption'));card.append(caption);
  const retired=d.status!=='current'?d.history?.find(r=>r.decision===d.status):null;
  ownerPicture(card.firstChild,photos,d.name,retired?.recorded);
  const details=[['Server',d.server],['Alliance',d.alliance]];
  if(retired){
   const s=retired.snapshot||{};
   details.push(['HQ',s.hq],['Power',s.power],['Kills',s.kills],['Last updated',stamp(s.asOf)]);
  }
  facts(card,details);box.append(card);
  const controls=el('div',null,'owner-actions'),review=el('section',null,'owner-card');
  const buttons=d.change?['same','passed',...(d.status==='sold'?[]:['sold_passed'])]:
   ['sold','deleted','stale','quit',...(d.status==='current'?[]:['returned'])].filter(k=>k!==d.status);
  if(d.change){
   review.append(el('h3','Review name change'),byline(d.change.before,d.change.after));
   const pair=review.querySelectorAll('strong');
   ownerPicture(pair[0],photos,d.change.before,d.change.seen);
   ownerPicture(pair[1],photos,d.change.after);
   facts(review,[['Name change',stamp(d.change.seen)]]);
  }
  const ask=k=>{
   rev++;
   const confirm=el('div',null,'owner-confirm'),yes=button('Confirm',async()=>{
    confirm.querySelectorAll('button').forEach(b=>b.disabled=true);box.dataset.recordSaving='true';
    try{
     const fresh=await call({action:'hub-content-save',kind:'account-ownership',playerKey:key,decision:k,version:d.version});
     rev++;draw(fresh);
    }catch{confirm.replaceChildren(el('p','Unable to save. Reload the review if another reviewer changed it.'),button('Refresh',refresh));}
    finally{delete box.dataset.recordSaving;}
   });
   confirm.append(el('strong',choice(k)),byline(d.name,d.change?.after));
   if(handoff(k))confirm.append(el('p',labels[d.status==='sold'?'sold':k]),el('p','This saves a separate former owner profile. Awards stay with the game account.'));
   if(['sold','stale','quit','deleted'].includes(k))confirm.append(el('p','This keeps the Hub profile and its history.'));
   confirm.append(yes,button('Cancel',()=>draw(d)));controls.replaceChildren(confirm);yes.focus();
  };
  if(d.editable){
   if(d.change){
    for(const k of buttons)controls.append(button(choice(k),()=>ask(k)));
    review.append(controls);
   }else{
    const select=el('select');
    select.setAttribute('aria-label',tr('Change status'));
    const lead=el('option','Change status');lead.value='';lead.disabled=true;lead.selected=true;select.append(lead);
    for(const k of buttons){const option=el('option',choice(k));option.value=k;select.append(option);}
    select.onchange=()=>ask(select.value);
    controls.append(select);card.append(controls);
   }
  }
  if(review.childElementCount)box.append(review);
  if(d.linkedProfile)linkedOwner(box,key,{...d.linkedProfile,currentName:d.directory},header);
  timeline(box,d,photos);
 }
 async function refresh(){
  const id=++rev;
  try{const d=await read(call,{playerKey:key});if(id===rev&&badges.isConnected)draw(d);}
  catch{if(id===rev){failed=true;data=null;if(active?.isConnected)active.replaceChildren(button('Try again',refresh));}}
 }
 refresh();
 return host=>{
  active=el('div',null,'owner-stack');host.append(active);
  if(data){draw(data);}else if(failed)active.append(button('Try again',refresh));else active.append(el('p','Loading…'));
 };
}
export function openOwnershipQueue(call,onOpen,container=document.body){
 const dialog=el('dialog',null,'owner-queue'),tools=el('div',null,'owner-actions'),list=el('div',null,'owner-list');
 dialog.setAttribute('aria-label',tr('Account Ownership'));
 const head=el('header'),q=el('input'),footer=el('footer');
 let filter='pending',page=0,rev=0;
 q.type='search';q.placeholder=tr('Name, nickname or previous name');q.setAttribute('aria-label',tr('Search'));
 head.append(el('h2','Account Ownership'),button('Close',()=>dialog.close()));
 const pending=button('Review name change',()=>switchTo('pending')),history=button('Ownership history',()=>switchTo('history'));
 function switchTo(next){filter=next;page=0;load();}
 tools.append(pending,history,q,button('Search',()=>switchTo(filter)));
 q.onkeydown=e=>{if(e.key==='Enter')switchTo(filter);};
 async function load(){
  const id=++rev;
  pending.setAttribute('aria-pressed',String(filter==='pending'));history.setAttribute('aria-pressed',String(filter==='history'));
  list.replaceChildren(el('p','Loading…'));footer.replaceChildren();
  try{
   const {items,total}=await read(call,{query:q.value,filter,page});
   if(id!==rev||!dialog.isConnected)return;
   list.replaceChildren();
   if(!items.length)list.append(el('p','No results'));
   for(const item of items){
    const row=button('',()=>{dialog.close();onOpen({key:item.key,name:item.directory||item.label,server:item.server,alliance:item.alliance});});
    row.append(item.pending?byline(item.before_name,item.after_name):byline(item.label),
     literal([item.alliance,item.server,stamp(item.seen||item.recorded)].filter(Boolean).join(' · ')));
    if(!item.pending)row.append(el('small',labels[item.decision]));
    list.append(row);
   }
   const prev=button('Previous',()=>{page--;load();}),next=button('Next',()=>{page++;load();});
   prev.disabled=!page;next.disabled=(page+1)*30>=total;
   footer.append(prev,literal((total?page*30+1:0)+'–'+Math.min(total,(page+1)*30)+' / '+total),next);
   list.scrollTop=0;
  }catch{if(id===rev)list.replaceChildren(button('Try again',load));}
 }
 dialog.append(head,tools,list,footer);dialog.onclose=()=>dialog.remove();container.append(dialog);dialog.showModal();load();
}
