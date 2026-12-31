// The browser uses its own authenticated Hub session. No upload key or roster is persisted.
const copy={pl:["Odśwież wyniki","Co 2 min","Zaobserwowane VS","Przywożone","Sprawdzono","Brak importu VS w tym tygodniu","Importuj czas niedostępny","Odśwież nieudany","Przywóz częściowy","Odświeżanie"],

 en:['Refresh scores','Every 2 min','VS observed','Imported','Checked','No VS import this week','Import time unavailable','Refresh failed','Partial import','Refreshing…'],
 de:['Punkte aktualisieren','Alle 2 Min.','VS-Stand','Import','Geprüft','Kein VS-Import diese Woche','Importzeit nicht verfügbar','Aktualisierung fehlgeschlagen','Teilimport','Aktualisiere …'],
 fr:['Actualiser les scores','Toutes les 2 min','Relevé VS','Importé','Vérifié','Aucun import VS cette semaine','Heure d’import indisponible','Échec de l’actualisation','Import partiel','Actualisation…'],
 es:['Actualizar puntos','Cada 2 min','Datos VS','Importación','Consulta','Sin importación VS esta semana','Hora de importación no disponible','Error al actualizar','Importación parcial','Actualizando…'],
 pt:['Atualizar pontos','A cada 2 min','Dados VS','Importado','Verificado','Sem importação VS nesta semana','Hora de importação indisponível','Falha ao atualizar','Importação parcial','Atualizando…'],
 ar:['تحديث النقاط','كل دقيقتين','رصد VS','الاستيراد','آخر تحقق','لا يوجد استيراد VS هذا الأسبوع','وقت الاستيراد غير متاح','تعذّر التحديث','استيراد جزئي','جارٍ التحديث…'],
 'zh-CN':['刷新积分','每 2 分钟','VS 记录','已导入','已检查','本周暂无 VS 导入','无法获取导入时间','刷新失败','部分导入','正在刷新…'],
 'zh-TW':['更新積分','每 2 分鐘','VS 記錄','已匯入','已檢查','本週尚無 VS 匯入','無法取得匯入時間','更新失敗','部分匯入','更新中…'],
 vi:['Cập nhật điểm','Mỗi 2 phút','Ghi nhận VS','Đã nhập','Đã kiểm tra','Tuần này chưa nhập VS','Không có giờ nhập','Cập nhật thất bại','Nhập một phần','Đang cập nhật…'],
 ko:['점수 새로고침','2분마다','VS 기록','가져온 시각','확인 시각','이번 주 VS 가져오기 없음','가져온 시각 없음','새로고침 실패','일부만 가져옴','새로고침 중…']
};

const warningCopy={pl:["Sprawdź przeciwnika VS","W grze","HubCity in Germany","Sprawdź znacznik i serwer pod przeciwnikiem."],

 en:['Check VS opponent','In game','Hub','Check the tag and server under Opponent.'],
 de:['VS-Gegner prüfen','Im Spiel','Im Hub','Prüfe Kürzel und Server unter „Gegner“.'],
 fr:['Vérifier l’adversaire VS','En jeu','Hub','Vérifiez le tag et le serveur dans Adversaire.'],
 es:['Revisar rival VS','Juego','Hub','Comprueba la etiqueta y el servidor en Rival.'],
 pt:['Verificar adversário VS','Jogo','Hub','Confira a sigla e o servidor em Adversário.'],
 ar:['تحقق من خصم VS','في اللعبة','في المركز','تحقق من الوسم والخادم في قسم الخصم.'],
 'zh-CN':['核对 VS 对手','游戏','中心','请在对手设置中核对联盟简称和服务器。'],
 'zh-TW':['核對 VS 對手','遊戲','中心','請在對手設定中核對聯盟簡稱和伺服器。'],
 vi:['Kiểm tra đối thủ VS','Trong game','Hub','Kiểm tra thẻ và máy chủ trong mục Đối thủ.'],
 ko:['VS 상대 확인','게임','허브','상대 메뉴에서 태그와 서버를 확인하세요.']
};
export function opponentMismatch(observed,configured){
 return typeof observed==='string'&&/^[A-Z0-9]{1,12}$/.test(observed)&&observed!=='NVSP'&&
  typeof configured==='string'&&!!configured.trim()&&configured.trim().toUpperCase()!==observed;
}
export function readStamp(value,week){
 if(value?.week!==week)return undefined;
 if(value.latest===null)return null;
 const s=value.latest;
 if(!s||![s.observedAt,s.importedAt].every(x=>typeof x==='string'&&Number.isFinite(Date.parse(x))))return undefined;
 return {day:/^\d{4}-\d{2}-\d{2}$/.test(s.day)?s.day:'',observedAt:s.observedAt,importedAt:s.importedAt,partial:s.partial===true,
  observedOpponent:typeof value.observedOpponent==='string'?value.observedOpponent:null};
}

const liveCopy={pl:["Na żywo","Dzisiaj","Tydzień"],

 en:['Live','Today','Week'],de:['Live','Heute','Woche'],fr:['En direct','Aujourd’hui','Semaine'],
 pt:['Ao vivo','Hoje','Semana'],es:['En vivo','Hoy','Semana'],ar:['مباشر','اليوم','الأسبوع'],
 'zh-CN':['实时','今天','本周'],'zh-TW':['即時','今天','本週'],ko:['실시간','오늘','이번 주'],vi:['Trực tiếp','Hôm nay','Tuần']
};
function currentBoard(live,period,week){
 const board=live?.[period],today=new Date(Date.now()-7200000).toISOString().slice(0,10);
 const offset=(Date.parse(today)-Date.parse(week))/86400000;
 if(offset<0||offset>=6||board?.date!==(period==='day'?today:week)||
    !Number.isFinite(Date.parse(board.observedAt))||!Number.isFinite(Date.parse(board.importedAt)))return;
 return board;
}

export function mountVsSync({call,refresh,active,editing}){
 const make=tag=>document.createElement(tag);
 const bar=make('div'),button=make('button'),label=make('label'),auto=make('input'),interval=make('span'),status=make('span');
 bar.className='vs-sync';bar.hidden=true;bar.setAttribute('translate','no');
 button.type='button';auto.type='checkbox';auto.autocomplete='off';auto.checked=true;
 status.setAttribute('role','status');
 label.append(auto,interval);bar.append(button,label,status);
 document.getElementById('directory-status').before(bar);
 const warning=make('div');
 warning.setAttribute('role','alert');warning.hidden=true;bar.append(warning);
 let week='',generation=0,busy=false,stamp,checked,error=false,timer,configured;
 let live,entries=[],formatScore,expiry;
 function renderLive(){
  const [badge]=liveCopy[document.documentElement.lang]||liveCopy.en;
  const boards={day:currentBoard(live,'day',week),week:currentBoard(live,'week',week)};
  for(const item of entries){
   const {target,cell,uid,period,date}=item,board=boards[period];
   const score=board?.date===date&&typeof uid==='string'&&/^[0-9]{1,32}$/.test(uid)?board?.scores?.[uid]:undefined;
   const movement=cell.querySelector?.('.vs-day-movement');
   if(!Number.isSafeInteger(score)||score<0){
    if(!item.original)continue;
    item.update?.clear();item.update=null;
    if(period==='day'){
     cell.dataset.vsScoreMissing='true';cell.classList.add('score-missing');
     target.replaceChildren(movement||'—');
     if(movement)target.setAttribute('aria-description',movement.textContent);
    }else target.replaceChildren(...item.original.nodes);
    cell.title=item.original.title;
    if(item.original.label)target.setAttribute('aria-label',item.original.label);
    delete cell.dataset.liveScore;
    item.original=null;
    continue;
   }
   item.original??={nodes:[...target.childNodes],title:cell.title,label:target.getAttribute('aria-label')};
   const {label}=item.original;
   const value=formatScore(score),tag=make('small');
   if(period==='day'){
    cell.dataset.vsScoreMissing='false';cell.classList.remove('score-missing');
    if(movement){cell.append(movement);target.removeAttribute('aria-description');}
   }
   tag.className='vs-live-badge';tag.textContent=badge;tag.setAttribute('translate','no');
   target.replaceChildren(value,' ',tag);
   cell.dataset.liveScore=String(score);
   cell.title='Scout · '+badge+' · '+new Date(board.observedAt).toLocaleString();
   if(label)target.setAttribute('aria-label',label+' · '+value+' '+badge);
   if(item.bindProtection){
    item.update??=item.bindProtection(score);
    item.update({score,title:cell.title,label:target.getAttribute('aria-label')});
   }
  }
 }
 function compare(){
  const observed=stamp?.observedOpponent;
  warning.hidden=!opponentMismatch(observed,configured);
  warning.replaceChildren();
  if(warning.hidden)return;
  const [title,game,hub,hint]=warningCopy[document.documentElement.lang]||warningCopy.en;
  const heading=make('strong'),a=make('bdi'),b=make('bdi');
  heading.textContent='⚠ '+title;a.textContent=observed;b.textContent=configured;
  warning.append(heading,' · '+game+' ',a,' · '+hub+' ',b,'. '+hint);
 }
 const visible=()=>week&&!bar.hidden&&!document.hidden&&active()&&!bar.closest('[hidden]');
 function paint(){
  compare();
  const lang=document.documentElement.lang||'en',c=copy[lang]||copy.en;
  const time=at=>new Date(at).toLocaleString(lang,{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  button.textContent=busy?c[9]:c[0];button.disabled=busy;
  interval.textContent=c[1];
  status.replaceChildren();
  function part(title,value){
   const group=make('span'),name=make('strong');
   name.textContent=title;
   group.append(name);
   if(value){
    const clock=make('time');
    clock.dateTime=new Date(value).toISOString();
    clock.textContent=time(value);
    group.append(' ',clock);
   }
   status.append(group);
  }
  if(error)part(c[7]);
  const [badge,day,weekly]=liveCopy[lang]||liveCopy.en;
  const d=currentBoard(live,'day',week),w=currentBoard(live,'week',week);
  if(d)part('Scout · '+day+' · '+Object.keys(d.scores||{}).length+' '+badge,d.observedAt);
  if(w)part('Scout · '+weekly+' · '+Object.keys(w.scores||{}).length+' '+badge,w.observedAt);
  if(stamp){
   const weekday=stamp.day?new Date(stamp.day+'T12:00:00Z').toLocaleString(lang,{weekday:'short',timeZone:'UTC'}):'';
   part([c[2],weekday].filter(Boolean).join(' '),stamp.observedAt);
   part(c[3],stamp.importedAt);
   if(stamp.partial)part(c[8]);
  }else if(!busy&&!d&&!w)part(stamp===null?c[5]:c[6]);
  if(checked)part(c[4],checked);
  bar.classList.toggle('vs-sync-warning',error||!!stamp?.partial);
 }
 function expireAtReset(){
  clearTimeout(expiry);
  if(!currentBoard(live,'day',week)&&!currentBoard(live,'week',week))return;
  expiry=setTimeout(()=>{
   live={week:currentBoard(live,'week',week)};
   renderLive();paint();expireAtReset();
  },86400000-(Date.now()-7200000)%86400000+10);
 }
 function schedule(){
  clearTimeout(timer);
  if(auto.checked&&visible())timer=setTimeout(()=>check('auto'),120000);
 }
 async function check(mode){
  if(busy||!visible())return;
  if(mode!=='open'&&editing(mode==='auto'))return schedule();
  const id=generation;
  busy=true;paint();
  try{
   let next,boards;
   try{
    const data=await call({action:'hub-content-list',kind:'vs-sync-status',week});
    next=readStamp(data,week);
    if(next!==undefined)boards=data.scoutLive;
   }
   catch{next=undefined;}
   if(id!==generation||!visible()||(mode==='auto'&&!auto.checked))return;
   if(mode!=='open'&&(mode==='manual'||next===undefined||JSON.stringify(next)!==JSON.stringify(stamp))){
    if(editing(mode==='auto'))return;
    if(!await refresh())throw Error('Refresh failed');
   }
   if(id!==generation||!visible())return;
   live=boards;
   expireAtReset();
   stamp=next;checked=Date.now();error=false;
  }catch{if(id===generation){error=true;live=undefined;}}
  finally{if(id===generation){busy=false;renderLive();paint();schedule();}}
 }
 function close(){
  clearTimeout(expiry);live=undefined;renderLive();entries=[];
  generation++;week='';busy=false;bar.hidden=true;clearTimeout(timer);
  stamp=checked=configured=undefined;error=false;compare();
 }
 button.onclick=()=>check('manual');
 auto.onchange=schedule;
 document.addEventListener('visibilitychange',()=>{
  if(visible()&&!busy&&(!checked||(auto.checked&&Date.now()-checked>=120000)))check(checked?'auto':'open');
  else schedule();
 });
 window.addEventListener('nova-language-change',()=>{paint();renderLive();});
 window.addEventListener('nova-records-open',e=>{if(!e.detail?.duel)close();});
 window.addEventListener('nova-vs-close',close);
 return {bind(value,cells,format){
  if(value!==week||!week)return;
  entries=cells;formatScore=format;renderLive();
 },opponent(value,tag){
  if(value!==week||!week)return;
  configured=tag;compare();
 },open(value){
  if(value===week)return;
  close();week=value;bar.hidden=false;check('open');
 }};
}
