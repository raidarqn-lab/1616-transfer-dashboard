import {renderResponsibilityLinks} from './r4-role-links.mjs?v=1';
import {renderResponsibilityDuties} from './r4-duty-format.mjs?v=1';
import {responsibilitySummary,responsibilityActivities} from './r4-activities.mjs?v=portal-i18n-1';
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
const paths={people:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',swords:'m3 3 12 12m-2-5 5 5m-5 5 5-5M3 3l1 6 3-2 2-3ZM21 3 9 15m2-5-5 5m5 5-5-5m15-12-1 6-3-2-2-3Z',train:'M6 17h12V5a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2ZM6 9h12M9 13h.01M15 13h.01M9 17l-3 4m9-4 3 4M8 20h8',book:'M12 5C8 2 4 3 2 4v16c4-2 7-1 10 1 3-2 6-3 10-1V4c-4-2-7-1-10 1Zm0 0v16',shield:'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Zm-4 9 3 3 5-6'};
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[name]||paths.book);svg.append(path);const wrap=el('span',undefined,'responsibility-desk-icon');wrap.append(svg);return wrap;}
export function renderResponsibilityDesk({directory,groups,selectedCategory,selectedTitle,memberIdentity,onSelect,openArea,animate=false}){
 const layout=el('div',undefined,'responsibility-side-desk'),nav=el('nav',undefined,'responsibility-desk-nav'),workspace=el('div',undefined,'responsibility-desk-workspace'),list=el('section',undefined,'responsibility-desk-list'),detail=el('aside',undefined,'responsibility-desk-detail');
 nav.setAttribute('aria-label','Work areas');list.id='responsibility-desk-list';detail.id='responsibility-task-detail';detail.setAttribute('aria-label','Role details');
 const mobileDetail=el('dialog',undefined,'responsibility-mobile-detail');mobileDetail.setAttribute('aria-labelledby','responsibility-detail-title');let currentItem=null;
 const categories=new Map(),tasks=new Map();let active=groups.find(g=>g.name===selectedCategory)||groups[0];
 const compact=()=>directory.getBoundingClientRect().width<700;
 const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
 function showDetail(item,transition=false){
  currentItem=item;onSelect(active.name,item||null);tasks.forEach((button,record)=>{button.setAttribute('aria-pressed',String(record===item));button.setAttribute('aria-expanded',String(record===item));});
  detail.replaceChildren();detail.classList.toggle('is-open',!!item);
  if(!item){const empty=el('div',undefined,'responsibility-desk-empty');empty.append(icon(active.icon),el('h3','Explore a role'),el('p','Select a card for full duties, backup contacts and useful links.'));detail.append(empty);return;}
  const content=el('div',undefined,'responsibility-desk-content'),top=el('div',undefined,'responsibility-desk-detail-top'),close=el('button','×','responsibility-desk-close');close.type='button';close.setAttribute('aria-label','Close role details');close.onclick=()=>{if(mobileDetail.open)mobileDetail.close();else{showDetail(null);tasks.get(item)?.focus();}};top.append(el('span',active.name,'responsibility-desk-kicker'),close);
  const title=el('h3',item.title);title.id='responsibility-detail-title';title.tabIndex=-1;
  const contact=el('div',undefined,'responsibility-desk-contact');contact.append(el('span','Primary contact','responsibility-desk-label'),item.lead?.trim()?memberIdentity(item.lead):el('strong','Needs a lead','responsibility-desk-unassigned'));
  if(item.backup?.trim()){const backup=el('div',undefined,'responsibility-desk-backup');backup.append(el('span','Backup'),memberIdentity(item.backup));contact.append(backup);}
  content.append(top,title,contact,el('h4','Key responsibilities'),renderResponsibilityDuties(item.duties));
  if(item.cadence)content.append(el('h4','When'),el('p',item.cadence));
  const links=renderResponsibilityLinks(item.title,{openArea:openArea?((view,options)=>{if(mobileDetail.open)mobileDetail.close();openArea(view,options);}):undefined});if(links)content.append(links);detail.append(content);
  if(transition&&motion())content.classList.add('is-entering');
 }
 function choose(group,preferredTitle,transition=false){
  active=group;categories.forEach((button,record)=>button.setAttribute('aria-pressed',String(record===group)));list.replaceChildren();tasks.clear();list.setAttribute('aria-label',group.name);
  const heading=el('div',undefined,'responsibility-desk-list-heading'),labels=el('div');labels.append(el('h3',group.name),el('p',group.description));heading.append(labels,el('span',group.items.length+' roles','responsibility-desk-count'));list.append(heading);
  const cards=el('div',undefined,'responsibility-desk-rows');
  group.items.forEach((item,index)=>{
   const button=el('button',undefined,'responsibility-desk-task');button.type='button';button.setAttribute('aria-controls',detail.id);button.style.setProperty('--card-index',String(Math.min(index,5)));
   const title=el('span',item.title,'responsibility-desk-task-title'),summary=el('span',responsibilitySummary(item),'responsibility-card-summary'),footer=el('span',undefined,'responsibility-card-footer'),owner=el('span',undefined,'responsibility-desk-owner');
   if(item.lead?.trim())owner.append(memberIdentity(item.lead));else{owner.textContent='Needs a lead';owner.classList.add('is-unassigned');}
   const arrow=el('span','↗','responsibility-card-arrow');arrow.setAttribute('aria-hidden','true');footer.append(owner,arrow);button.append(title,summary,footer);
   button.onclick=()=>{showDetail(item,true);if(compact()){mobileDetail.replaceChildren(detail.firstElementChild);detail.classList.remove('is-open');mobileDetail.showModal();mobileDetail.querySelector('h3').focus();}};tasks.set(item,button);cards.append(button);
  });list.append(cards);if(transition&&motion())cards.classList.add('is-entering');showDetail(group.items.find(item=>item.title===preferredTitle)||(!compact()?group.items[0]:null),transition);
 }
 for(const activity of responsibilityActivities){
  const group=groups.find(g=>g.name===activity.name),button=el('button',undefined,'responsibility-desk-category');button.type='button';button.setAttribute('aria-controls',list.id);button.setAttribute('aria-pressed','false');button.disabled=!group;if(!group)button.dataset.unavailable='true';
  const name=el('span',activity.name,'responsibility-desk-category-name'),count=el('span',(group?.items.length||0)+' roles','responsibility-desk-count');button.append(icon(activity.icon),name,count);if(group){button.onclick=()=>choose(group,null,true);categories.set(group,button);}nav.append(button);
 }
 workspace.append(list,detail);layout.append(nav,workspace);directory.append(layout,mobileDetail);mobileDetail.addEventListener('close',()=>{const item=currentItem;showDetail(null);tasks.get(item)?.focus();});choose(active,selectedTitle,animate);
}
