// Inherit the portal palette before the planner paints, without reloading a draft.
(()=>{
 if(parent===window)return;
 try{if(parent.location.origin!==location.origin)return;}catch{return;}
 const root=document.documentElement;
 function sync(){
  const host=parent.document.documentElement;
  root.dataset.hubTheme=host.dataset.hubTheme;
  const palette=parent.getComputedStyle(host);
  for(const key of palette){
   if(key.startsWith('--portal-'))root.style.setProperty(key,palette.getPropertyValue(key));
  }
 }
 sync();
 parent.addEventListener('nova-theme-change',sync);
 window.addEventListener('pagehide',event=>{
  if(!event.persisted)parent.removeEventListener('nova-theme-change',sync);
 });
})();
