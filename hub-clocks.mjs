// One clock per document, including when records are opened after the hub shell.
let started=false;
export function startHubClocks(){
 if(started)return;started=true;
 const server=document.getElementById('server-time'),local=document.getElementById('local-time');
 const serverFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'UTC',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
 const localFormat=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZoneName:'short'});
 const update=()=>{if(document.hidden)return;const now=new Date();if(server)server.textContent=serverFormat.format(now)+' UTC';if(local)local.textContent=localFormat.format(now);};
 update();setInterval(update,1000);document.addEventListener('visibilitychange',update);
}
