// Flags-only planning: exact existing UIDs, no creations or inferred identity.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const stamp=value=>Number.isFinite(Date.parse(value))?Date.parse(value):0;
const active=p=>p.deleted!==true&&p.status!=='deleted'&&!p.mergedInto;
const owner='LWToolkit / LWServers profile flag';
export const flagPlanDigest=plan=>createHash('sha256').update(JSON.stringify({at:plan.at,changes:plan.changes,summary:plan.summary})).digest('hex');
export function planPlayerFlagRefresh(existing,envelopes,{minServer=1575,maxServer=1636,now=new Date().toISOString()}={}){
 if(!Number.isInteger(minServer)||!Number.isInteger(maxServer)||minServer<1||maxServer<minServer||!stamp(now))throw Error('Invalid flag import range/time');
 const byUid=new Map(),sourceByUid=new Map(),conflicts=new Set(),servers=new Set(),sources=[];
 for(const r of existing){if(!r.payload||!r.payload.sourceUid)continue;const uid=String(r.payload.sourceUid);byUid.set(uid,[...(byUid.get(uid)||[]),r]);}
 for(const envelope of envelopes){
  const s=envelope.source;
  if(!Number.isInteger(s?.server)||s.server<minServer||s.server>maxServer||servers.has(s.server)||!Array.isArray(envelope.players)||!/^[0-9a-f]{64}$/.test(s.responseSha256)||!stamp(s.retrievedAt)
   ||s.sourceUrl!==`https://lwservers.com/data/snapshots/1573-1700/players/${s.server}.json`)throw Error('Invalid flag source envelope');
  servers.add(s.server);sources.push(s);const localIds=new Set();
  for(const p of envelope.players){
   if(p.server!==s.server||typeof p.uid!=='string'||!/^\d{1,30}$/.test(p.uid)||localIds.has(p.uid)||(p.profileFlag!=null&&(typeof p.profileFlag!=='string'||p.profileFlag.length>32)))throw Error('Invalid flag source record');
   localIds.add(p.uid);if(p.snapshotStatus!=='present')continue;
   const old=sourceByUid.get(p.uid);
   if(!old||stamp(p.observedAt)>stamp(old.observedAt)){sourceByUid.set(p.uid,{...p,source:s});conflicts.delete(p.uid);}
   else if(stamp(p.observedAt)===stamp(old.observedAt)&&(p.server!==old.server||p.profileFlag!==old.profileFlag))conflicts.add(p.uid);
  }
 }
 if(servers.size!==maxServer-minServer+1)throw Error('Missing flag source servers');
 const changes=[],review=[],summary={minServer,maxServer,servers:servers.size,observed:sourceByUid.size,updated:0,added:0,replaced:0,unknown:0,custom:0,unchanged:0,unavailable:0,unmatched:0,review:0};
 for(const p of sourceByUid.values()){
  if(conflicts.has(p.uid)){review.push({uid:p.uid,reason:'conflicting-source-records'});continue;}
  const matches=(byUid.get(p.uid)||[]).filter(r=>active(r.payload));
  if(matches.length!==1){if(matches.length)review.push({uid:p.uid,reason:'multiple-active-records'});else summary.unmatched++;continue;}
  const r=matches[0],old=r.payload,field=old.fieldSources?.profileFlag;
  if(p.profileFlag==null||p.profileFlag===''){summary.unavailable++;continue;}
  if(old.fieldSources!=null&&(typeof old.fieldSources!=='object'||Array.isArray(old.fieldSources))){review.push({uid:p.uid,reason:'invalid-existing-field-provenance'});continue;}
  const hasExisting=Object.hasOwn(old,'profileFlag')&&old.profileFlag!=null&&old.profileFlag!=='';
  if((hasExisting||field)&&!(field?.source===owner&&field.value===old.profileFlag)){review.push({uid:p.uid,reason:'manual-profile-flag'});continue;}
  if(old.profileFlag===p.profileFlag){summary.unchanged++;continue;}
  if(hasExisting&&(!stamp(p.observedAt)||stamp(p.observedAt)<stamp(field.observedAt))){review.push({uid:p.uid,reason:'older-or-undated-flag'});continue;}
  if(!Number.isSafeInteger(Number(r.revision))||Number(r.revision)<0)throw Error('Invalid existing revision');
  const evidence={source:owner,value:p.profileFlag,uid:p.uid,server:p.server,sourceField:'country',sourceUrl:p.source.sourceUrl,responseSha256:p.source.responseSha256,retrievedAt:p.source.retrievedAt,observedAt:p.observedAt??null,observationBasis:'Source lastConfirmedAt is generic record confirmation, not a flag measurement date.',importedAt:now};
  changes.push({key:String(r.key),uid:p.uid,expectedRevision:r.revision,profileFlag:p.profileFlag,evidence});
  summary.updated++;summary[hasExisting?'replaced':'added']++;if(p.profileFlag==='UN')summary.unknown++;if(!/^[A-Z]{2}$/.test(p.profileFlag))summary.custom++;
 }
 summary.review=review.length;
 const plan={format:'nova-player-flag-plan',version:1,at:now,summary,review,sources,changes};plan.digest=flagPlanDigest(plan);return plan;
}
export function flagRefreshChunkSQL(plan,start=0,size=500,{apply=false}={}){
 if(plan?.format!=='nova-player-flag-plan'||plan.version!==1||!/^[a-f0-9]{64}$/.test(plan.digest)||flagPlanDigest(plan)!==plan.digest||!Number.isInteger(start)||start<0||!Number.isInteger(size)||size<1||size>2000)throw Error('Invalid or changed flag import plan');
 const chunk={digest:plan.digest,at:plan.at,start,apply,changes:plan.changes.slice(start,start+size)};
 if(!chunk.changes.length)throw Error('Empty flag import chunk');
 return readFileSync(new URL('./player-flag-refresh.sql',import.meta.url),'utf8').replace('/*INPUT*/',()=>"'"+JSON.stringify(chunk).replaceAll("'","''")+"'::jsonb").replace(/rollback;\s*$/,apply?'commit;':'rollback;');
}
