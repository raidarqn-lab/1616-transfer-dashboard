// Public, read-only PvP lineup for shared links: pvp-share.html#<eventId>.
// No sign-in. The database function pvp_shared_event returns one event (mode, date, times, lineup, map)
// with name and avatar of its players only: no scores, results, registrations, attendance or power.
// The planner runs in preview mode: it shows that lineup and the map, nothing else, and cannot save.
import {plannerPath} from './pvp-events-beta.mjs';

export const shareEndpoint='https://dycbjythqwumyzseskfh.supabase.co/rest/v1/rpc/pvp_shared_event';
export const shareKey='sb_publishable_DPRrMoxgV0zEFoH9SKNZFQ_jde16Nzk';
const languages=['en','de','pt-BR','es','fr','ko','vi','ar','zh-CN','zh-TW'];

export function shareId(hash){
 const id=decodeURIComponent(String(hash||'').replace(/^#\/?/,'').split('/')[0]);
 return /^[A-Za-z0-9_-]{6,64}$/.test(id)?id:null;
}

export function shareLanguage(list){
 for(const raw of list||[]){
  const code=String(raw);
  if(languages.includes(code))return code;
  const base=code.split('-')[0];
  if(base==='pt')return 'pt-BR';
  if(base==='zh')return /TW|HK|MO|Hant/i.test(code)?'zh-TW':'zh-CN';
  if(languages.includes(base))return base;
 }
 return 'en';
}

const allowedEvent=['id','mode','date','times','teamIds','status','teams','maps'];
// Keep only lineup fields even if the server ever sent more; fill the planner's required lists.
export function shareSnapshot(data){
 if(!data||typeof data!=='object'||!data.event||typeof data.event!=='object')return null;
 const event={registrations:{},out:[],manual:[],noShows:[]};
 for(const key of allowedEvent)if(data.event[key]!==undefined)event[key]=data.event[key];
 if(!event.id||!event.teams)return null;
 const players={};
 for(const [uid,p] of Object.entries(data.players||{})){
  if(p&&typeof p.name==='string')players[uid]={uid,name:p.name,inAlliance:true,...(typeof p.avatarUrl==='string'?{avatarUrl:p.avatarUrl}:{})};
 }
 return {revision:1,rosterRevision:1,version:1,settings:{},players,events:{[event.id]:event},audit:[]};
}

export async function loadShare(id,fetcher=fetch){
 const response=await fetcher(shareEndpoint,{method:'POST',credentials:'omit',redirect:'error',
  headers:{'Content-Type':'application/json',apikey:shareKey},body:JSON.stringify({eid:id})});
 if(!response.ok)throw Error('Lineup could not be loaded');
 return shareSnapshot(await response.json());
}

export function setupShare(doc=document,win=window){
 const frame=doc.getElementById('share-frame'),note=doc.getElementById('share-note');
 const id=shareId(win.location.hash);
 const fail=text=>{frame.hidden=true;note.hidden=false;note.textContent=text;};
 if(!id)return fail('This link is incomplete.');
 const snapshot=loadShare(id).catch(()=>null);
 let port;
 win.addEventListener('message',async event=>{
  if(event.origin!==win.location.origin||event.source!==frame.contentWindow||event.data!=='nvsp:ready')return;
  const data=await snapshot;
  if(!data)return fail('This lineup is not available.');
  port?.close();
  const channel=new MessageChannel();port=channel.port1;
  port.onmessage=({data:request})=>{
   if(request?.type==='load')port.postMessage({id:request.id,result:request.revision===1?{revision:1,rosterRevision:1}:data});
   else port.postMessage({id:request?.id,error:true});
  };
  frame.contentWindow.postMessage({type:'nvsp:portal',profile:{id:'share',display_name:'',role:'viewer',preview:true,
   language:shareLanguage(win.navigator.languages)}},win.location.origin,[channel.port2]);
 });
 frame.src=plannerPath+'#/view/'+encodeURIComponent(id);
}

if(typeof document!=='undefined'&&document.getElementById('share-frame'))setupShare();
