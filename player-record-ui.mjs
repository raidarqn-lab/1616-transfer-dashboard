const el=(tag,text,className)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(className)n.className=className;return n;};
export const fullNumber=value=>value===null||value===undefined||value===''||!Number.isFinite(Number(value))?'—':Math.round(Number(value)).toLocaleString();
export function canLeaveRecord(root,proceed){
 if(root.querySelector('form[data-record-saving="true"]'))return false;
 if(!root.querySelector('form[data-record-dirty="true"]'))return true;
 const dialog=root.closest('dialog')||root;dialog.querySelector('.record-leave-warning')?.remove();
 const warning=el('div',null,'record-leave-warning');warning.setAttribute('role','alert');warning.append(el('strong','You have unsaved changes.'));
 const keep=el('button','Keep Editing'),discard=el('button','Discard Changes');keep.type=discard.type='button';keep.className='primary';keep.onclick=()=>warning.remove();discard.onclick=()=>{root.querySelectorAll('form[data-record-dirty]').forEach(f=>delete f.dataset.recordDirty);warning.remove();proceed?.();};warning.append(keep,discard);dialog.querySelector('.player-header')?.after(warning);keep.focus();return false;
}
export function recordIcon(key){
 const paths={stars:'M12 2l3 6.3 7 .9-5 4.9 1.2 7L12 18l-6.2 3.1 1.2-7-5-4.9 7-.9Z',ranking:'M3 20h18M5 16v-4h3v4M11 16V4h3v12M17 16V8h3v8',penalties:'M12 2 3 6v6c0 5 5 8 9 10 4-2 9-5 9-10V6L12 2Z M12 7v5 M12 16h.01',all:'M4 3h16v18H4z M8 7h8 M8 11h8 M8 15h5',squads:'M3 4h18v16H3z M7 8h4v5H7z M14 8h4 M14 12h4 M7 16h11',vs:'m4 3 16 18 M20 3 4 21 M3 15l6 6 M15 21l6-6',donations:'M4 8h16v13H4z M3 5h18v4H3z M12 5v16 M12 5C3-3 1 8 12 5 M12 5c9-8 11 3 0 0',desert_storm:'M3 6h18 M5 10h14 M8 14h10 M10 18h4',canyon_storm:'m2 18 6-12 4 7 4-10 6 15H2',bounties:'M12 2v4 M12 18v4 M2 12h4 M18 12h4 M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',trains:'M6 3h12v14H6z M6 10h12 M12 3v7 M8 17l-3 4 M16 17l3 4 M8 14h1 M15 14h1',season:'M5 22V3h14l-3 5 3 5H5',contributions:'M3 21h18 M5 21V12h4v9 M10 21V7h4v14 M15 21V3h4v18',hr:'M8 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M2 21v-4a6 6 0 0 1 12 0v4 M16 5a3 3 0 0 1 0 6 M17 14a5 5 0 0 1 5 5v2',server_plans:'M4 3h16v18H4z M8 7h8 M8 12h8 M8 17h4',reports:'M4 3v18h18 M8 16l4-6 4 3 5-7'};
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.6','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[key]||paths.all);svg.append(path);return svg;
}
export function recordMetrics(profile){
 const row=el('div',null,'record-metrics');
 for(const [label,value,note] of [['Total Hero Power',profile.power==null?null:Number(profile.power)*1e6,'Server record'],['Game Power',profile.gamePower,'Overall power'],['Kills',profile.kills,'Recorded total'],['Headquarters',profile.hqLevel,'HQ level']]){const card=el('div',null,'record-metric');card.append(el('span',label),el('strong',fullNumber(value)),el('small',note));row.append(card);}return row;
}
function linkedAccounts(root,profile,accounts){
 if(!Array.isArray(accounts)||accounts.length<2||!accounts.some(p=>p.key===profile.key))return;
 const section=el('section',null,'record-linked-accounts');
 section.append(el('h3','Main & alternate accounts'));
 const list=el('div');
 for(const member of accounts){
  const current=member.key===profile.key;
  const item=el(current?'div':'button'),name=el('strong',member.name);
  name.translate=false;
  const role=el('span',member.main?'Main':'Alt');
  const meta=el('small',[member.alliance,member.server&&'WZ '+member.server].filter(Boolean).join(' · '));
  meta.translate=false;
  const info=el('span');info.append(name,meta);
  item.append(role,info);
  if(current){
   item.setAttribute('aria-current','true');item.append(el('small','This profile'));
  }else{
   item.type='button';
   const arrow=el('span','→');arrow.setAttribute('aria-hidden','true');item.append(arrow);
   item.onclick=()=>{
    const open=()=>window.dispatchEvent(new CustomEvent('nova-search-player-open',{detail:{member:{...member}}}));
    if(canLeaveRecord(root,open))open();
   };
  }
  list.append(item);
 }
 section.append(list);return section;
}
export function refineRecordOverview(root,profile,full,openPassport){
 const heading=root.querySelector(':scope > h2'),edit=root.querySelector('.overview-edit'),toolbar=el('div',null,'record-section-heading');heading.before(toolbar);toolbar.append(heading,edit);
 const grid=root.querySelector('.player-info-grid');grid.classList.add('record-facts');
 // Key statistics are shown once, in the visual summary above.
 for(const pair of grid.querySelectorAll('dl>div')){const label=pair.querySelector('dt')?.textContent;if(['Hero power (M)','Kills','HQ','Game power'].includes(label))pair.remove();if(pair.querySelector('dd')?.textContent==='Not recorded')pair.classList.add('record-unreported');}
 const related=linkedAccounts(root,profile,full.linkedAccounts);if(related)grid.before(related);
 const passport=el('button',null,'record-passport-link');passport.type='button';const copy=el('span');copy.append(el('strong','Player Passport'),el('small','Squads, owned bases, coupons, growth & planning'));passport.append(recordIcon('squads'),copy,el('span','Explore →'));passport.onclick=openPassport;root.insertBefore(passport,grid);
 const access=el('details',null,'record-access');access.append(el('summary','Account Access'));const p=full.portalAccess;access.append(el('p',`Alliance Hub: ${p?.linked?p.allianceHub:'Not linked'} · Transfer Portal: ${p?.linked?p.transferPortal:'Not linked'}`));root.append(access);
}
