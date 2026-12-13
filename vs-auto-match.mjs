import {vsRowCandidates,vsCandidates} from './vs-import-core.mjs?v=auto-roster-3';
import {unresolvedEvidence} from './review-safety.js?v=workflow-20261003';

const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const tagKey=value=>normalize(String(value||'').match(/\[([^\]]+)\]/)?.[1]||value).replace(/[1il]/g,'l').replace(/0/g,'o');
const knownTag=value=>['nvsp','novasapphire','nvspnovasapphire'].includes(normalize(value))?'nvsp':tagKey(value);
export function rosterScopeForRow(rosters,row){
 const known=rosters.filter(r=>knownTag(r.tag)===knownTag(row.alliance));
 return known.length===1?known:rosters;
}
export function scoreRosterCandidates(rosters,row,{query,browse=false}={}){
 const pool=rosterScopeForRow(rosters,row).flatMap(roster=>query===undefined?vsRowCandidates(roster,row,true):vsCandidates(roster,[query],true));
 return pool.sort((a,b)=>b.nameSimilarity-a.nameSimilarity||a.name.localeCompare(b.name)).slice(0,browse?undefined:8);
}
export function assessRosterMatch(candidates){
 const sorted=[...candidates].sort((a,b)=>b.nameSimilarity-a.nameSimilarity),best=sorted[0];
 if(!best?.key||best.eventConflict||best.linkState!=='linked')return{profile:null,reason:'No linked roster match'};
 const rival=sorted.find(p=>p!==best&&(p.key!==best.key||p.uid!==best.uid));
 const confidence=Number(best.nameSimilarity)||0,gap=confidence-(Number(rival?.nameSimilarity)||0);
 const length=[...normalize(best.matchedName||best.name)].length;
 const minimum=length<=3?1:length<=5?.94:.84;
 const margin=confidence>=.98?.055:confidence>=.92?.08:.12;
 if(confidence<minimum)return{profile:null,reason:'Name needs a match',confidence,gap};
 if(rival&&gap<margin)return{profile:null,reason:'Several close roster names',confidence,gap};
 return{profile:best,confidence,gap,reason:confidence===1?'Exact roster name':'Close roster name'};
}
export function readableScore(row){return /^\d{1,12}$/.test(String(row.score))&&!unresolvedEvidence(row)&&!(row.rereadScore&&String(row.rereadScore)!==String(row.score)&&!row.scoreResolved);}
export function scoreRowConfirmed(row){return !!(!row.publicationError&&!row.excluded&&row.playerKey&&row.playerChecked&&row.allianceChecked&&row.scoreChecked&&row.allianceSet&&row.allianceServer&&readableScore(row));}
export function conflictingScoreRows(rows){
 const result=new Set(),keys=new Map(),ranks=new Map();
 for(const row of rows.filter(r=>!r.excluded)){
  for(const [key,map]of [[row.playerKey,keys],[Number(row.rank)>0?String(row.rank):'',ranks]]){
   if(!key)continue;if(map.has(key)){result.add(row);result.add(map.get(key));}else map.set(key,row);
  }
 }
 return result;
}
export function needsScoreReview(row,rows){return !row.excluded&&(!scoreRowConfirmed(row)||conflictingScoreRows(rows).has(row));}

// Plan the entire upload together so two similar rows cannot claim the same account.
// Existing choices remain authoritative. Exact duplicate observations retain their evidence.
export function planAutomaticRosterMatches(rows,rosters){
 const proposals=rows.filter(row=>!row.excluded&&!row.autoMatchBlocked&&!row.playerKey).map(row=>({row,...assessRosterMatch(scoreRosterCandidates(rosters,row,{browse:true}))}));
 const changes=[],groups=new Map(),reserved=new Map();
 for(const row of rows.filter(r=>!r.excluded&&r.playerKey)){const group=reserved.get(row.playerKey)||[];group.push(row);reserved.set(row.playerKey,group);}
 for(const proposal of proposals){if(!proposal.profile)continue;const key=proposal.profile.key;const group=groups.get(key)||[];group.push(proposal);groups.set(key,group);}
 for(const [key,group]of groups){
  const existing=reserved.get(key)||[],all=[...existing,...group.map(p=>p.row)];
  if(all.length>1&&(new Set(all.map(r=>Number(r.rank)).filter(n=>n>0)).size>1||!all.every(readableScore)||new Set(all.map(r=>String(r.score))).size!==1))continue;
  if(existing.length>1)continue;
  const winner=existing[0]||[...group].sort((a,b)=>b.confidence-a.confidence||a.row.page-b.row.page)[0].row;
  for(const proposal of group){const {row,profile,confidence,gap,reason}=proposal;
   changes.push({row,profile,duplicate:row!==winner,confirmation:readableScore(row),audit:{version:1,method:reason,confidence,gap,matchedName:profile.matchedName||profile.name,roster:profile.alliance,server:profile.server}});
  }
 }
 return{changes,unresolved:proposals.filter(p=>!changes.some(c=>c.row===p.row)).map(p=>({row:p.row,reason:p.reason||'Conflicting player observations'}))};
}

export function applyAutomaticRosterMatches(rows,rosters){
 const plan=planAutomaticRosterMatches(rows,rosters);let matched=0,duplicates=0;
 for(const change of plan.changes){const {row,profile}=change;
  Object.assign(row,{playerKey:profile.key,playerName:profile.name,playerAlliance:profile.alliance,alliance:profile.alliance,allianceServer:String(profile.server),allianceSet:true,playerChecked:true,allianceChecked:true,scoreChecked:change.confirmation,matchSource:'automatic-roster',autoMatch:change.audit});
  if(change.duplicate){row.excluded=true;row.autoDuplicate=true;row.exclusionReason='Same roster player and same score already included in this upload';duplicates++;}else matched++;
 }
 for(const row of rows.filter(r=>!r.excluded&&r.playerKey&&!r.autoMatchBlocked&&!scoreRowConfirmed(r))){
  const profile=rosterScopeForRow(rosters,row).flatMap(r=>r.members.map(p=>({...p,alliance:r.tag,server:r.server,key:p.contactKey||p.key}))).find(p=>p.key===row.playerKey&&p.linkState==='linked');
  if(!profile||!readableScore(row)||conflictingScoreRows(rows).has(row))continue;
  Object.assign(row,{alliance:profile.alliance,allianceServer:String(profile.server),allianceSet:true,playerChecked:true,allianceChecked:true,scoreChecked:true});matched++;plan.changes.push({row});
 }
 for(const {row,reason}of plan.unresolved)row.matchReviewReason=reason;
 return{matched,duplicates,changed:plan.changes.length};
}
