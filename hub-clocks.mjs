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
export function clockFormats(language, timeZone, weekday){
 return {
  time:new Intl.DateTimeFormat(language,{timeZone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}),
  date:new Intl.DateTimeFormat(language,{timeZone,weekday,month:'short',day:'numeric'})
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
 const panel=byId("regional-times");
 if(panel && !panel.showPopover){
  panel.hidden=true;
  panel.previousElementSibling.disabled=true;
 }
 const regions=panel?.showPopover ? regionalClocks(panel,update) : null;
 function update(opening=false){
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
  regions?.update(now,write,opening);
 }
 function configure(){
  const language=document.documentElement.lang||'en';
  game=clockFormats(language,serverClock.resolvedOptions().timeZone);
  device=clockFormats(language);
  regions?.configure(language);
  update();
 }
 configure();
 setInterval(update,1000);
 document.addEventListener('visibilitychange',configure);
 window.addEventListener('nova-language-change',configure);
}

const zones=['Asia/Ho_Chi_Minh','Asia/Seoul','America/Chicago','Europe/Berlin'];
const regionLabels={pl:["Wietnam","Korea","Środkowe USA","Niemcy"],

 en:['Vietnam','Korea','Central US','Germany'],
 de:['Vietnam','Korea','US-Zentralzeit','Deutschland'],
 es:['Vietnam','Corea','Centro de EE. UU.','Alemania'],
 pt:['Vietnã','Coreia','Centro dos EUA','Alemanha'],
 fr:['Vietnam','Corée','Centre des États-Unis','Allemagne'],
 vi:['Việt Nam','Hàn Quốc','Miền Trung Hoa Kỳ','Đức'],
 ko:['베트남','한국','미국 중부','독일'],
 ar:['فيتنام','كوريا','وسط الولايات المتحدة','ألمانيا'],
 'zh-CN':['越南','韩国','美国中部','德国'],
 'zh-TW':['越南','韓國','美國中部','德國']
};

function regionalClocks(panel,refresh){
 const trigger=panel.previousElementSibling;
 let rows=[];
 function position(opening=false){
  if(opening!==true&&!panel.matches(':popover-open'))return;
  const rect=trigger.getBoundingClientRect();
  const width=Math.min(innerWidth-16,Math.max(320,rect.width));
  const left=Math.max(8,Math.min(innerWidth-width-8,rect.left+(rect.width-width)/2));
  Object.assign(panel.style,{width:width+'px',left:left+'px',top:rect.bottom+6+'px',maxHeight:Math.max(0,innerHeight-rect.bottom-14)+'px'});
 }
 panel.addEventListener('beforetoggle',event=>{
  if(event.newState==="open"){position(true);refresh(true);}
 });
 panel.addEventListener('toggle',position);
 window.addEventListener('resize',position);
 return {
  configure(language){
   const labels=regionLabels[language]||regionLabels[language.split('-')[0]]||regionLabels.en;
   rows=zones.map((timeZone,index)=>{
    const row=document.createElement('div'),date=document.createElement('small'),time=document.createElement('time');
    row.append(labels[index],date,time);
    return {row,date,time,format:clockFormats(language,timeZone,'short')};
   });
   panel.replaceChildren(...rows.map(item=>item.row));
   position();
  },
  update(now,write,opening){
   if(!opening&&!panel.matches(':popover-open'))return;
   for(const {time,date,format} of rows){
    write(time,format.time.format(now));
    write(date,format.date.format(now));
   }
  }
 };
}
