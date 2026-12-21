// Only the selected category, current result set and aggregate counts are
// exported. References used for deduplication never leave this function.
import {msText,isObservation} from './reward-timing.mjs?v=1';
import {claimOrder} from './reward-claims.mjs?v=6';
import {dronePatterns} from './reward-events.mjs?v=1';
import {itemText,validRecord} from './reward-items.mjs?v=1';

const categories={party:'Alliance Parties',gift:'Lucky Gifts',fireworks:'Fireworks',dig:'Dig Rewards'};
const text=value=>typeof value==='string'
  ?value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,'').trim():'';
const utc=ms=>new Date(ms).toISOString().replace('T',' ').replace(/(\.000)?Z$/,'');
const uid=value=>typeof value==='string'&&/^\d{1,32}$/.test(value)?value:'';
const count=n=>Number.isSafeInteger(n)&&n>=0?n:null;
// Offers describe the event, not an individual claim. Preserve the numeric
// identity of each entry even when the item catalog has no display name.
function itemList(items,t,limit=16){
 if(items==null)return [];
 if(!Array.isArray(items)||items.length>limit)throw Error('Invalid rewards');
 return items.map(({type,id,quantity})=>{
  if(type>999||![type,id,quantity].every(n=>Number.isSafeInteger(n)&&n>0&&n<=1e9))throw Error('Invalid reward');
  return {type:String(type),id:String(id),quantity,
   label:itemText({type,id,quantity},t)};
 });
}
const itemSummary=items=>items.map(r=>r.label).join('   ·   ');
const bundleLabels=['Dig owner','Offered rewards','Claimed rewards','Remaining (estimate)','No claims','Item type','Item ID','Quantity','Reward'];
const labelKeys=['Claimed / recorded','Participation','Claims across loaded records','Rewards','Alliance Hub','First observed','Selected','Page','Details','Record','Records',
 'Claim order','List position','Recipients','Claims by player','Claims','Timed lists','First without ties',
 'Equal times share a place.','Partial records combined. Order unknown.','List order only. Claim times are incomplete.',
 'Tied','Player','UID','UTC','Type','Game time','Diamonds','Bonus','Double','Unknown','Shared by','Hosted by','Claim time (ms)','Scouts','Spread (ms)',
 'Median (ms)','Fastest (ms)','Time range (ms)','Timed claims','Time source','Receipt order','Observer delay',
 'Before share ≤ 1 s','Dispatches','95% range','Before share','No share observed','Uncertain order','Reward observed','Pool depleted',
 'Squads before the first observed share','Total','Dig timeline','Map appearance','Alliance share','Squad sent','Dig completed','Remaining (estimate)'];

function clockValues(row,t){
 return {ms:row.ms??null,display:row.ms==null?'':msText(row),basis:t(row.basis||'Unavailable'),
  observers:row.observers??null,spread:row.observers>1?row.spread:null};
}
function summaryTimes(p){
 return {rangeMs:p.timing?.range??null,medianMs:p.timing?.median??null,fastestMs:p.timing?.fastest??null,samples:p.timing?.samples??0,
  approx:p.timing?.estimated?'≈':''};
}
const categoryName=k=>k==='observer'?'Fireworks observations':categories[k];

export function rewardSelection({category,lists,selected,players,recorded},i18n=globalThis.NovaHubI18n){
 if(!Object.hasOwn(categories,category)||!selected?.ref||!Array.isArray(lists)||!Array.isArray(players))
  throw Error('Invalid selection');
 const t=key=>i18n?.t(key)||key;
 const dig=category==='dig',bundled=dig||category==='party';
 const labels=Object.fromEntries((bundled?[...labelKeys,...bundleLabels]:labelKeys).map(key=>[key,t(key)]));
 const unique=new Map(lists.map(l=>[l.ref,l]));
 const timeline=[];
 if(!unique.has(selected.ref))throw Error('Unknown record');
 const denominator=count(recorded)??[...unique.values()].filter(l=>l.claims?.length).length;
 const totals=players.map(p=>({name:text(p.name),uid:uid(p.uid),total:count(p.total),recorded:denominator,rate:denominator?p.total/denominator:null,
  timed:count(p.timed),first:p.timed?count(p.first):null}));
 const byUID=new Map(totals.map(p=>[p.uid,p.total]));
 let active;
 const records=[...unique.values()].map((list,i)=>{
  const offers=bundled?itemList(list.offers,t,32):[];
  if(!list.ref||!validRecord(list,category)||!Number.isSafeInteger(list.observed)||list.observed<1||list.claims.length>200)
   throw Error('Invalid record');
  if(dig)for(const [observer,trace] of (list.digTraces||[]).entries()){
   const signals=[];
   if(trace.mapMs!=null)signals.push({type:'Map appearance',atMs:trace.mapMs});
   for(const share of trace.shares)signals.push({...share,type:'Alliance share'});
   for(const move of trace.squads)signals.push({...move,type:'Squad sent'});
   if(trace.endMs!=null)signals.push({type:'Dig completed',atMs:trace.endMs});
   for(const row of signals.sort((a,b)=>a.atMs-b.atMs)){
    timeline.push({index:i+1,observer:observer+1,utc:utc(row.atMs),type:t(row.type),
     name:text(row.name),uid:uid(row.uid),ms:trace.mapMs==null?null:row.atMs-trace.mapMs});
   }
  }
  const ids=new Set();
  const rows=claimOrder(list).map(r=>{
   const id=uid(r.uid);
   if(!id||ids.has(id))throw Error('Invalid player');
   ids.add(id);
   const time=count(r.time),absolute=time!=null&&!bundled&&time>=1500000000000;
   const items=bundled?itemList(r.items,t):[];
   return {...clockValues(r,t),uid:id,name:text(r.name),rank:r.rank??null,tie:r.tied?labels.Tied:'',
    position:r.position??null,claims:byUID.get(id)??null,recorded:denominator,
    rate:denominator&&byUID.has(id)?byUID.get(id)/denominator:null,
    utc:absolute?utc(time):'',game:time!=null&&!absolute?String(time):'',
    diamonds:category==='gift'?count(r.diamonds):null,
    ...(bundled?{items,claimed:itemSummary(items)}:{}),
    bonus:r.double===true?labels[bundled?'Bonus':'Double']:''};
  });
  const timed=rows[0]?.rank!=null;
  const record={index:i+1,observed:utc(list.observed*1000),label:t(text(list.label)),
   sender:text(list.sender),senderUid:uid(list.senderUid),rows,capacity:count(list.capacity),
   ...(isObservation(list)?{remaining:count(list.remaining)}:{}),
   ...(dig?{sharedBy:text(list.sharedBy),sharedByUid:uid(list.sharedByUid)}:{}),
   ...(bundled?{remaining:count(list.remaining),offers,offered:itemSummary(offers)||labels.Unknown}:{}),
   note:labels[!rows.length?'No claims':timed?'Equal times share a place.':list.fragments?'Partial records combined. Order unknown.':
    'List order only. Claim times are incomplete.']};
  if(list.ref===selected.ref)active=record;
  return record;
 });
 return {title:t(isObservation(selected)?'Fireworks observations':categories[category]),observer:isObservation(selected),owner:labels[dig?'Dig owner':category==='party'?'Hosted by':'Shared by'],
  category,denominator,labels,rtl:i18n?.language==='ar',active,records,totals,
  ...(timeline.length?{timeline,dispatch:dronePatterns([...unique.values()]).map(p=>({
   ...p,uid:uid(p.uid),name:text(p.name),rate:p.comparable?p.fast/p.comparable:null,
   low:p.interval?.[0],high:p.interval?.[1]
  }))}:{})};
}

function workbook(spec){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./reward-export-worker.mjs?v=5',import.meta.url),{type:'module'});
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
  await (await import('./reward-export-art.mjs?v=3')).renderReward(format,spec);
 if(!blob?.size)throw Error('Export failed.');
 const file='Nova-Sapphire-Rewards-'+spec.category+'-'+spec.active.observed.replace(/[ :]/g,'-')+'-UTC.'+format;
 return save(blob,file);
}
function save(blob,file){
 const link=document.createElement('a'),url=URL.createObjectURL(blob);
 link.download=file;link.href=url;document.body.append(link);
 try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 return file;
}

export async function downloadComparison({category,label,days,players,selected,source,place,data}){
 const t=key=>globalThis.NovaHubI18n?.t(key)||key;
 const dig=category==='dig',bundled=dig||category==='party';
 const labels=Object.fromEntries([...labelKeys,...(bundled?bundleLabels:[]),'Fair share','Participation','Share of claims','Longest streak','Members',
  'Position frequency','No claims','Current roster · Observed claims only'].map(k=>[k,t(k)]));
 const mode=source==='rank'?labels['Claim order']:labels['List position'];
 const period=t(days===7?'Last 7 days':days===30?'Last 30 days':'All time');
 const comparison={period,mode,place,records:data.records,members:data.members,claims:data.claims,
  rows:players.map(p=>({...summaryTimes(p),uid:p.uid,name:text(p.name),total:p.total,recorded:data.records,rate:p.rate,share:p.share,
    hits:p[source].known?p[source].bins.get(place)?.count||0:null,known:p[source].known,
    longest:p[source].known?p[source].bins.get(place)?.longest||0:null})),
  player:text(selected.name)||selected.uid,uid:selected.uid,
  history:selected.history.map(h=>({
   observed:utc(h.observed*1000),host:text(h.list.sender),
   ...(dig?{sharedBy:text(h.list.sharedBy),sharedByUid:uid(h.list.sharedByUid)}:{}),
   ...(bundled?{senderUid:uid(h.list.senderUid),label:t(text(h.list.label)),remaining:count(h.list.remaining),offered:itemSummary(itemList(h.list.offers,t,32))||labels.Unknown,
    claimed:itemSummary(itemList(h.list.claims.find(r=>r.uid===selected.uid)?.items,t))}:{}),
   ...clockValues(h,t),rank:h.rank??null,tie:h.tied?labels.Tied:'',position:h.position??null}))};
 const blob=await workbook({category,comparison,labels,title:t(label),rtl:document.documentElement.dir==='rtl'});
 return save(blob,'Nova-Sapphire-'+category+'-participation.xlsx');
}

// Export the visible player/category rows and only the selected claim history.
// Keep archive references, profile keys and the roster out of the worker.
export function patternSelection({days,rows,selected,opts,benchmarks=[]},i18n=globalThis.NovaHubI18n){
 if(!selected||!rows.includes(selected))throw Error('Invalid selection');
 const t=key=>i18n?.t(key)||key;
 const keys=[...labelKeys,...bundleLabels,'Claim patterns','Position frequency','Longest streak','Position',
  'Matching positions','Own shares excluded','Distinct senders','Peer median','Sender listed first','Review criteria',
  'Usable positions','Activity and eligibility are unknown. Repeated positions alone do not prove automation.'];
 const labels=Object.fromEntries(keys.map(k=>[k,t(k)]));
 const period=t(days===1?'Last 24 hours':days===7?'Last 7 days':days===30?'Last 30 days':'All time');
 const category=selected.group.category,bundled=['dig','party'].includes(category);
 const eligible=new Set(selected.eligible);
 const criteria=[period,t('Minimum claims')+' ≥ '+opts.minimum,t('High participation')+' ≥ '+opts.participation+'%',
  t('Repeated position')+' ≥ '+opts.frequency+'%',t('Position streak')+' ≥ '+opts.streak];
 if(opts.excludeSelf)criteria.push(t('Exclude own shares from positions'));
 const patterns={criteria:criteria.join('    /    '),owner:t(category==='dig'?'Dig owner':category==='party'?'Hosted by':'Shared by'),
  player:[text(selected.person.name),uid(selected.uid),t(categoryName(category)),period].join('    /    '),
  rows:rows.map((r,i)=>({name:text(r.person.name),uid:uid(r.uid),type:t(categoryName(r.group.category)),...summaryTimes(r.player),
   total:count(r.total),recorded:count(r.group.records),rate:r.rate,mode:t(r.source==='rank'?'Claim order':'List position'),
   place:count(r.place),hits:r.known?count(r.hits):null,known:count(r.known),frequency:r.frequency,
   longest:r.known?count(r.longest):null,streakPlace:count(r.streakPlace),excluded:count(r.excluded),
   senders:count(r.senders),median:benchmarks[i]?.median??null,peers:count(benchmarks[i]?.count),
   rankHits:r.rank.hits,ranks:r.rank.known,listHits:r.position.hits,positions:r.position.known,
   first:r.group.listed?r.group.senderFirst+'/'+r.group.listed:'',reasons:r.reasons.map(t).join(' · ')})),
  history:selected.player.history.map(h=>{
   const l=h.list,claim=l.claims.find(r=>r.uid===selected.uid),time=count(claim.time);
   const absolute=time!=null&&!bundled&&time>=1500000000000;
   return {...clockValues(h,t),observed:utc(h.observed*1000),sender:text(l.sender),senderUid:uid(l.senderUid),label:t(text(l.label)),
    sharedBy:text(l.sharedBy),sharedByUid:uid(l.sharedByUid),rank:count(h.rank),tie:h.tied?t('Tied'):'',
    position:count(h.position),note:!eligible.has(h)?t('Own share'):'',
    utc:absolute?utc(time):'',game:time!=null&&!absolute?String(time):'',
    diamonds:category==='gift'?count(claim.diamonds):null,
    offered:bundled?itemSummary(itemList(l.offers,t,32)):'',claimed:bundled?itemSummary(itemList(claim.items,t)):'',
    bonus:claim.double===true?t(bundled?'Bonus':'Double'):''};
  })};
 return {title:t('Claim patterns'),category:'patterns',patterns,labels,rtl:i18n?.language==='ar'};
}
export async function downloadPatterns(data){
 return save(await workbook(patternSelection(data)),'Nova-Sapphire-claim-patterns.xlsx');
}
