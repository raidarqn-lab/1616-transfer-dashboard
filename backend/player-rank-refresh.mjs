// Imported Contacts ranks are display evidence. Never change allianceRank,
// which remains the trusted value used by member/leadership permissions.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const owner='LWToolkit / LWServers alliance roster';
const active=p=>p.deleted!==true&&p.status!=='deleted'&&!p.mergedInto;
const tag=value=>String(value??'').replace(/^ +| +$/g,'').toUpperCase();
const stamp=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value)&&Number.isFinite(Date.parse(value))?Date.parse(value):0;
const url=(server,alliance)=>`https://lws-pro-api.aktiardocuments.workers.dev/world/warzone/${server}/alliance/${encodeURIComponent(alliance)}/roster`;
export const rankPlanDigest=plan=>createHash('sha256').update(JSON.stringify({at:plan.at,collectionEvidence:plan.collectionEvidence,changes:plan.changes,summary:plan.summary})).digest('hex');

export function planPlayerRankRefresh(existing,envelopes,{collection,allowPartial=false,minServer=1575,maxServer=1636,now=new Date().toISOString()}={}){
 if(!Number.isInteger(minServer)||!Number.isInteger(maxServer)||minServer<1||maxServer<minServer||!stamp(now))throw Error('Invalid rank import range/time');
 const partial=collection?.status==='stopped-by-user'&&allowPartial===true;
 const finishedAt=partial?collection.stoppedAt:collection?.completedAt;
 if((collection?.status!=='complete'&&!partial)||collection.minServer!==minServer||collection.maxServer!==maxServer||!/^[a-f0-9]{64}$/.test(collection.inputDigest||'')||!stamp(finishedAt)||stamp(finishedAt)>stamp(now)+600000
  ||!Array.isArray(collection.tasks)||!Array.isArray(collection.completed)||(!partial&&collection.tasks.length!==collection.completed.length)||collection.completed.length!==envelopes.length
  ||new Set(collection.completed).size!==collection.completed.length||collection.completed.some(id=>!collection.tasks.some(t=>t.id===id)))throw Error('Complete collection or explicitly authorized stopped collection required');
 const collectedTasks=collection.tasks.filter(t=>collection.completed.includes(t.id));
 const expected=new Map(collectedTasks.map(t=>[t.server+':'+t.allianceId,t]));
 if(expected.size!==collectedTasks.length)throw Error('Duplicate collection contexts');
 const byUid=new Map(),sourceByUid=new Map(),sources=[],seenSources=new Set();
 for(const r of existing){const p=r.payload;if(!p?.sourceUid)continue;const uid=String(p.sourceUid);byUid.set(uid,[...(byUid.get(uid)||[]),r]);}
 for(const envelope of envelopes){
  const s=envelope.source,key=s?.server+':'+s?.allianceId,task=expected.get(key);
  if(!task||seenSources.has(key)||s.sourceKind!=='authenticated-roster'||s.source!==owner||!Number.isInteger(s.server)||s.server<minServer||s.server>maxServer
   ||typeof s.alliance!=='string'||!s.alliance||s.alliance.length>100||s.alliance!==s.alliance.trim()||/[\u0000-\u001f\u007f]/.test(s.alliance)||s.alliance!==task.alliance
   ||typeof s.allianceId!=='string'||!s.allianceId||s.sourceUrl!==url(s.server,s.alliance)||!/^[a-f0-9]{64}$/.test(s.responseSha256||'')||!stamp(s.retrievedAt)||stamp(s.retrievedAt)>stamp(now)+600000||stamp(s.retrievedAt)>stamp(finishedAt)||s.sourceTime!==null
   ||!Array.isArray(envelope.players)||!Number.isInteger(s.reportedCount)||s.reportedCount<envelope.players.length)throw Error('Invalid authenticated rank source');
  seenSources.add(key);sources.push(s);const ids=new Set();
  for(const p of envelope.players){
   if(typeof p.uid!=='string'||!/^\d{1,30}$/.test(p.uid)||ids.has(p.uid)||!Number.isInteger(p.server)||p.rosterServer!==s.server||p.alliance!==s.alliance||p.allianceId!==s.allianceId
    ||typeof p.serverContextMatches!=='boolean'||p.serverContextMatches!==(p.server===s.server)||p.allianceRankObservedAt!==null
    ||(p.allianceRank!==null&&(!Number.isInteger(p.allianceRank)||p.allianceRank<1||p.allianceRank>5)))throw Error('Invalid roster rank identity or value');
   ids.add(p.uid);sourceByUid.set(p.uid,[...(sourceByUid.get(p.uid)||[]),{...p,source:s}]);
  }
 }
 const summary={minServer,maxServer,rosters:sources.length,observed:sourceByUid.size,updated:0,added:0,replaced:0,refreshed:0,unchanged:0,unknown:0,unmatched:0,review:0},changes=[],review=[];
 for(const [uid,claims] of sourceByUid){
  if(claims.length!==1){review.push({uid,reason:'conflicting-roster-memberships'});continue;}
  const p=claims[0],matches=(byUid.get(uid)||[]).filter(r=>active(r.payload));
  if(matches.length!==1){if(matches.length)review.push({uid,reason:'multiple-active-records'});else summary.unmatched++;continue;}
  const r=matches[0],old=r.payload,field=old.fieldSources?.sourceAllianceRank;
  if(!p.serverContextMatches||String(old.server)!==String(p.server)||tag(old.alliance)!==tag(p.alliance)){review.push({uid,reason:'server-or-alliance-context-conflict'});continue;}
  if(p.allianceRank===null){summary.unknown++;continue;}
  if(old.fieldSources!=null&&(typeof old.fieldSources!=='object'||Array.isArray(old.fieldSources))){review.push({uid,reason:'invalid-existing-field-provenance'});continue;}
  const hasExisting=old.sourceAllianceRank!=null&&old.sourceAllianceRank!=='';
  if((hasExisting||field)&&!(field?.source===owner&&/^R[1-5]$/.test(old.sourceAllianceRank||'')&&field.value===old.sourceAllianceRank&&field.uid===uid&&stamp(field.retrievedAt))){review.push({uid,reason:'manual-or-invalid-source-rank'});continue;}
  // This compares fetch chronology only. Neither endpoint supplies an in-game
  // rank observation date; no generic confirmation date is substituted.
  if(field&&stamp(p.source.retrievedAt)<stamp(field.retrievedAt)){review.push({uid,reason:'older-source-fetch'});continue;}
  const rank='R'+p.allianceRank;
  if(old.sourceAllianceRank===rank&&field?.sourceUrl===p.source.sourceUrl&&field?.responseSha256===p.source.responseSha256&&String(field.server)===String(p.server)&&tag(field.alliance)===tag(p.alliance)){summary.unchanged++;continue;}
  if(!Number.isSafeInteger(Number(r.revision))||Number(r.revision)<0)throw Error('Invalid existing revision');
  const evidence={source:owner,value:rank,uid,server:p.server,alliance:p.alliance,allianceId:p.allianceId,sourceUrl:p.source.sourceUrl,responseSha256:p.source.responseSha256,
   retrievedAt:p.source.retrievedAt,observedAt:null,observationBasis:'Source-reported alliance office; no rank measurement timestamp. Retrieval is not proof of current membership.',importedAt:now};
  changes.push({key:String(r.key),uid,expectedRevision:r.revision,sourceAllianceRank:rank,evidence});summary.updated++;summary[!hasExisting?'added':old.sourceAllianceRank===rank?'refreshed':'replaced']++;
 }
 summary.review=review.length;
 const collectionEvidence={inputDigest:collection.inputDigest,completedAt:partial?null:finishedAt,stoppedAt:partial?finishedAt:null,rosters:collectedTasks.length,plannedRosters:collection.tasks.length,status:partial?'stopped-by-user':'complete',partialAuthorized:partial};
 const plan={format:'nova-player-rank-plan',version:1,at:now,collectionEvidence,summary,review,sources,changes};plan.digest=rankPlanDigest(plan);return plan;
}

export function rankRefreshChunkSQL(plan,start=0,size=2000,{apply=false}={}){
 if(plan?.format!=='nova-player-rank-plan'||plan.version!==1||!/^[a-f0-9]{64}$/.test(plan.digest)||rankPlanDigest(plan)!==plan.digest||!Number.isInteger(start)||start<0||!Number.isInteger(size)||size<1||size>2000)throw Error('Invalid or changed rank import plan');
 const chunk={digest:plan.digest,at:plan.at,start,apply,changes:plan.changes.slice(start,start+size)};if(!chunk.changes.length)throw Error('Empty rank import chunk');
 return readFileSync(new URL('./player-rank-refresh.sql',import.meta.url),'utf8').replace('/*INPUT*/',()=>"'"+JSON.stringify(chunk).replaceAll("'","''")+"'::jsonb").replace(/rollback;\s*$/,apply?'commit;':'rollback;');
}

export function validateRankPreviewReceipt(receipt,{digest,templateDigest,start,written}){
 if(receipt?.digest!==digest||receipt.templateDigest!==templateDigest||receipt.preview!==true||receipt.start!==start||receipt.written!==written)throw Error('Matching successful rollback preview required before rank apply');
}
