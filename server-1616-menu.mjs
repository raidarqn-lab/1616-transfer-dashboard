// The canonical entry is handled by setupSidebar. Team buttons are created
// after the authorized standings arrive, so they use the controller directly.
export function setup1616Menu({loadBoard,openTeam}){
 const menu=document.getElementById('hub-server-1616-menu');
 const all=menu.querySelector('[data-hub-view="server-1616"]');
 const teams=menu.querySelector('[data-server-teams]');
 const status=menu.querySelector('[data-server-status]');
 const retry=menu.querySelector('[data-server-retry]');
 let selected=null,version=0,pending=false,loadedAt=0,denied=false;
 function message(text='',canRetry=false){
  status.textContent=text;
  status.hidden=!text;
  retry.hidden=!canRetry;
 }
 function select(id){
  selected=id==null?null:String(id);
  for(const button of [all,...teams.children]){
   const active=selected===(button.dataset.serverTeam??'');
   button.classList.toggle('active',active);
   if(active)button.setAttribute('aria-current','page');
   else button.removeAttribute('aria-current');
  }
 }
 function clear(accessDenied=false){
  ++version;
  pending=false;
  loadedAt=0;
  denied=accessDenied;
  if(teams.contains(document.activeElement)||document.activeElement===retry)all.focus({preventScroll:true});
  teams.replaceChildren();
  message(denied?'Access denied':'');
  select(null);
 }
 function update(rows){
  if(!Array.isArray(rows))throw Error('Unavailable');
  ++version;
  pending=false;
  denied=false;
  loadedAt=Date.now();
  const focused=teams.contains(document.activeElement)?document.activeElement.dataset.serverTeam:null;
  const buttons=new Map();
  for(const row of rows.filter(row=>row?.id!=null&&row.rank>=1&&row.rank<=6).sort((a,b)=>a.rank-b.rank)){
   const id=String(row.id);
   const label=[row.tag,row.name].filter(Boolean).join(' · ');
   if(id.startsWith('rank-')||!id||!label||buttons.has(id))continue;
   const button=document.createElement('button');
   button.type='button';
   button.dataset.serverTeam=id;
   button.title=label;
   const rank=document.createElement('bdi'),name=document.createElement('span');
   rank.textContent=String(row.rank);
   name.dir='auto';
   name.textContent=label;
   button.append(rank,name);
   button.onclick=()=>openTeam(id);
   buttons.set(id,button);
   if(buttons.size===6)break;
  }
  teams.replaceChildren(...buttons.values());
  message(buttons.size?'':'No results');
  select(selected);
  if(focused!=null)(buttons.get(focused)||all).focus({preventScroll:true});
 }
 async function load(){
  if(!menu.open||pending||denied||(loadedAt&&Date.now()-loadedAt<30000))return;
  const ticket=++version;
  pending=true;
  if(document.activeElement===retry)all.focus({preventScroll:true});
  message(teams.childElementCount?'':'Loading…');
  try{
   const rows=await loadBoard();
   if(ticket===version)update(rows);
  }catch(error){
   if(ticket!==version)return;
   pending=false;
   if(error?.status===401||error?.status===403){
    clear(true);
   }else message('Unavailable',true);
  }
 }
 retry.onclick=load;
 menu.addEventListener('toggle',load);
 if(menu.open)void load();
 return {select,update,clear};
}
