// Source-owned player statistics only. No identities, membership or Passport writes.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
export const STATS_SOURCE='LWToolkit / LWServers player stats';
const publicOwners=new Set(['LWToolkit / LWServers','LWServers public snapshot']);
const stamp=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?Date.parse(value):0;
const positive=value=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0&&value<=1e15;
const knownKills=value=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=1e15;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const active=p=>p.deleted!==true&&p.status!=='deleted'&&!p.mergedInto;
const allianceTag=value=>String(value||'').trim().toLowerCase();
const harmlessRosterFlags=new Set(['MEMBERSHIP_FRESHNESS_UNKNOWN','OFFICE_FRESHNESS_UNKNOWN']);
const tag=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const nvsp=p=>String(p.server)==='1616'&&['nvsp','novasapphire','nvspnovasapphire'].includes(tag(p.alliance));
export function sourceOwnedStats(p){
 const last=p.lastDirectoryRefresh||{};
 return p.general===true&&!p.prospect&&!Object.hasOwn(p,'memberIntake')&&p.hasMemberIntake!==true&&!nvsp(p)
  &&p.source==='LWServers directory import'&&last.coreUpdated!==false
  &&(!p.updatedAt||stamp(p.updatedAt)<=stamp(p.sourceFetchedAt)||(last.coreUpdated===true&&(p.history?.[0]?.source??p.latestHistorySource)==='LWToolkit directory refresh'));
}
export const statsPlanDigest=plan=>createHash('sha256').update(JSON.stringify({format:plan.format,version:plan.version,at:plan.at,summary:plan.summary,review:plan.review,sources:plan.sources,changes:plan.changes})).digest('hex');
const sourceKind=s=>s.sourceKind||'public-snapshot';
function validateSource(s,now,min,max){
 const kind=sourceKind(s);
 if(!Number.isInteger(s?.server)||s.server<min||s.server>max||!['public-snapshot','authenticated-roster'].includes(kind)
  ||!/^[0-9a-f]{64}$/.test(s.responseSha256)||!stamp(s.retrievedAt)||stamp(s.retrievedAt)>now+600000)throw Error('Invalid stats source envelope');
 if(kind==='authenticated-roster'&&(!s.alliance||!s.allianceId))throw Error('Authenticated roster context is required');
 const expected=kind==='public-snapshot'?`https://lwservers.com/data/snapshots/1573-1700/players/${s.server}.json`:`https://lws-pro-api.aktiardocuments.workers.dev/world/warzone/${s.server}/alliance/${encodeURIComponent(s.alliance)}/roster`;
 if(s.sourceUrl!==expected)throw Error('Unexpected statistics source URL');
}

function fieldOwned(p,field){
 const evidence=p.fieldSources?.[field];
 if(p[field]!=null&&(typeof p[field]!=='number'||!Number.isFinite(p[field])||p[field]<0))return false;
 if(evidence===undefined)return true;
 if(!object(evidence))return false;
 if(evidence.source===STATS_SOURCE)return Object.hasOwn(evidence,'value')&&evidence.value===p[field];
 return publicOwners.has(evidence.source);
}
function retrievedFresh(p,fields,s){
 const previous=Math.max(...fields.map(field=>stamp(p.fieldSources?.[field]?.retrievedAt)),stamp(p.sourceFetchedAt));
 return stamp(s.retrievedAt)>=previous;
}
export function planPlayerStatsRefresh(existing,envelopes,{minServer=1575,maxServer=1636,now=new Date().toISOString(),requireCompleteRange=true}={}){
 const nowAt=stamp(now);if(!Number.isInteger(minServer)||!Number.isInteger(maxServer)||minServer<1||maxServer<minServer||!nowAt)throw Error('Invalid stats range/time');
 const byUid=new Map(),observations=new Map(),servers=new Set(),sources=[],review=[];
 for(const r of existing){if(!object(r.payload))throw Error('Invalid existing player');if(r.payload.sourceUid&&active(r.payload)){const uid=String(r.payload.sourceUid);byUid.set(uid,[...(byUid.get(uid)||[]),r]);}}
 for(const envelope of envelopes){const s=envelope.source;validateSource(s,nowAt,minServer,maxServer);if(!Array.isArray(envelope.players))throw Error('Invalid stats players');sources.push(s);servers.add(s.server);const ids=new Set();
  for(const p of envelope.players){
   if(typeof p.uid!=='string'||!/^\d{1,30}$/.test(p.uid)||ids.has(p.uid))throw Error('Invalid or duplicated source UID');ids.add(p.uid);
   if(sourceKind(s)==='authenticated-roster'){
    if(p.rosterServer!==s.server)throw Error('Invalid roster server context');
    if(p.serverContextMatches!==true||p.server!==s.server||allianceTag(p.alliance)!==allianceTag(s.alliance)||p.allianceId!==s.allianceId){review.push({uid:p.uid,reason:'source-server-or-alliance-context'});continue;}
   }else if(p.snapshotStatus!=='present')continue;
   if(p.server!==s.server){review.push({uid:p.uid,reason:'source-server-context'});continue;}
   for(const field of ['thpSeenAt','killsObservedAt','sourceRecordConfirmedAt'])if(p[field]!=null&&(!stamp(p[field])||stamp(p[field])>stamp(s.retrievedAt)+600000))throw Error('Invalid source statistic time');
   if(p.thpQualityFlags!==undefined&&(!Array.isArray(p.thpQualityFlags)||p.thpQualityFlags.some(x=>typeof x!=='string')))throw Error('Invalid THP quality flags');
   if(p.qualityFlags!==undefined&&(!Array.isArray(p.qualityFlags)||p.qualityFlags.some(x=>typeof x!=='string')))throw Error('Invalid roster quality flags');
   observations.set(p.uid,[...(observations.get(p.uid)||[]),{player:p,source:s}]);
  }
 }
 const missingServers=Array.from({length:maxServer-minServer+1},(_,i)=>minServer+i).filter(server=>!servers.has(server));
 if(requireCompleteRange&&missingServers.length)throw Error('Missing stats source servers');
 const changes=[],summary={minServer,maxServer,servers:servers.size,missingServers,observed:observations.size,matched:0,updated:0,power:0,heroPowerRaw:0,kills:0,powerCleared:0,killsCleared:0,unchanged:0,unmatched:0,protected:0,review:0};
 for(const [uid,entries] of observations){
  const matches=byUid.get(uid)||[];if(matches.length!==1){if(matches.length)review.push({uid,reason:'multiple-active-records'});else summary.unmatched++;continue;}
  const r=matches[0],old=r.payload;summary.matched++;
  const memberships=new Set(entries.filter(e=>sourceKind(e.source)==='authenticated-roster').map(e=>JSON.stringify([e.source.server,e.source.allianceId,allianceTag(e.source.alliance)])));
  if(memberships.size>1){review.push({uid,reason:'conflicting-authenticated-memberships'});continue;}
  if(!sourceOwnedStats(old)){summary.protected++;continue;}
  if(old.fieldSources!=null&&!object(old.fieldSources)){review.push({uid,reason:'invalid-existing-field-provenance'});continue;}
  if(!Number.isSafeInteger(Number(r.revision))||Number(r.revision)<0)throw Error('Invalid player revision');
  const matching=entries.filter(e=>String(e.player.server)===String(old.server)&&(sourceKind(e.source)!=='authenticated-roster'||allianceTag(e.player.alliance)===allianceTag(old.alliance)));
  if(!matching.length){review.push({uid,reason:'current-server-or-alliance-mismatch'});continue;}
  if(new Set(entries.map(e=>e.player.server)).size>1){review.push({uid,reason:'conflicting-source-servers'});continue;}
  const patch={},evidence={};
  const annotate=(field,value,entry,clear=false)=>{
   const {player:p,source:s}=entry,isPower=field!=='kills';
   patch[field]=value;evidence[field]={source:STATS_SOURCE,value,sourceKind:sourceKind(s),sourceField:isPower?'heroPower':'kills',sourceValue:isPower?p.heroPower??null:p.kills??null,
    uid,server:p.server,...(sourceKind(s)==='authenticated-roster'?{alliance:s.alliance,allianceId:s.allianceId}:{}),sourceUrl:s.sourceUrl,responseSha256:s.responseSha256,retrievedAt:s.retrievedAt,
    observedAt:isPower?p.thpSeenAt??null:p.killsObservedAt??null,sourceRecordConfirmedAt:p.sourceRecordConfirmedAt??null,
    observationBasis:isPower?'THP board observation date; retrieval time is separate.':p.killsObservedAt?'Source-provided kills observation time.':'Kills measurement time unavailable; retrieval and generic profile confirmation are not measurement dates.',
    qualityFlags:isPower?p.thpQualityFlags??[]:p.qualityFlags??[],reason:clear?'unknown-source-zero':value===0?'reported-source-zero':'positive-source-stat',importedAt:now};
  };
  const thp=matching.filter(e=>sourceKind(e.source)==='public-snapshot'&&Object.hasOwn(e.player,'heroPower')).sort((a,b)=>stamp(b.player.thpSeenAt)-stamp(a.player.thpSeenAt)||stamp(b.source.retrievedAt)-stamp(a.source.retrievedAt))[0];
  if(thp){const p=thp.player,seen=stamp(p.thpSeenAt),clean=positive(p.heroPower)&&Array.isArray(p.thpQualityFlags)&&!p.thpQualityFlags.length&&seen>=nowAt-7*86400000&&seen<=nowAt+600000
    &&(p.rawHeroPower==null||p.rawHeroPower===p.heroPower);
   if(clean){
    if(['power','heroPowerRaw'].every(f=>fieldOwned(old,f))&&retrievedFresh(old,['power','heroPowerRaw'],thp.source)
     &&['power','heroPowerRaw'].every(f=>seen>=stamp(old.fieldSources?.[f]?.observedAt))){
     const values={power:p.heroPower/1e6,heroPowerRaw:p.heroPower};for(const [f,value] of Object.entries(values))if(old[f]!==value)annotate(f,value,thp);
    }else if(old.power!==p.heroPower/1e6||old.heroPowerRaw!==p.heroPower)review.push({uid,reason:'protected-or-newer-thp'});
   }else if(old.power===0&&(old.heroPowerRaw==null||old.heroPowerRaw===0)&&old.fieldSources?.power===undefined&&old.fieldSources?.heroPowerRaw===undefined
    &&retrievedFresh(old,['power','heroPowerRaw'],thp.source)&&(p.heroPower==null||p.heroPower===0||p.thpQualityFlags?.length))annotate('power',null,thp,true);
  }
  const kills=matching.filter(e=>Object.hasOwn(e.player,'kills')&&!(e.player.qualityFlags||[]).some(flag=>!harmlessRosterFlags.has(flag)))
   .sort((a,b)=>Number(knownKills(b.player.kills))-Number(knownKills(a.player.kills))||Number(sourceKind(b.source)==='authenticated-roster')-Number(sourceKind(a.source)==='authenticated-roster')||stamp(b.source.retrievedAt)-stamp(a.source.retrievedAt))[0];
  if(kills){const p=kills.player,value=p.kills;
   if(knownKills(value)&&(old.kills!==value||(value===0&&old.fieldSources?.kills?.source!==STATS_SOURCE))){
    if(!fieldOwned(old,'kills')||!retrievedFresh(old,['kills'],kills.source))review.push({uid,reason:'protected-or-newer-kills'});
    else if(typeof old.kills==='number'&&old.kills>value)review.push({uid,reason:'decreasing-kills'});
    else if(p.killsObservedAt&&old.fieldSources?.kills?.source===STATS_SOURCE&&stamp(p.killsObservedAt)<stamp(old.fieldSources.kills.observedAt))review.push({uid,reason:'older-kills-observation'});
    else annotate('kills',value,kills);
   }else if(old.kills===0&&value==null&&old.fieldSources?.kills===undefined&&retrievedFresh(old,['kills'],kills.source))annotate('kills',null,kills,true);
  }
  if(!Object.keys(patch).length){summary.unchanged++;continue;}
  changes.push({key:String(r.key),uid,server:String(old.server),expectedRevision:r.revision,patch,evidence});summary.updated++;
  for(const [f,value] of Object.entries(patch)){summary[f]++;if(value===null&&f!=='heroPowerRaw')summary[f+'Cleared']++;}
 }
 summary.review=review.length;const plan={format:'nova-player-stats-plan',version:1,at:now,summary,review,sources,changes};plan.digest=statsPlanDigest(plan);return plan;
}
export function statsRefreshChunkSQL(plan,start=0,size=500,{apply=false}={}){
 if(plan?.format!=='nova-player-stats-plan'||plan.version!==1||!/^[a-f0-9]{64}$/.test(plan.digest)||statsPlanDigest(plan)!==plan.digest||!Number.isInteger(start)||start<0||!Number.isInteger(size)||size<1||size>2000)throw Error('Invalid or changed stats import plan');
 const chunk={digest:plan.digest,at:plan.at,start,apply,changes:plan.changes.slice(start,start+size)};if(!chunk.changes.length)throw Error('Empty stats import chunk');
 return readFileSync(new URL('./player-stats-refresh.sql',import.meta.url),'utf8').replace('/*INPUT*/',()=>"'"+JSON.stringify(chunk).replaceAll("'","''")+"'::jsonb").replace(/rollback;\s*$/,apply?'commit;':'rollback;');
}

export function validateStatsPreviewReceipt(receipt,{digest,templateDigest,start,written}){
 if(receipt?.digest!==digest||receipt.templateDigest!==templateDigest||receipt.start!==start||receipt.preview!==true||receipt.written!==written||receipt.alreadyApplied===true)throw Error('Matching rollback preview receipt required for stats chunk '+start);
}
