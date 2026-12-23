function el(tag,text){
 const node=document.createElement(tag);
 if(text)node.textContent=text;
 return node;
}
function button(label,click){
 const node=el('button',label);node.type='button';node.onclick=click;return node;
}
function identity(p){
 return [p.name,'WZ '+(p.server||'—'),p.alliance,p.sourceUid].filter(Boolean).join(' · ');
}
export function profileAlts(body,profile,full,call,draw){
 const heading=body.querySelector('.record-section-heading');
 const group=body.querySelector('.record-linked-accounts');
 if(group)heading.after(group);
 const manual=full.sharedPassport&&full.canEditPassportFields;
 if(!manual&&!full.canManageAlts)return;
 const passport=()=>draw('squads',{target:'add-alt'});
 const add=button('Add alt',manual?passport:open);
 add.className='profile-add-alt';
 const summary=el('section'),actions=el('div'),accounts=full.passportAccounts;
 summary.className='profile-accounts';
 const title=el('h3','Main & alternate accounts');
 summary.append(title,actions);
 if(manual){
  const labels=el('div');
  labels.append(el('strong',accounts?.isMainAccount===true?'Main account':accounts?.isMainAccount===false?'Alt account':'This profile'));
  const current=el('span',[profile.name,'WZ '+profile.server].join(' · '));current.translate=false;labels.append(current);
  if(accounts?.hasAlts)for(const a of accounts.alts||[]){
   const item=el('span',a.name+' · WZ '+a.server);item.translate=false;
   labels.append(el('strong','Other account'),item);
  }
  summary.append(labels);
  if(full.canManageAlts)actions.append(button('Find player to link',open));
 }
 actions.append(add);
 heading.after(summary);
 if(group){group.querySelector('h3')?.remove();summary.after(group);}
 function open(){
  if(body.querySelector('[data-record-saving=true]'))return;
  const existing=body.querySelector('.profile-alts');
  if(existing){existing.querySelector('input').focus();return;}
  const panel=el('section'),input=el('input'),results=el('div'),status=el('span');
  const main=full.linkedAccounts?.find(p=>p.main)||profile;
  const label=el('label','Find player to link'),scope=el('small','All servers');
  const close=button('Cancel',()=>{clearTimeout(timer);panel.remove();add.setAttribute('aria-expanded','false');add.focus();});
  let timer,ticket=0;
  input.type='search';input.placeholder='Search name, nickname, previous name or player ID';
  input.autocomplete='off';label.append(input);
  panel.className='profile-alts';status.setAttribute('role','status');
  const top=el('div');top.append(scope,close);

  panel.append(top,label,status,results);summary.after(panel);
  add.setAttribute('aria-expanded','true');input.focus();
  input.oninput=()=>{
   const id=++ticket,query=input.value.trim();
   clearTimeout(timer);results.replaceChildren();status.textContent='';
   if(query.length<2)return;
   status.textContent='Searching…';
   timer=setTimeout(async()=>{
    if(!panel.isConnected)return;
    try{
     const data=await call({action:'player-search',query,browse:true,directoryView:true,page:0,pageSize:25,sort:'name',filter:{mode:'all',children:[]}});
     if(id!==ticket||!panel.isConnected)return;
     const used=new Set([profile.key,...(full.linkedAccounts||[]).map(p=>p.key)]);
     for(const p of data.players){
      if(!p.key||!p.name||used.has(p.key))continue;
      used.add(p.key);
      const row=button(identity(p),()=>choose(p));row.translate=false;results.append(row);
     }
     status.textContent=results.childElementCount?'':'No matching players';
    }catch{if(id===ticket)status.textContent='Unable to search. Try again.';}
   },240);
  };
  function choose(p){
   const details=el('span'),select=el('select'),title=el('label','Main account'),alt=el('div'),info=el('span');
   for(const member of [main,p]){
    const option=el('option',member.name+' · WZ '+member.server);option.value=member.key;option.translate=false;select.append(option);
   }
   select.disabled=!!full.linkedAccounts?.length;
   details.translate=false;title.append(select,details);info.translate=false;
   alt.append(el('strong','Alt account'),info);
   select.onchange=()=>{details.textContent=identity(select.value===p.key?p:main);info.textContent=identity(select.value===p.key?main:p);};
   select.onchange();
   const save=button('Link accounts',async()=>{
    if(panel.dataset.recordSaving)return;
    panel.dataset.recordSaving='true';
    const controls=[...panel.querySelectorAll('button,input,select')].filter(c=>!c.disabled);
    controls.forEach(c=>c.disabled=true);status.textContent='Saving…';
    try{
     const result=await call({action:'profile',profileOperation:'link-alt',playerKey:profile.key,
      altKey:p.key,altName:p.name,altServer:p.server,expectedRevision:full.revision,
      mainKey:select.value,altRevision:full.altRevision,confirmed:true});
     if(!panel.isConnected)return;
     if(result.allowed===false){
      full.canManageAlts=false;full.linkedAccounts=[];
      delete panel.dataset.recordSaving;group?.remove();summary.remove();panel.replaceChildren(el('p','Access denied'));return;
     }
     if(!result.saved||![profile.key,p.key].every(key=>result.linkedAccounts?.some(a=>a.key===key)))throw Error();
     full.linkedAccounts=result.linkedAccounts;full.altRevision=result.altRevision;
     delete panel.dataset.recordSaving;draw('all');
     body.querySelector('.profile-add-alt')?.focus({preventScroll:true});
    }catch{
     delete panel.dataset.recordSaving;
     controls.forEach(c=>c.disabled=false);
     results.replaceChildren();status.textContent='Not saved. Reload the profile if it changed elsewhere.';
    }
   });
   save.className='primary';results.replaceChildren(title,alt,save);
   (select.disabled?save:select).focus();
  }
 }
}
