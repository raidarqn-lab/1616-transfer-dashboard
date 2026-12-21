// Only the selected category, current result set and aggregate counts are
// exported. References used for deduplication never leave this function.
import {claimOrder} from './reward-claims.mjs?v=1';

const categories={party:'Alliance Parties',gift:'Lucky Gifts',fireworks:'Fireworks'};
const text=value=>typeof value==='string'
  ?value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,'').trim():'';
const utc=ms=>new Date(ms).toISOString().replace('T',' ').replace(/(\.000)?Z$/,'');
const uid=value=>typeof value==='string'&&/^\d{1,32}$/.test(value)?value:'';
const count=n=>Number.isSafeInteger(n)&&n>=0?n:null;
const labelKeys=['Rewards','Alliance Hub','First observed','Selected','Page','Details','Record','Records',
 'Claim order','List position','Recipients','Claims by player','Claims','Timed lists','First without ties',
 'Equal times share a place.','Partial records combined. Order unknown.','List order only. Claim times are incomplete.',
 'Tied','Player','UID','UTC','Type','Game time','Diamonds','Bonus','Double','Unknown','Shared by','Hosted by'];

export function rewardSelection({category,lists,selected,players},i18n=globalThis.NovaHubI18n){
 if(!Object.hasOwn(categories,category)||!selected?.ref||!Array.isArray(lists)||!Array.isArray(players))
  throw Error('Invalid selection');
 const t=key=>i18n?.t(key)||key;
 const labels=Object.fromEntries(labelKeys.map(key=>[key,t(key)]));
 const unique=new Map(lists.map(l=>[l.ref,l]));
 if(!unique.has(selected.ref))throw Error('Unknown record');
 const totals=players.map(p=>({name:text(p.name),uid:uid(p.uid),total:count(p.total),
  timed:count(p.timed),first:p.timed?count(p.first):null}));
 const byUID=new Map(totals.map(p=>[p.uid,p.total]));
 let active;
 const records=[...unique.values()].map((list,i)=>{
  if(!list.ref||list.category!==category||!Number.isSafeInteger(list.observed)||list.observed<1||
     !Array.isArray(list.claims)||!list.claims.length||list.claims.length>200)
   throw Error('Invalid record');
  const ids=new Set();
  const rows=claimOrder(list).map(r=>{
   const id=uid(r.uid);
   if(!id||ids.has(id))throw Error('Invalid player');
   ids.add(id);
   const time=count(r.time),absolute=time!=null&&category!=='party'&&time>=1500000000000;
   return {uid:id,name:text(r.name),rank:r.rank??null,tie:r.tied?labels.Tied:'',
    position:r.position??null,claims:byUID.get(id)??null,
    utc:absolute?utc(time):'',game:time!=null&&!absolute?String(time):'',
    diamonds:category==='gift'?count(r.diamonds):null,
    bonus:r.double===true?labels[category==='party'?'Bonus':'Double']:''};
  });
  const timed=rows[0].rank!=null;
  const record={index:i+1,observed:utc(list.observed*1000),label:t(text(list.label)),
   sender:text(list.sender),senderUid:uid(list.senderUid),rows,capacity:count(list.capacity),
   note:labels[timed?'Equal times share a place.':list.fragments?'Partial records combined. Order unknown.':
    'List order only. Claim times are incomplete.']};
  if(list.ref===selected.ref)active=record;
  return record;
 });
 return {title:t(categories[category]),owner:labels[category==='party'?'Hosted by':'Shared by'],
  category,labels,rtl:i18n?.language==='ar',active,records,totals};
}

function workbook(spec){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./reward-export-worker.mjs?v=1',import.meta.url),{type:'module'});
  const done=bytes=>{
   worker.terminate();clearTimeout(timer);
   if(bytes instanceof ArrayBuffer&&bytes.byteLength)
    resolve(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
   else reject(Error('Export failed.'));
  };
  const timer=setTimeout(()=>done(),60000);
  worker.onmessage=e=>done(e.data);
  worker.onerror=worker.onmessageerror=()=>done();
  try{worker.postMessage(spec);}catch{done();}
 });
}

export async function downloadRewards(format,data){
 if(!['xlsx','pdf','png','jpg'].includes(format))throw Error('Unknown export format');
 const spec=rewardSelection(data);
 const blob=format==='xlsx'?await workbook(spec):
  await (await import('./reward-export-art.mjs?v=1')).renderReward(format,spec);
 if(!blob?.size)throw Error('Export failed.');
 const file='Nova-Sapphire-Rewards-'+spec.category+'-'+spec.active.observed.replace(/[ :]/g,'-')+'-UTC.'+format;
 const link=document.createElement('a'),url=URL.createObjectURL(blob);
 link.download=file;link.href=url;document.body.append(link);
 try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 return file;
}
