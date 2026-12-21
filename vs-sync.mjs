// The browser uses its own authenticated Hub session. No upload key or roster is persisted.
const copy={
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

const warningCopy={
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

export function mountVsSync({call,refresh,active,editing}){
 const make=tag=>document.createElement(tag);
 const bar=make('div'),button=make('button'),label=make('label'),auto=make('input'),interval=make('span'),status=make('span');
 bar.className='vs-sync';bar.hidden=true;bar.setAttribute('translate','no');
 button.type='button';auto.type='checkbox';auto.autocomplete='off';auto.checked=false;
 status.setAttribute('role','status');
 label.append(auto,interval);bar.append(button,label,status);
 document.getElementById('directory-status').before(bar);
 const warning=make('div');
 warning.setAttribute('role','alert');warning.hidden=true;bar.append(warning);
 let week='',generation=0,busy=false,stamp,checked,error=false,timer,configured;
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
  if(stamp){
   const weekday=stamp.day?new Date(stamp.day+'T12:00:00Z').toLocaleString(lang,{weekday:'short',timeZone:'UTC'}):'';
   part([c[2],weekday].filter(Boolean).join(' '),stamp.observedAt);
   part(c[3],stamp.importedAt);
   if(stamp.partial)part(c[8]);
  }else if(!busy)part(stamp===null?c[5]:c[6]);
  if(checked)part(c[4],checked);
  bar.classList.toggle('vs-sync-warning',error||!!stamp?.partial);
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
   let next;
   try{next=readStamp(await call({action:'hub-content-list',kind:'vs-sync-status',week}),week);}
   catch{next=undefined;}
   if(id!==generation||!visible()||(mode==='auto'&&!auto.checked))return;
   if(mode!=='open'&&(mode==='manual'||next===undefined||JSON.stringify(next)!==JSON.stringify(stamp))){
    if(editing(mode==='auto'))return;
    if(!await refresh())throw Error('Refresh failed');
   }
   if(id!==generation||!visible())return;
   stamp=next;checked=Date.now();error=false;
  }catch{if(id===generation)error=true;}
  finally{if(id===generation){busy=false;paint();schedule();}}
 }
 function close(){
  generation++;week='';busy=false;bar.hidden=true;clearTimeout(timer);
  stamp=checked=configured=undefined;error=false;compare();
 }
 button.onclick=()=>check('manual');
 auto.onchange=schedule;
 document.addEventListener('visibilitychange',()=>{
  if(visible()&&!checked&&!busy)check('open');
  else schedule();
 });
 window.addEventListener('nova-language-change',paint);
 window.addEventListener('nova-records-open',e=>{if(!e.detail?.duel)close();});
 window.addEventListener('nova-vs-close',close);
 return {opponent(value,tag){
  if(value!==week||!week)return;
  configured=tag;compare();
 },open(value){
  if(value===week)return;
  close();week=value;bar.hidden=false;check('open');
 }};
}
