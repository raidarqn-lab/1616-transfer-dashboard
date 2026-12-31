import {adaptGrid,monogram,banner,button,cell,controls,counterStrip,glyph,grid,literal,locale,node,reportButton,setView,statusPill,updateCounters} from './admin-directory.mjs?v=1';
import {showPlayerPortrait} from './roster-photo.mjs?v=2';

const filters=[['all','All Members'],['needs','Needs Login'],['temporary','Temporary password'],['disabled','Disabled'],['pending','Awaiting Details'],['submitted','Submitted']];
const submitted=a=>Number.isFinite(Date.parse(a.submittedAt));
const needsLogin=a=>!a.id&&(a.state==null||a.state==='needs_setup');
const active=a=>!!a.id&&a.state==='active';
const matches={
 all:()=>true,needs:needsLogin,temporary:a=>active(a)&&a.temporary===true,pending:a=>!submitted(a),submitted,disabled:a=>!!a.id&&a.state==='disabled'
};
const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().trim();
export function memberRows(accounts,filter,search,sort,language){
 const query=normalize(search);
 const result=accounts.filter(a=>matches[filter](a)&&
  [a.playerName,a.username,a.username&&'@'+a.username].some(text=>normalize(text).includes(query)));
 const compare=new Intl.Collator(language,{sensitivity:'base',numeric:true}).compare;
 return result.sort((a,b)=>{
  if(sort==='recent'||sort==='oldest'){
   const order=Number(submitted(b))-Number(submitted(a))||
    (Date.parse(b.submittedAt)-Date.parse(a.submittedAt))*(sort==='recent'?1:-1);
   if(order)return order;
  }
  if(sort==='login'){
   const order=compare(a.username||'',b.username||'');
   if(order)return order;
  }
  return compare(a.playerName,b.playerName);
 });
}
export function memberReport(rows){
 const count=fn=>rows.filter(fn).length;
 return {title:'Member Access',total:rows.length,metrics:[
  ['Active',count(active)],['Needs Login',count(matches.needs)],
  ['Disabled',count(matches.disabled)],['Temporary password',count(matches.temporary)],
  ['Submitted',count(submitted)],['Awaiting Details',count(matches.pending)]
 ]};
}
export function mountDirectory(panel,{call,open,openProfile}){
 const section=node('section',null,'ad-ui member-intake-admin');
 section.innerHTML=banner('Logins &amp; passwords',
  '<button type="button" class="primary" data-template-open>'+glyph('edit')+'Edit Invitation Message</button>',
  'intake-admin-heading')+counterStrip(filters,'Filter member accounts')+
  controls({placeholder:'Search player or username',searchId:'ad-member-query',refreshId:'ad-reload',
   sorts:[['name','Member A–Z'],['recent','Newest first'],['oldest','Oldest first'],['login','Username']],
   views:[['table','Table'],['cards','Cards']]})+
  '<div class="ad-progress"><span class="ad-meter" aria-hidden="true"></span><span>Player Details</span><progress max="1" value="0"></progress><bdi></bdi></div>'+
  '<div class="hub-directory-grid"></div><div class="ad-pages"><span role="status"></span><button type="button">Previous</button><button type="button">Next</button></div>';
 panel.prepend(section);
 const at=selector=>section.querySelector(selector);
 const overview=node('div',null,'ad-intake');
 at('.hub-directory-banner').after(overview);
 overview.append(at('.ad-counts'),at('.ad-progress'));
 const buttons=section.querySelectorAll('[data-filter]');
 const results=at('.hub-directory-grid'),search=at('input'),sort=at('.ad-sort'),refresh=at('#ad-reload');
 adaptGrid(results,680);
 const [prev,next]=section.querySelectorAll('.ad-pages button');
 const status=at('[role=status]'),progress=at('progress');
 let accounts=[],visible=[],filter='all',page=0,version=0,ready=false;
 const pageSize=12;
 function identity(a){
  const label=node('span',null,'ad-person');
  const avatar=node('span',null,'ad-photo');
  showPlayerPortrait(avatar,{key:a.playerKey});
  monogram(avatar,a.playerName);
  const name=literal(a.playerName||'—');
  if(openProfile&&a.playerKey){
   const link=button('',()=>openProfile({key:a.playerKey,name:a.playerName}),'ad-link');
   link.title='Open profile';
   link.append(name);
   link.insertAdjacentHTML('beforeend',glyph('profile'));
   label.append(avatar,link);
  }else label.append(avatar,name);
  if(a.username)label.append(literal('@'+a.username,'ad-username'));
  return label;
 }
 function accountRow(row,a,dateFormat){
  row.dataset.status=matches.disabled(a)?'disabled':!a.id?'needed':submitted(a)?'done':'waiting';
  cell(row,'Member',identity(a));
  const disabled=matches.disabled(a);
  const verified=!!a.playerKey&&(disabled||needsLogin(a)||active(a));
  const state=!verified?statusPill('Review','warn'):disabled?statusPill('Disabled','bad'):needsLogin(a)?statusPill('Needs Login','warn'):
   a.temporary?statusPill('Temporary password','warn'):statusPill('Active','good');
  cell(row,'Login',state);
  const details=cell(row,'Player Details',submitted(a)?statusPill('Submitted','good'):statusPill('Awaiting Details','off'));
  if(submitted(a)){
   const time=node('time',dateFormat.format(new Date(a.submittedAt)));
   time.dateTime=new Date(a.submittedAt).toISOString();
   time.translate=false;
   details.append(time);
  }
  if(!verified){
   cell(row,'Action',node('span','Could not verify the linked player.'));
   return;
  }
  const invite=button(disabled?'Restore':a.id?'Reset / Invite':'Create Invitation',()=>open(a),!a.id?'primary':'');
  invite.setAttribute('aria-description',a.playerName);
  cell(row,'Action',invite);
 }
 function draw(){
  if(!ready)return;
  const lang=locale();
  visible=memberRows(accounts,filter,search.value,sort.value,lang);
  updateCounters(buttons,filter,key=>accounts.filter(matches[key]).length);
  page=Math.min(page,Math.max(0,Math.ceil(visible.length/pageSize)-1));
  const offset=page*pageSize;
  const subset=visible.slice(offset,offset+pageSize);
  const count=visible.filter(submitted).length;
  at('.ad-meter').style.setProperty('--ad-rate',(visible.length?100*count/visible.length:0)+'%');
  progress.max=visible.length||1;
  progress.value=count;
  progress.setAttribute('aria-label','Submitted');
  at('.ad-progress bdi').textContent=count+' / '+visible.length+' · '+(visible.length?Math.round(100*count/visible.length)+'%':'—');
  const table=grid(['Member','Login','Player Details','Action'],'ad-members');
  const dateFormat=new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short'});
  for(const account of subset)accountRow(table.tBodies[0].insertRow(),account,dateFormat);
  results.replaceChildren(table);
  if(!subset.length){
   const clear=button('Reset',()=>{search.value='';filter='all';draw();search.focus()});
   results.replaceChildren(node('p','No members match this search or filter.'),clear);
  }
  status.textContent=visible.length?(offset+1)+'–'+(offset+subset.length)+' / '+visible.length:'0';
  prev.disabled=!page;
  next.disabled=offset+pageSize>=visible.length;
  at('.ad-export').disabled=!visible.length;
 }
 async function load(){
  const request=++version;
  ready=false;
  accounts=visible=[];
  section.setAttribute('aria-busy','true');
  results.replaceChildren();
  for(const btn of buttons)btn.querySelector('strong').textContent='—';
  at('.ad-progress').hidden=true;
  at('.ad-export').disabled=prev.disabled=next.disabled=refresh.disabled=true;
  status.textContent='Loading member access…';
  try{
   const data=await call({action:'hub-login-roster'});
   if(request!==version)return;
   if(!Array.isArray(data?.accounts))throw Error('Could not load Hub access. Try again.');
   accounts=data.accounts;
   ready=true;
   draw();
   at('.ad-progress').hidden=false;
  }catch(error){
   if(request===version)status.textContent=error.message;
  }finally{
   if(request===version){section.removeAttribute('aria-busy');refresh.disabled=false}
  }
 }
 const resetPage=()=>{page=0;draw()};
 for(const btn of buttons)btn.onclick=()=>{filter=btn.dataset.filter;resetPage()};
 for(const btn of section.querySelectorAll('[data-ad-view]'))btn.onclick=()=>setView(section,btn.dataset.adView);
 setView(section,'table');
 const move=delta=>{
  page+=delta;
  draw();
  if(section.getBoundingClientRect().top<0)at('.ad-tools').scrollIntoView({block:'start'});
 };
 prev.onclick=()=>move(-1);
 next.onclick=()=>move(1);
 search.oninput=sort.onchange=resetPage;
 refresh.onclick=load;
 reportButton(section,()=>({...memberReport(visible),scope:filters.find(([key])=>key===filter)[1]}));
 window.addEventListener('nova-language-change',draw);
 return {editMessage:at('[data-template-open]'),load};
}
