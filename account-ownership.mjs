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
 quit:'RETIRED FROM GAME',returned:'Returned to game'
};
const choice=k=>k==='passed'?'New user with different name':labels[k];
const stamp=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleDateString(document.documentElement.lang||'en',{dateStyle:'medium'}):'';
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
 ownerPicture(title,photos,row.name,row.seen||row.recorded);title.append(' · ',literal(row.name));details.append(title,el('strong',labels.passed));
 const s=row.snapshot||{},names=[...new Set(history.filter(x=>x.owner===row.owner).map(x=>x.name))];
 facts(details,[['Previous in-game names',names.join(' · ')],['Server',s.server],['Alliance',s.alliance],
  ['HQ',s.hq],['Power',s.power],['Kills',s.kills],['Profession',s.profession],
  ['Last updated',stamp(s.asOf)],['Name change',stamp(row.seen)],['Recorded',stamp(row.recorded)]]);
 return details;
}
export function attachOwnership({call,key,badges,photos,open}){
 let active=null,data,rev=0,failed=false;
 const banner=button('Account Ownership',open);banner.className='owner-flag';banner.hidden=true;badges.append(banner);
 function draw(d){
  data=d;
  const title=labels[d.status]||(d.change?'Review name change':d.history?.length?'Account Ownership':'');
  banner.hidden=!title;banner.textContent=tr(title||'Account Ownership');
  const box=active;
  if(!box?.isConnected)return;
  box.replaceChildren();
  if(d.unavailable||!d.version){box.append(el('p','A unique account ID is required.'));return;}
  const card=el('section',null,'owner-card');
  card.append(byline(d.name),el('strong',labels[d.status]||'Current owner'));
  const retired=d.status!=='current'?d.history?.[0]:null;
  ownerPicture(card.firstChild,photos,d.name,retired?.recorded);
  facts(card,[['Server',d.server],['Alliance',d.alliance]]);
  if(retired){
   const s=retired.snapshot||{};
   facts(card,[['HQ',s.hq],['Power',s.power],['Kills',s.kills],['Last updated',stamp(s.asOf)]]);
  }
  box.append(card);
  const controls=el('div',null,'owner-actions'),review=el('section',null,'owner-card');
  const buttons=d.change?['same','passed']:d.status==='current'?['stale','deleted','quit']:['returned'];
  if(d.change){
   review.append(el('h3','Review name change'),byline(d.change.before,d.change.after));
   const pair=review.querySelectorAll('strong');
   ownerPicture(pair[0],photos,d.change.before,d.change.seen);
   ownerPicture(pair[1],photos,d.change.after);
   facts(review,[['Name change',stamp(d.change.seen)]]);
  }else if(d.editable)review.append(el('h3',d.status==='current'?'Record retirement':'Account Ownership'));
  const ask=k=>{
   const confirm=el('div',null,'owner-confirm'),yes=button('Confirm',async()=>{
    confirm.querySelectorAll('button').forEach(b=>b.disabled=true);box.dataset.recordSaving='true';
    try{
     const fresh=await call({action:'hub-content-save',kind:'account-ownership',playerKey:key,decision:k,version:d.version});
     rev++;draw(fresh);
    }catch{confirm.replaceChildren(el('p','Unable to save. Reload the review if another reviewer changed it.'),button('Refresh',refresh));}
    finally{delete box.dataset.recordSaving;}
   });
   confirm.append(el('strong',choice(k)),byline(d.name,d.change?.after));
   if(k==='passed')confirm.append(el('p',labels.passed),el('p','This saves a separate former owner profile. Awards stay with the game account.'));
   if(['stale','quit','deleted'].includes(k))confirm.append(el('p','This keeps the Hub profile and its history.'));
   confirm.append(yes,button('Cancel',()=>draw(d)));controls.replaceChildren(confirm);yes.focus();
  };
  if(d.editable){
   for(const k of buttons)controls.append(button(choice(k),()=>ask(k)));
   review.append(controls);
  }
  if(review.childElementCount)box.append(review);
  if(d.history?.length){
   box.append(el('h3','Ownership history'));
   for(const row of d.history){
    const line=el('article',null,'owner-card');line.append(byline(row.name,row.next),el('strong',labels[row.decision]));
    facts(line,[['Recorded',stamp(row.recorded)]]);
    if(row.decision==='passed')line.append(formerProfile(row,d.history,photos));
    box.append(line);
   }
  }
 }
 async function refresh(){
  const id=++rev;
  try{const d=await read(call,{playerKey:key});if(id===rev&&badges.isConnected)draw(d);}
  catch{if(id===rev){failed=true;data=null;if(active?.isConnected)active.replaceChildren(button('Try again',refresh));}}
 }
 refresh();
 return host=>{
  active=el('div',null,'owner-stack');host.append(active);
  if(data){draw(data);refresh();}else if(failed)active.append(button('Try again',refresh));else active.append(el('p','Loading…'));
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
    const row=button('',()=>{dialog.close();onOpen({key:item.key,name:item.label,server:item.server,alliance:item.alliance});});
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
