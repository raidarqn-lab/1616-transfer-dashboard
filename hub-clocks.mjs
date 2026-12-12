// One clock per document, including when records are opened after the hub shell.
// IANA Etc/GMT offsets have reversed signs. The game uses UTC−2 year-round.
export const serverClock=new Intl.DateTimeFormat('en-CA',{
 timeZone:'Etc/GMT+2',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
});
let started=false;
export function startHubClocks(){
 if(started)return;started=true;
 const server=document.getElementById('server-time'),local=document.getElementById('local-time');
 const localFormat=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZoneName:'short'});
 const update=()=>{if(document.hidden)return;const now=new Date();if(server)server.textContent=serverClock.format(now);if(local)local.textContent=localFormat.format(now);};
 update();setInterval(update,1000);document.addEventListener('visibilitychange',update);
}
