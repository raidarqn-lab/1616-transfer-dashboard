import {matchesReading} from './player-reading-scope.mjs?v=1';
import {rosterTimeCell} from './roster-time.mjs?v=1';
import {isNvSPMember} from './donation-review.mjs?v=1';
import {presenceLabel,mountChatRestriction} from './player-presence.mjs?v=chat-1';
import {loadStatuses} from './player-status.mjs?v=1';
import {bar,heading,icon,literal} from './hub-reports.mjs?v=1';
import {directoryRank} from './directory-rank.mjs?v=1';
import {profileFlagBadge} from './profile-flag-badge.mjs?v=2';
import {createProfileFlagSelect,createDirectorySortSelect} from './profile-flag-controls.mjs?v=2';
import {rosterIdentity} from './roster-photo.mjs?v=profile-flags-1';
import {readDirectory,directoryRequest,playerViewKey,readPreferences} from './hub-directory-data.mjs?v=tag-library-1';

const $=id=>document.getElementById(id);
const el=(tag,text,className)=>{
 const node=document.createElement(tag);
 if(text!=null)node.textContent=text;
 if(className)node.className=className;
 return node;
};
export function drawViewTools(results,prefs,config){
 const fieldsForFilter=config.filterFields,save=config.save,redraw=config.redraw;
 const tools=el('div');tools.className='personal-view-tools';tools.append(el('small','YOUR VIEW'));const filters=el('details'),columns=el('details'),reset=el('button','Reset my view');filters.className=columns.className='view-popover';filters.append(el('summary',prefs.filter.children.length?'Filter · active':'Filter'));columns.append(el('summary','Columns'));const form=el('form');form.className='filter-builder';let draft=JSON.parse(JSON.stringify(prefs.filter));
 const build=()=>{form.replaceChildren();const paint=(group,depth=0)=>{const block=el('fieldset');block.className='filter-group';const join=el('select');join.setAttribute('aria-label','Match conditions');for(const [v,l] of [['all','All conditions (AND)'],['any','Any condition (OR)']]){const o=el('option',l);o.value=v;join.append(o);}join.value=group.mode;join.onchange=()=>group.mode=join.value;block.append(join);group.children.forEach((condition,index)=>{const row=el('div');row.className='filter-condition';if(condition.children)row.append(paint(condition,depth+1));else{const field=el('select'),op=el('select');field.setAttribute('aria-label','Filter field');op.setAttribute('aria-label','Filter operator');for(const [v,l] of fieldsForFilter()){const o=el('option',l);o.value=v;field.append(o);}field.value=condition.field;const type=fieldsForFilter().find(x=>x[0]===field.value)?.[2]||'text';for(const [v,l] of [['eq','is'],['ne','is not'],...(type==='number'?[['gt','is greater than'],['gte','is at least'],['lt','is less than'],['lte','is at most']]:type==='text'?[['contains','contains'],['notcontains','does not contain']]:[]),['empty','is empty'],['notempty','is not empty']]){const o=el('option',l);o.value=v;op.append(o);}op.value=condition.op;const value=type==='profileFlag'?createProfileFlagSelect({value:condition.value}):el(type==='boolean'?'select':'input');if(type!=='profileFlag')value.setAttribute('aria-label','Filter value');if(type==='boolean'){for(const v of ['true','false']){const o=el('option',v==='true'?'Yes':'No');o.value=v;value.append(o);}}else if(type!=='profileFlag')value.type=type==='number'?'number':'text';if(type==='profileFlag')condition.value=value.value;else value.value=condition.value??(type==='boolean'?'true':'');value.hidden=['empty','notempty'].includes(condition.op);if(type!=='boolean'&&!value.hidden)value.required=true;value.oninput=()=>condition.value=value.value;field.onchange=()=>{condition.field=field.value;condition.op='eq';condition.value=fieldsForFilter().find(x=>x[0]===field.value)?.[2]==='boolean'?'true':'';build();};op.onchange=()=>{condition.op=op.value;build();};row.append(field,op,value);}const remove=el('button','×');remove.type='button';remove.setAttribute('aria-label','Remove condition');remove.onclick=()=>{group.children.splice(index,1);build();};row.append(remove);block.append(row);});const add=el('button','+ Add condition');add.type='button';add.onclick=()=>{group.children.push({field:'name',op:'contains',value:''});build();};block.append(add);if(depth<2){const groupButton=el('button','+ Add group');groupButton.type='button';groupButton.onclick=()=>{group.children.push({mode:'all',children:[{field:'name',op:'contains',value:''}]});build();};block.append(groupButton);}return block;};form.append(paint(draft));const foot=el('div'),clear=el('button','Clear filters'),apply=el('button','Apply filters');clear.type='button';clear.onclick=()=>{draft={mode:'all',children:[]};build();};foot.append(clear,apply);form.append(foot);};build();form.onsubmit=event=>{event.preventDefault();prefs.filter=draft;save(prefs);redraw();};filters.append(form);
const colOptions=el('div');colOptions.className='view-column-options';for(const label of config.columns){const wrap=el('label'),input=el('input');input.type='checkbox';input.checked=!prefs.hidden.includes(label);input.disabled=label==='Player'||label==='Player name';input.setAttribute('role','switch');input.setAttribute('aria-label',rosterColumnLabel(label));input.onchange=()=>{prefs.hidden=input.checked?prefs.hidden.filter(x=>x!==label):[...new Set([...prefs.hidden,label])];save(prefs);applyRosterVisibility(results,prefs);};wrap.append(input,document.createTextNode(rosterColumnLabel(label)));colOptions.append(wrap);}columns.append(colOptions);reset.type='button';reset.onclick=config.reset;tools.append(filters,columns,reset);const count=el('small',config.count);count.className='view-count';count.title='Filters and columns are saved only for your view on this browser.';tools.append(count);results.append(tools);
}
export function applyRosterVisibility(results,prefs){
 const hidden=new Set(prefs.hidden);
 for(const cell of results.querySelectorAll('[data-roster-column]')){
  const hide=hidden.has(cell.dataset.rosterColumn);
  if(cell.hidden!==hide)cell.hidden=hide;
 }
}
// Column names double as saved preference keys. Keep the original keys across languages.
export const rosterColumnLabel=key=>key==='Rank'?'Member Rank':key;
const optionalStats=['Headquarters','Total Individual Power'];
export function directoryStat(profile,key,saved){
 if(saved!=null&&String(saved).trim()!=='')return {value:saved};
 const reading=profile.profileReadings?.[key],value=reading?.value,date=Date.parse(reading?.observedAt);
 if(!matchesReading(reading,profile.server,true)||!Number.isSafeInteger(value)||value<0||
    !(date>0&&date<=Date.now())||(key==='hq'&&(!value||value>100))||(key==='professionLevel'&&value>1000))return {};
 return {value:key==='thp'?value/1e6:value,date};
}
const recordColumns=['Player name','Rank','Alliance','Server','Local time','Hero power','Kills','Profession level',...optionalStats];
const recordFields=()=>[['name','Player name','text'],['profileFlag','Profile flag','profileFlag'],['allianceRank','Member Rank','text'],['alliance','Alliance','text'],['server','Server','text'],['power','Hero power (M)','number'],['kills','Kills','number'],['profession','Profession level','number']];
export function drawRecords(players,total,results,prefs,{user,recordsPage,setPage,showDirectoryProfile,readStatuses,canSeeActivity}){
 const recordViewKey=()=>playerViewKey(user,'all-players');

function saveRecordPreferences(prefs){try{localStorage.setItem(recordViewKey(),JSON.stringify(prefs));}catch{}}

 if(!prefs.directoryStats){prefs.hidden=[...new Set([...prefs.hidden,...optionalStats])];prefs.directoryStats=true;}
 const redraw=()=>{setPage(0);};
 drawViewTools(results,prefs,{filterFields:recordFields,columns:recordColumns,save:saveRecordPreferences,redraw,reset:()=>{try{localStorage.removeItem(recordViewKey());}catch{}redraw();},count:`${total.toLocaleString()} matching players`});
 const tools=results.querySelector('.personal-view-tools'),label=el('label','Sort '),sort=createDirectorySortSelect(prefs,values=>{Object.assign(prefs,values);saveRecordPreferences(prefs);redraw();});label.append(sort);tools.append(label);
 tools.querySelector('.view-count').remove();
 tools.querySelector(':scope > small').remove();
 const [filter,columns]=tools.querySelectorAll('summary');
 filter.prepend(icon('filter'));columns.prepend(icon('columns'));
 const reset=tools.querySelector(':scope > button');reset.prepend(icon('reset'));reset.className='records-reset';
 if(prefs.filter.children.length)filter.classList.add('has-filter');
 tools.append(reset);
 tools.onfocusout=event=>{
  if(event.relatedTarget&&!tools.contains(event.relatedTarget))tools.querySelectorAll('details').forEach(d=>d.open=false);
 };
 tools.querySelectorAll('details').forEach(detail=>{detail.ontoggle=()=>{if(detail.open)tools.querySelectorAll('details').forEach(other=>{if(other!==detail)other.open=false;});};});
 tools.onkeydown=event=>{if(event.key==='Escape'){const open=tools.querySelector('details[open]');if(open){open.open=false;open.querySelector('summary').focus();event.stopPropagation();}}};
 const table=el('table');table.className='all-players-grid';table.setAttribute('aria-label','Player directory');
 const caption=el('caption','Player directory — select a player to open their profile');caption.className='records-sr-only';table.append(caption);
 const thead=el('thead'),head=el('tr'),tbody=el('tbody');
 for(const label of recordColumns){const th=el('th',label==='Profession level'?'Profession':rosterColumnLabel(label));th.scope='col';th.dataset.rosterColumn=label;if(label==='Profession level')th.append(el('small','Level'));
  if(label==='Hero power'){
   const note=el('small','On this page','power-context');
   note.title='Relative to the highest hero power on this page';th.append(note);
  }
  head.append(th);}thead.append(head);table.append(thead,tbody);
 const maxPower=Math.max(0,...players.map(p=>Number(directoryStat(p,"thp",p.power).value)||0));
 const numeric=({value,date},{millions=false,compact=false}={})=>{
  const cell=el('td');cell.className='record-number';
  if(value==null||value===''||!Number.isFinite(Number(value))){cell.textContent='—';cell.classList.add('record-unknown');cell.title='Not recorded';return cell;}
  const n=Number(value);cell.title=millions?n.toLocaleString('en-US',{maximumFractionDigits:6})+' million':n.toLocaleString('en-US');
  cell.textContent=millions?n.toLocaleString('en-US',{maximumFractionDigits:2})+'M':compact&&n>=1e6?(n/1e6).toLocaleString('en-US',{maximumFractionDigits:2})+'M':n.toLocaleString('en-US');
  if(millions){
   const amount=el('span',cell.textContent,'power-amount');
   const meter=bar(n,maxPower);meter.title='Relative to the highest hero power on this page';
   cell.replaceChildren(meter,amount);
  }
  if(date){
   const observed=new Date(date),lang=document.documentElement.lang||undefined;
   const stamp=el('small',observed.toLocaleDateString(lang,{day:'numeric',month:'short'}),'record-observed');
   stamp.title=observed.toLocaleString(lang);cell.title+=' · '+stamp.title;cell.append(stamp);
  }
  return cell;
 };
 for(const profile of players){
  const row=el('tr'),name=el('td'),rank=el('td'),alliance=el('td'),server=el('td');
  const identity=profile.retiredName?{...profile,name:profile.retiredName}:profile;
  name.append(rosterIdentity(identity,{flagBadge:profileFlagBadge(profile.profileFlag),protectName:true,onOpen:()=>showDirectoryProfile(profile)}));
  const open=name.firstElementChild, label=open.querySelector('.roster-identity-name');
  const stack=el('span',null,'directory-player-name');
  label.replaceWith(stack);stack.append(label,presenceLabel(profile.rosterPresence,open,canSeeActivity&&isNvSPMember(profile)));
  if(canSeeActivity)mountChatRestriction(name,profile);
  const displayRank=directoryRank(profile),badge=el('span',displayRank||'—');badge.className='record-rank';if(['R4','R5'].includes(displayRank))badge.dataset.leader='true';if(!displayRank)badge.classList.add('record-unknown');rank.append(badge);
  alliance.append(profile.alliance?literal('span',profile.alliance,'record-alliance'):el('span','Unknown','record-unknown'));
  server.append(literal('span',profile.server?'#'+String(profile.server).replace(/^#/,''):'—','record-server'));
  row.append(name,rank,alliance,server,rosterTimeCell(el,profile),numeric(directoryStat(profile,"thp",profile.power),{millions:true}),numeric(directoryStat(profile,"kills",profile.kills),{compact:true}),numeric(directoryStat(profile,"professionLevel",profile.profession)),numeric(directoryStat(profile,"hq")),numeric(directoryStat(profile,"gamePower"),{compact:true}));
  Array.from(row.children).forEach((cell,i)=>{
   cell.dataset.rosterColumn=recordColumns[i];
   if(i>0)cell.prepend(el('small',rosterColumnLabel(recordColumns[i]),'record-mobile-label'));
  });
  tbody.append(row);
 }
 void loadStatuses(readStatuses,players,tbody);
 const wrap=el('div');wrap.className='records-table-wrap';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Player directory table, scroll for more columns');wrap.append(table);results.append(wrap);applyRosterVisibility(results,prefs);
 if(!players.length){wrap.hidden=true;const empty=el('div',null,'records-empty');empty.append(el('h3','No players found'),el('p','Try another name, alliance or server, or reset your filters.'));results.append(empty);}
 const pages=Math.max(1,Math.ceil(total/prefs.pageSize)),pager=$('records-page').parentElement;pager.hidden=false;pager.classList.add('records-pagination');pager.replaceChildren();
 const pageButton=(text,page,disabled)=>{
  const b=el('button',null,'records-step');b.type='button';b.disabled=disabled;b.title=text;
  b.append(icon(text.toLowerCase()),el('span',text,'records-sr-only'));b.onclick=()=>setPage(page);return b;
 };
 const sizeLabel=el('label','Rows per page '),size=el('select');size.setAttribute('aria-label','Rows per page');for(const n of [25,50,100]){const o=el('option',String(n));o.value=n;size.append(o);}size.value=prefs.pageSize;size.onchange=()=>{prefs.pageSize=Number(size.value);saveRecordPreferences(prefs);redraw();};sizeLabel.append(size);
 const pageLabel=el('label','Page '),page=el('input');page.type='number';page.required=true;page.min=1;page.max=pages;page.value=recordsPage+1;page.setAttribute('aria-label','Go to page');const go=el('button','Go');go.type='button';go.onclick=()=>{if(!page.reportValidity())return;setPage(Number(page.value)-1);};page.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go.click();}};pageLabel.append(page,literal('bdi',' / '+pages.toLocaleString()));const marker=literal('bdi');marker.id='records-page';marker.textContent=total?`${(recordsPage*prefs.pageSize+1).toLocaleString()}–${Math.min(total,(recordsPage+1)*prefs.pageSize).toLocaleString()} / ${total.toLocaleString()}`:'0';
 pager.append(sizeLabel,marker);
 if(pages>1)pager.append(pageButton('First',0,recordsPage===0),pageButton('Previous',recordsPage-1,recordsPage===0),pageLabel,go,pageButton('Next',recordsPage+1,recordsPage>=pages-1),pageButton('Last',pages-1,recordsPage>=pages-1));
}

// The same form is used for the directory, roster and weekly scores.
export function bindDirectorySearch(submit,reset){
 const form=$('directory-search');
 let clear=form.querySelector('[data-clear-directory]');
 if(!clear){
  clear=el('button','Clear search');clear.type='button';clear.dataset.clearDirectory='';
  form.append(clear);
 }
 clear.onclick=()=>{$('directory-query').value='';reset();};
 form.onsubmit=submit;
}

export function createAllPlayers({user,call,openProfile,canTag,canSeeActivity}){
 let query='',page=0,version=0,rendered=null;
 const results=$('directory-results'),status=$('directory-status'),form=$('directory-search');
 const button=form.querySelector('button'),pager=$('records-page').parentElement;
 const panel=form.closest('.directory-panel'),head=panel.querySelector('.directory-heading'),title=$('directory-title');
 const input=$('directory-query');
 // The roster and score pages own these same nodes outside All Players.
 function mountDirectory(){
  if(head.querySelector('.report-mast'))return;
  const mast=heading('players','Player directory',title,form);
  mast.querySelector('.report-label span').replaceWith(status);
  head.classList.add('hub-report');head.prepend(mast);
  input.before(icon('search'));button.prepend(icon('search'));
 }
 function unmountDirectory(){
  const mast=head.querySelector('.report-mast');if(!mast)return;
  form.classList.remove('has-query');
  form.querySelectorAll('.report-icon').forEach(svg=>svg.remove());
  form.querySelector('[data-clear-directory]')?.removeAttribute('title');
  results.querySelectorAll('.view-popover[open]').forEach(details=>details.open=false);
  head.classList.remove('hub-report');mast.replaceWith(title);
  panel.querySelector('.records-toolbar').before(form,status);
 }
 const setPage=next=>{page=next;return load();};
 async function load(force=false,returning=false){
  const ticket=++version,prefs=readPreferences(user);
  const request=directoryRequest({prefs,query,page});
  form.classList.toggle('has-query',Boolean(query));
  button.disabled=true;
  results.setAttribute('aria-busy','true');
  status.textContent='Loading player records…';
  if(!returning){results.replaceChildren();pager.hidden=true;}
  try{
   const data=await readDirectory(call,request,force);
   if(ticket!==version)return;
   if(!Array.isArray(data?.players))throw Error('Directory update is not available yet. Please refresh shortly.');
   const total=Number(data.totalCount)||0,last=Math.max(0,Math.ceil(total/prefs.pageSize)-1);
   if(page>last)return setPage(last);
   status.textContent=total===1?'1 player':total.toLocaleString()+' matching players';
   if(returning&&rendered===data&&results.querySelector('.all-players-grid'))return;
   results.replaceChildren();
   drawRecords(data.players,total,results,prefs,{user,recordsPage:page,setPage,showDirectoryProfile:openProfile,canSeeActivity,readStatuses:canTag?call:null});
   if(canTag){
    const b=el('button','Filter by tag','tg-directory');b.type='button';
    b.onclick=async()=>{
     try{(await import('./tag-manager.mjs?v=1')).openTagReport(call,p=>openProfile(p,true));}
     catch{status.textContent='Unable to load. Try again.';}
    };
    b.prepend(icon('tag'));
    const review=el('button','Account Ownership','tg-directory');review.type='button';
    review.onclick=async()=>{
     try{(await import('./account-ownership.mjs?v=1')).openOwnershipQueue(call,p=>openProfile(p,'ownership'));}
     catch{status.textContent='Unable to load. Try again.';}
    };
    results.querySelector('.records-reset').before(b,review);
   }
   rendered=data;
  }catch(error){
   if(ticket!==version)return;
   rendered=null;results.replaceChildren();pager.hidden=true;status.textContent=error.message;
  }finally{
   if(ticket===version){button.disabled=false;results.removeAttribute('aria-busy');}
  }
 }
 // A profile save invalidates cached reads, but the visible rows also need
 // a new query because a move can change filter matches and sort order.
 const refresh=()=>void load(true,true);
 return {
  close(){
   unmountDirectory();
   window.removeEventListener('nova-roster-imported',refresh);
   ++version;button.disabled=false;results.removeAttribute('aria-busy');
  },
  open(){
   window.addEventListener('nova-roster-imported',refresh);
   window.dispatchEvent(new CustomEvent('nova-records-open',{detail:{directory:true}}));
   mountDirectory();
   panel.classList.remove('roster-members-panel');panel.classList.add('all-players-panel');
   panel.querySelector('.records-toolbar').hidden=true;
   $('directory-title').textContent='All Players';
   $('directory-query').value=query;
   results.classList.remove('roster-results');results.classList.add('all-players-results');
   if(!results.querySelector('.all-players-grid')){results.replaceChildren();pager.hidden=true;}
   bindDirectorySearch(event=>{
    event.preventDefault();page=0;query=$('directory-query').value.trim();void load(true);
   },()=>{query='';void setPage(0);});
   const clear=form.querySelector('[data-clear-directory]');
   if(!clear.querySelector('svg')){clear.prepend(icon('close'));clear.title='Clear search';}
   return load(false,true);
  }
 };
}
