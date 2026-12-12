// One clock per document, including when records are opened after the hub shell.
// IANA Etc/GMT offsets have reversed signs. The game uses UTC−2 year-round.
export const serverClock=new Intl.DateTimeFormat('en-CA',{
 timeZone:'Etc/GMT+2',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
});

export function utcOffset(minutesEast){
 const minutes=Math.abs(minutesEast);
 return 'UTC'+(minutesEast<0?'−':'+')+Math.floor(minutes/60)+(minutes%60?':'+String(minutes%60).padStart(2,'0'):'');
}

// Keep the two time scales directly comparable, even across a date boundary.
export function clockFormats(language, timeZone){
 return {
  time:new Intl.DateTimeFormat(language,{timeZone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}),
  date:new Intl.DateTimeFormat(language,{timeZone,month:'short',day:'numeric'})
 };
}

let started=false;
export function startHubClocks(){
 if(started)return;
 started=true;
 const byId=id=>document.getElementById(id);
 const server=byId('server-time'),local=byId('local-time');
 const serverDate=byId('server-date'),localDate=byId('local-date'),offset=byId('local-offset');
 const legacyLocal=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZoneName:'short'});
 const write=(node,value)=>{if(node&&node.textContent!==value)node.textContent=value;};
 let game,device;
 function update(){
  if(document.hidden)return;
  const now=new Date();
  if(!serverDate){
   write(server,serverClock.format(now));
   write(local,legacyLocal.format(now));
   return;
  }
  write(server,game.time.format(now));
  write(local,device.time.format(now));
  write(serverDate,game.date.format(now));
  write(localDate,device.date.format(now));
  write(offset,utcOffset(-now.getTimezoneOffset()));
 }
 function configure(){
  const language=document.documentElement.lang||'en';
  game=clockFormats(language,serverClock.resolvedOptions().timeZone);
  device=clockFormats(language);
  update();
 }
 configure();
 setInterval(update,1000);
 document.addEventListener('visibilitychange',configure);
 window.addEventListener('nova-language-change',configure);
}
