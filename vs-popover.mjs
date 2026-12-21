// Native popovers escape the table and banner clipping regions. Position the
// open panel against the trigger, including after a scroll or a narrow resize.
let sequence=0;
export function vsPopover(trigger,panel,{hover=false,end=false}={}){
 panel.classList.add('vs-popover');
 panel.popover='auto';
 panel.id='vs-popover-'+(++sequence);
 trigger.type='button';
 trigger.setAttribute('aria-controls',panel.id);
 trigger.setAttribute('aria-expanded','false');
 let timer,pinned=false;
 const open=()=>panel.matches(':popover-open');
 const position=()=>{
  const r=trigger.getBoundingClientRect();
  // Leave the trigger reachable on hover, even when neither side can fit
  // the entire guide. The panel already scrolls for longer translations.
  if(hover){
   const space=Math.max(r.top,innerHeight-r.bottom)-16;
   panel.style.maxHeight='min(75dvh,520px,'+Math.max(80,Math.floor(space))+'px)';
  }
  const w=panel.offsetWidth,h=panel.offsetHeight;
  const alignRight=end!==(document.dir==='rtl');
  panel.style.left=Math.max(10,Math.min(innerWidth-w-10,alignRight?r.right-w:r.left))+'px';
  panel.style.top=Math.max(10,Math.min(innerHeight-h-10,r.bottom+6+h<=innerHeight-10?r.bottom+6:r.top-h-6))+'px';
 };
 const hide=()=>{clearTimeout(timer);if(open())panel.hidePopover();};
 const show=()=>{
  clearTimeout(timer);
  if(!open()){panel.showPopover({source:trigger});position();}
 };
 panel.addEventListener('beforetoggle',event=>{
  const active=event.newState==='open';
  trigger.setAttribute('aria-expanded',String(active));
  if(!active)pinned=false;
 });
 panel.addEventListener('toggle',()=>{
  if(open()){
   position();window.addEventListener('resize',position);
   window.addEventListener('scroll',position,true);
  }else{
   window.removeEventListener('resize',position);
   window.removeEventListener('scroll',position,true);
  }
 });
 // An invoker is part of the light-dismiss boundary, including on touch.
 trigger.popoverTargetElement=panel;
 trigger.addEventListener('click',event=>{
  event.preventDefault();
  if(open()&&pinned)hide();
  else{show();pinned=true;}
 });
 const leave=()=>{
  clearTimeout(timer);
  timer=setTimeout(()=>{if(!pinned&&!panel.matches(':hover,:focus-within')&&!trigger.matches(':hover,:focus-visible'))hide();},140);
 };
 if(hover){
  trigger.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')show();});
  trigger.addEventListener('focus',()=>{if(trigger.matches(':focus-visible'))show();});
  panel.addEventListener('pointerenter',()=>clearTimeout(timer));
  for(const el of [trigger,panel])el.addEventListener('pointerleave',leave);
 }
 for(const el of [trigger,panel])el.addEventListener('focusout',event=>{
  if(event.relatedTarget&&event.relatedTarget!==trigger&&!panel.contains(event.relatedTarget))hide();
 });
 panel.addEventListener('click',event=>{if(event.target.closest('button'))hide();});
 return hide;
}
