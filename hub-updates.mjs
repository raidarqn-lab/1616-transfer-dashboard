const log=document.getElementById('hub-updates');
async function load(){
 if(!log.open)return;
 log.ontoggle=null;
 try{
  const {setupUpdates}=await import('./hub-versions.mjs?v=1');
  setupUpdates(log);
 }catch{
  log.querySelector('[data-failure]').hidden=false;
  log.querySelector('[data-retry]').onclick=load;
 }
}
log.ontoggle=load;
load();
