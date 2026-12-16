// Deterministic, exact-UID refresh planning. No credentials or network access.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
export const photoURL=value=>{
 try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='lastwar-cdn.akamaized.net'&&!u.username&&!u.password?u.href:null;}catch{return null;}
};
const active=p=>p.deleted!==true&&p.status!=='deleted'&&!p.mergedInto;
const nvsp=p=>String(p.server)==='1616'&&['nvsp','novasapphire','nvspnovasapphire'].includes(String(p.alliance||'').toLowerCase().replace(/[^a-z0-9]/g,''));
const stamp=value=>Number.isFinite(Date.parse(value))?Date.parse(value):0;
const numeric=value=>typeof value==='number'&&Number.isFinite(value)&&value>0;
const norm=value=>String(value||'').normalize('NFKC').trim().toLowerCase();
const sourceRecord=p=>p.general===true&&!p.prospect&&!p.memberIntake&&!nvsp(p)&&p.source==='LWServers directory import'&&p.lastDirectoryRefresh?.coreUpdated!==false
 &&(!p.updatedAt||stamp(p.updatedAt)<=stamp(p.sourceFetchedAt)||(p.lastDirectoryRefresh?.coreUpdated===true&&p.history?.[0]?.source==='LWToolkit directory refresh'));

export function planDirectoryRefresh(existing,envelopes,{minServer=1575,maxServer,now=new Date().toISOString(),retiredKeys=[]}={}){
 if(!Number.isInteger(maxServer)||maxServer<minServer)throw Error('Choose an explicit maximum server');
 const byKey=new Map(existing.map(r=>[String(r.key),r])),byUid=new Map(),reservedUids=new Set(retiredKeys.map(String)),unlinkedNames=new Set();
 for(const r of existing){const p=r.payload;if(p.sourceUid)reservedUids.add(String(p.sourceUid));if(!active(p))continue;if(p.sourceUid){const uid=String(p.sourceUid);byUid.set(uid,[...(byUid.get(uid)||[]),r]);}
  else unlinkedNames.add(String(p.server)+':'+norm(p.name));}
 const sourceByUid=new Map(),conflicts=new Set(),sources=[];
 for(const envelope of envelopes){
  const s=envelope.source;if(!Number.isInteger(s?.server)||!Array.isArray(envelope.players)||!/^[0-9a-f]{64}$/.test(s.responseSha256)||!stamp(s.retrievedAt))throw Error('Invalid source envelope');
  if(s.server<minServer||s.server>maxServer)continue;sources.push(s);
  for(const p of envelope.players){
   if(p.server!==s.server||typeof p.uid!=='string'||!/^\d{1,30}$/.test(p.uid)||typeof p.name!=='string'||!p.name.trim()||p.name.length>300)throw Error('Invalid source identity');
   if(p.snapshotStatus!=='present')continue;
   const old=sourceByUid.get(p.uid),entry={...p,source:s};
   if(!old||stamp(p.observedAt)>stamp(old.observedAt)){sourceByUid.set(p.uid,entry);conflicts.delete(p.uid);}
   else if(stamp(p.observedAt)===stamp(old.observedAt)&&p.server!==old.server)conflicts.add(p.uid);
  }
 }
 const expected=Array.from({length:maxServer-minServer+1},(_,i)=>minServer+i),have=new Set(sources.map(s=>s.server));
 if(expected.some(s=>!have.has(s)))throw Error('Missing source servers; do not advertise a complete range');
 const changes=[],review=[],summary={minServer,maxServer,servers:sources.length,observed:sourceByUid.size,created:0,updated:0,photos:0,unchanged:0,review:0};
 for(const p of sourceByUid.values()){
  if(conflicts.has(p.uid)){review.push({uid:p.uid,reason:'conflicting-source-servers'});continue;}
  const matches=byUid.get(p.uid)||[];
  if(matches.length>1){review.push({uid:p.uid,reason:'multiple-active-records'});continue;}
  const record=matches[0],old=record?.payload;
  if(!old&&(reservedUids.has(p.uid)||byKey.has(p.uid)||unlinkedNames.has(p.server+':'+norm(p.name))||nvsp(p))){review.push({uid:p.uid,reason:nvsp(p)?'full-nvsp-roster-required':'existing-identity-review'});continue;}
  const patch={},observed=stamp(p.observedAt),sourceAt=p.source.retrievedAt;
  const image=photoURL(p.avatarUrl),photoObserved=stamp(old?.fieldSources?.avatarUrl?.observedAt||old?.fieldSources?.avatarUrl?.retrievedAt||old?.sourceFetchedAt||old?.updatedAt);
  // Never replace a member-uploaded/custom image. A missing source photo cannot erase one.
  if(image&&(!old?.avatarUrl||photoURL(old.avatarUrl))&&(!old?.photoSource||/lwservers|lw toolkit|lwtoolkit/i.test(old.photoSource))
    &&(!old?.avatarUrl||(observed>0&&observed>=photoObserved))&&image!==old?.avatarUrl){patch.avatarUrl=image;patch.photoSource='LWToolkit / LWServers';}
  const updateCore=!old||(sourceRecord(old)&&observed>=stamp(old.sourceFetchedAt));
  if(updateCore){
   for(const [key,value] of Object.entries({name:p.name,server:String(p.server),alliance:p.alliance||'Unknown'})){
    // A partial public board cannot grant or remove protected NvSP membership.
    if(old&&['server','alliance'].includes(key)&&nvsp(p))continue;
    if(value!==old?.[key])patch[key]=value;
   }
   for(const [key,value] of Object.entries({gamePower:p.gamePower,kills:p.kills,hqLevel:p.hqLevel,profession:p.profession})){
    if(numeric(value)&&value!==old?.[key])patch[key]=value;
   }
   const latestPower=Math.max(...['power','heroPowerRaw'].map(f=>stamp(old?.fieldSources?.[f]?.observedAt)));
   if(numeric(p.heroPower)&&p.heroPower!==p.gamePower&&stamp(p.thpSeenAt)>latestPower&&
      stamp(p.thpSeenAt)>=stamp(now)-7*86400000&&stamp(p.thpSeenAt)<=stamp(now)+600000){
    if(p.heroPower/1e6!==old?.power)patch.power=p.heroPower/1e6;
    if(p.heroPower!==old?.heroPowerRaw)patch.heroPowerRaw=p.heroPower;
   }
  }
  if(!Object.keys(patch).length){summary.unchanged++;continue;}
  const evidence={source:'LWToolkit / LWServers',uid:p.uid,server:p.server,retrievedAt:sourceAt,observedAt:p.observedAt,
   thpSeenAt:p.thpSeenAt,sourceUrl:p.source.sourceUrl,responseSha256:p.source.responseSha256,coreUpdated:updateCore};
  const created=!old,key=record?.key||p.uid;
  const base=created?{id:p.uid,sourceUid:p.uid,source:'LWServers directory import',general:true,prospect:false,status:'Unknown',seat:'Unknown',confirmedSeat:'',aliases:[],previousGameNames:[],createdAt:now}:null;
  changes.push({key:String(key),uid:p.uid,expectedRevision:record?.revision??null,created,base,patch,evidence});
  summary[created?'created':'updated']++;if(patch.avatarUrl)summary.photos++;
 }
 summary.review=review.length;
 const digest=createHash('sha256').update(JSON.stringify({changes,summary})).digest('hex');
 return {format:'nova-player-directory-plan',version:1,at:now,digest,summary,review,sources,changes};
}

export function refreshChunkSQL(plan,start=0,size=500,{apply=false}={}){
 if(plan?.format!=='nova-player-directory-plan'||!/^[a-f0-9]{64}$/.test(plan.digest)||!Number.isInteger(start)||!Number.isInteger(size)||size<1||size>2000)throw Error('Invalid import plan');
 if(createHash('sha256').update(JSON.stringify({changes:plan.changes,summary:plan.summary})).digest('hex')!==plan.digest)throw Error('Import plan content no longer matches its reviewed digest');
 const chunk={digest:plan.digest,at:plan.at,start,apply,changes:plan.changes.slice(start,start+size)};
 if(!chunk.changes.length)throw Error('Empty import chunk');
 return readFileSync(new URL('./player-directory-refresh.sql',import.meta.url),'utf8').replace('/*INPUT*/',()=>"'"+JSON.stringify(chunk).replaceAll("'","''")+"'::jsonb").replace(/rollback;\s*$/,apply?'commit;':'rollback;');
}
