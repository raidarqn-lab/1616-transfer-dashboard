// Each hint is attached to a stable field or tab key, independent of the display language.
const tips={
 preferredLanguage:'Choose the language this player prefers for messages. Your own Hub language stays the same.',
 passportLocked:'Only leaders with permission to edit this player’s Passport can change this field.',
 aliases:'Add nicknames or short names, one per line. Leaders can find this player by any saved alias in the directory.',
 translatedName:'A translation of the in-game name. Use aliases for nicknames.',
 'Previous in-game names':'Former usernames help match older records to this player.',
 'Membership history':'Shows when the player left, was removed or rejoined an alliance. No entry means no event was recorded.',
 'Alliance rank':'Contacts shows the imported game rank when available. Edit the portal rank separately.',
 allianceRank:'Contacts uses the imported game rank when available. Portal rank is managed separately.',
 'Player UID':'The unique game account number stays the same when the player changes names.',
 homeServer:'The original server may differ from the current server.',
 power:'Enter total hero power in millions. For 162,800,000 enter 162.8.',
 profession:'Enter the level of the current profession, not the HQ level.',
 absences:'The palm appears during an absence and up to 14 days before it starts. Select it to see the dates.',
 hr:'Flag a note to show a warning on the profile. Removing the flag keeps the note.',
 penalties:'Flag a deduction to highlight it on the profile. Removing the flag keeps the deduction.',
 tags:'Descriptions apply to everyone. Notes belong to one player and one tag.',
 ranking:'Compare recent and lifetime scores. Open a breakdown to see how activities and penalties affect rank.',
 vs:'Select a day for details. A missing score is different from a recorded zero.',
 donations:'Only weekly totals count toward the weekly goal. Daily entries are not added again.',
 pvp:'Compare attendance with enrollment history to check missed events.',
 squads:'Use Growth Journal to compare snapshots and Planning & Alts to review alternate accounts.'
};
const tr=label=>window.NovaHubI18n?.t(label)||label;
let current,sequence=0;
export function profileHelp(key,label){
 if(!tips[key])return null;
 const button=document.createElement('button');
 button.type='button';
 button.className='pr-info';
 button.dataset.help=key;
 button.setAttribute('aria-label',tr('Details')+' · '+tr(label));
 button.innerHTML='<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="8"/><path stroke-linecap="round" d="M10 9v5m0-8v.3"/></svg>';
 let pinned=false,hideTimer;
 function open(){
  clearTimeout(hideTimer);
  if(current?.button===button)return;
  current?.close();
  const dialog=button.closest('dialog'),tip=document.createElement('div');
  tip.className='pr-tooltip';
  tip.setAttribute('role','tooltip');
  tip.id='profile-tip-'+(++sequence);
  tip.textContent=tr(tips[key]);
  tip.setAttribute('popover','manual');
  button.setAttribute('aria-describedby',tip.id);
  dialog.append(tip);
  tip.showPopover?.();
  const box=button.getBoundingClientRect(),rect=tip.getBoundingClientRect();
  const left=Math.max(10,Math.min(innerWidth-rect.width-10,box.left+box.width/2-rect.width/2));
  const top=box.bottom+rect.height+16<innerHeight?box.bottom+6:box.top-rect.height-6;
  tip.style.left=left+'px';
  tip.style.top=Math.max(8,top)+'px';
  const events=new AbortController(),options={capture:true,signal:events.signal};
  function close(){
   events.abort();clearTimeout(hideTimer);pinned=false;current=null;
   button.removeAttribute('aria-describedby');tip.remove();
  }
  current={button,close};
  tip.onpointerenter=()=>clearTimeout(hideTimer);
  tip.onpointerleave=leave;
  document.addEventListener('pointerdown',e=>{if(!button.contains(e.target)&&!tip.contains(e.target))close();},options);
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
  },options);
  document.addEventListener('scroll',e=>{
   if(!e.target.contains(button))return;
   const next=button.getBoundingClientRect();
   if(Math.abs(next.top-box.top)>3||Math.abs(next.left-box.left)>3)close();
  },options);
  window.addEventListener('resize',close,options);
  dialog.addEventListener('close',e=>{if(e.target===dialog)close();},options);
 }
 function leave(){
  if(!pinned&&!button.matches(':focus-visible'))hideTimer=setTimeout(()=>{if(current?.button===button)current.close();},140);
 }
 button.onpointerenter=e=>{if(e.pointerType!=='touch')open();};
 button.onpointerleave=leave;
 button.onfocus=open;
 button.onblur=()=>{if(current?.button===button)current.close();};
 button.onclick=e=>{
  e.stopPropagation();
  if(pinned){current?.close();return;}
  open();pinned=true;
 };
 return button;
}

export function explainProfileSection(heading,key,label){
 const tip=profileHelp(key,label);
 if(tip)heading.append(tip);
}
