import {delta,notifications,polledSnapshot} from './changes.mjs';
import {m as setLanguage,u as locale} from './dates-BUquLauv.js';
const labels={
"zh-CN":[
  "下载副本",
  "重新加载",
  "放弃未保存的更改？",
  "保存失败。请先下载更改再重新加载。"
],
"zh-TW":[
  "下載副本",
  "重新載入",
  "放棄未儲存的更改？",
  "儲存失敗。請先下載更改再重新載入。"
],

 en:['Download copy','Reload','Discard unsaved changes?','Could not save. Download your changes before reloading.'],
 de:['Kopie herunterladen','Neu laden','Änderungen verwerfen?','Speichern fehlgeschlagen. Vor dem Neuladen Änderungen herunterladen.'],
 fr:['Télécharger une copie','Recharger','Ignorer les modifications ?','Échec de l’enregistrement. Téléchargez vos modifications avant de recharger.'],
 es:['Descargar copia','Recargar','¿Descartar los cambios?','Error al guardar. Descarga tus cambios antes de recargar.'],
 'pt-BR':['Baixar cópia','Recarregar','Descartar alterações?','Falha ao salvar. Baixe suas alterações antes de recarregar.'],
 ko:['사본 다운로드','새로고침','변경 사항을 취소할까요?','저장 실패. 새로고침하기 전에 변경 사항을 다운로드하세요.'],
 vi:['Tải bản sao','Tải lại','Bỏ thay đổi chưa lưu?','Lưu thất bại. Tải thay đổi xuống trước khi tải lại.'],
 ar:['تنزيل نسخة','تحديث','تجاهل التغييرات غير المحفوظة؟','تعذر الحفظ. نزّل تغييراتك قبل تحديث الصفحة.']
};
const t=key=>(labels[locale()]||labels.en)[['portal.download','portal.reload','portal.discard','portal.error'].indexOf(key)];
const status=document.getElementById('sync');
let port,revision,rosterRevision=0,current,listener,visible=false,nextId=0,pending=0,failed=false,polling=false;
let queue=Promise.resolve();
const requests=new Map();
const ready=new Promise((resolve,reject)=>{
 const timeout=setTimeout(()=>reject(Error('Open PvP Events from Alliance Hub.')),15000);
 function receive(event){
  if(event.source!==parent||event.origin!==location.origin||event.data?.type!=='nvsp:portal'||!event.ports[0])return;
  window.removeEventListener('message',receive);clearTimeout(timeout);
  port=event.ports[0];
  port.onmessage=({data})=>{
   if(data.type==='visible'){visible=data.value;if(visible)poll();return;}
   if(data.type==='refresh'){poll();return;}
   if(data.type==='language'){setLanguage(data.value,{persistRemote:false});return;}
   const done=requests.get(data.id);
   if(done){requests.delete(data.id);done(data);}
  };
  resolve(event.data.profile);
 }
 window.addEventListener('message',receive);
 if(parent!==window)parent.postMessage('nvsp:ready',location.origin);
});
export async function profile(){return ready;}
export async function language(){/* Portal locale is authoritative on the next login. */}
function request(type,values={}){
 return new Promise((resolve,reject)=>{
  const id=++nextId;
  const timeout=setTimeout(()=>{requests.delete(id);reject(Error('Connection timed out'));},35000);
  requests.set(id,({result,error})=>{
   clearTimeout(timeout);
   if(error||!result)reject(Error('Could not access the planner.'));
   else resolve(result);
  });
  port.postMessage({id,type,...values});
 });
}
const snapshot=({revision:_,rosterRevision:ignored,...data},defaults)=>({...data,settings:{...defaults,...data.settings}});
let defaults;
export async function load(initial){
 defaults=initial.settings;
 const data=await request('load');
 if(!data.players||!data.events||!Array.isArray(data.audit))throw Error('Invalid planner response');
 revision=data.revision;rosterRevision=data.rosterRevision??0;
 current=snapshot(data,defaults);
 return current;
}
async function poll(){
 if(!listener||!visible||!revision||polling||pending||failed)return;
 polling=true;
 const before=revision;
 try{
  const data=await request('load',{revision,rosterRevision});
  if(pending||failed||revision!==before)return;
  const next=polledSnapshot(current,data,revision,rosterRevision,defaults);
  if(!next)return;
  const updates=notifications(current,next);
  current=next;revision=data.revision;rosterRevision=data.rosterRevision??0;
  for(const msg of updates)listener(msg);
 }catch{/* Read-only polling retries. Writes always surface failures. */}
 finally{polling=false;}
}
export function listen(callback){
 listener=callback;
 const timer=setInterval(poll,20000);
 return ()=>{clearInterval(timer);listener=null;};
}
function recovery(){
 failed=true;
 const root=document.getElementById('root');root.inert=true;
 const download=document.createElement('button'),reload=document.createElement('button');
 download.className=reload.className='btn';
 download.textContent=t('portal.download');reload.textContent=t('portal.reload');
 download.onclick=()=>{
  const a=document.createElement('a');
  a.download='NvSP-unsaved.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(current)],{type:'application/json'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
 };
 reload.onclick=()=>{if(confirm(t('portal.discard'))){failed=false;location.reload();}};
 status.replaceChildren(t('portal.error'),download,reload);
}
export function save(previous,next){
 const patch=delta(previous,next);
 if(!Object.keys(patch).length)return Promise.resolve();
 current=next;pending++;
 const job=queue.then(async()=>{
  if(failed)return;
  const data=await request('save',{patch,revision});
  if(data.conflict||data.revision!==revision+1)throw Error(t('portal.error'));
  revision=data.revision;
 }).catch(error=>{recovery();throw error;}).finally(()=>{pending--;});
 queue=job.catch(()=>{});
 return job;
}
window.addEventListener('beforeunload',event=>{
 if(pending||failed){event.preventDefault();event.returnValue='';}
});
export async function preview(id){return current.events[id];}
export async function backup(){
 await queue;
 if(failed)throw Error(t('portal.error'));
 return {...current,players:Object.values(current.players),events:Object.values(current.events),users:[],invites:[]};
}

// Route member links through the authenticated parent. Direct planner routes
// remain available for detailed statistics and unlinked historical players.
document.addEventListener('click',event=>{
 if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 const href=event.target.closest?.('a')?.getAttribute('href');
 if(!href?.startsWith('#/player/'))return;
 const uid=decodeURIComponent(href.slice(9));
 if(!Object.hasOwn(current?.players||{},uid))return;
 event.preventDefault();
 parent.postMessage({type:'nvsp:member',uid},location.origin);
},true);
