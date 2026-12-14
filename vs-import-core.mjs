import {nvspVsRoster,readNvSPMoves} from './vs-week-roster.mjs?v=1';
import {rosterCandidates} from './toolkit-roster-matches.js';
const text=v=>typeof v==='string'?v:v?.name||'';
export function vsReference(kind,date,metric='vs'){
 const d=new Date(date+'T00:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)throw Error('Choose a valid game date.');
 const day=d.getUTCDay();
 if(metric==='donations'){
  if(kind!=='weekly'||day!==1)throw Error('For weekly donations, choose the Monday of that week.');
  return 'DNW-'+date.replaceAll('-','');
 }
 if(metric!=='vs')throw Error('Choose VS or alliance donations.');
 if(kind==='daily'){if(!day)throw Error('Daily VS scores are Monday to Saturday.');return 'VSD'+['SUN','MON','TUE','WED','THU','FRI','SAT'][day]+'-'+date.replaceAll('-','');}
 if(kind!=='weekly'||day!==1)throw Error('For weekly scores, choose the Monday of that week.');
 return 'VSW-'+date.replaceAll('-','');
}
export function portalRoster(players,{weekly=false}={}){
 if(!Array.isArray(players))throw Error('The NvSP roster could not be loaded. Retry before matching.');
 const seen=new Set();const members=players.filter(p=>!p.deleted&&!p.mergedInto&&(weekly||String(p.server)==='1616'&&['nvsp','novasapphire','nvspnovasapphire'].includes(String(p.alliance||'').toLowerCase().replace(/[^a-z0-9]/g,'')))).map(p=>{
  const key=String(p.key||'');if(!key||seen.has(key))throw Error('The roster contains conflicting player links. Refresh before matching.');seen.add(key);
  return {...p,...(weekly?{currentAlliance:p.alliance,currentServer:p.server,alliance:'NvSP',server:'1616'}:{}),uid:String(p.sourceUid||p.uid||key),contactKey:key,preferredMatchingName:p.name,linkState:'linked',previousNames:[p.previousName,...(p.previousGameNames||[])].map(text).filter(n=>n&&!/^new\s+contact$/i.test(n)),matchingNames:[p.translatedName,p.nickname,...(p.aliases||[]).map(text)].filter(Boolean)};
 });
 if(!members.length)throw Error('No current NvSP members returned. Retry before matching.');
 return {tag:'NvSP',server:1616,members};
}
// Rank the complete roster. Low-confidence candidates remain visible for human review.
const foldName=value=>String(value||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/đ/g,'d').replace(/[^\p{L}\p{N}]/gu,'');
const ocrFold=value=>foldName(value).replace(/[1il|]/g,'l').replace(/0/g,'o').replace(/rn/g,'m');
function editSimilarity(a,b){const x=[...a],y=[...b];if(!x.length||!y.length)return 0;let prev=Array.from({length:y.length+1},(_,i)=>i);for(let i=1;i<=x.length;i++){const next=[i];for(let j=1;j<=y.length;j++)next[j]=Math.min(next[j-1]+1,prev[j]+1,prev[j-1]+(x[i-1]===y[j-1]?0:1));prev=next;}return 1-prev[y.length]/Math.max(x.length,y.length);}
export function vsCandidates(roster,names,browse=false){
 const readings=(names||[]).filter(Boolean),pool=rosterCandidates([roster],{server:roster.server,tag:roster.tag,names:readings,browse:true});
 for(const member of pool){
  const known=[member.name,...(member.matchingNames||[]),...(member.previousNames||[]),...(member.aliases||[])].map(text).filter(Boolean);
  for(const name of known)for(const reading of readings){
   const a=foldName(name),b=foldName(reading);let score=Math.max(editSimilarity(a,b),Math.min(.98,editSimilarity(ocrFold(name),ocrFold(reading))));
   // A complete Latin name can survive while the decorative/native-script suffix is unreadable.
   // Keep this a close match; the automatic matcher still checks competing roster identities.
   const latinName=String(name).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z]/g,'');
   const latinReadings=String(reading).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[a-z]{5,}/g)||[];
   if(/[^\p{Script=Latin}\p{M}\p{N}\p{P}\p{Z}]/u.test(name)&&latinName.length>=5&&latinReadings.includes(latinName))score=Math.max(score,.96);
   // Mixed-script ornaments and incomplete OCR often leave a distinctive name fragment.
   const tokens=[...String(reading).matchAll(/[\p{L}\p{N}]{3,}/gu)].map(m=>foldName(m[0]));
   for(const token of tokens)if(a.includes(token))score=Math.max(score,Math.min(.92,.68+.24*token.length/Math.max(a.length,1)));
   // Accent folding and OCR confusables are suggestions, never exact identity evidence.
   score=Math.min(.98,score);
   if(score>member.nameSimilarity){member.nameSimilarity=score;member.matchedName=name;member.strength='Closest name — check screenshot';}
  }
  member.rosterSource='portal';
 }
 pool.sort((a,b)=>b.nameSimilarity-a.nameSimilarity||a.name.localeCompare(b.name));
 return browse?pool:pool.slice(0,8);
}
export function availablePlayer(profile,rows,current){return !!profile?.key&&!rows.some(r=>r!==current&&!r.excluded&&String(r.playerKey)===String(profile.key));}
export function validateScreenshots(files){
 if(!files.length||files.length>30)throw Error('Choose 1–30 screenshots per upload.');
 if(files.some(f=>!['image/png','image/jpeg'].includes(f.type)||f.size<1||f.size>10*1024*1024))throw Error('Use JPG or PNG screenshots, up to 10 MB each.');
 if(files.reduce((n,f)=>n+f.size,0)>150*1024*1024)throw Error('Keep each upload below 150 MB.');
}
// Directory searches are paginated; the default quick-search response is only 30 names.
export async function loadFullPortalRoster(call){
 const members=[];let total=0;
 for(let page=0;page<10;page++){
  const result=await call({action:'player-search',query:'',browse:true,directoryView:true,page,pageSize:100,sort:'name',filter:{mode:'all',children:[{field:'alliance',op:'eq',value:'NvSP'},{field:'server',op:'eq',value:'1616'}]}});
  if(!Array.isArray(result?.players)||!Number.isInteger(Number(result.totalCount)))throw Error('The full roster could not be loaded. Retry before matching.');
  total=Number(result.totalCount);members.push(...result.players);
  if(members.length>=total)return portalRoster(members);
  if(!result.players.length)break;
 }
 throw Error('The roster response was incomplete. Retry before matching.');
}

export function vsRowCandidates(roster,row,browse=false){
 const names=[...new Set([row.name,...(row.ocrAlternatives||[])].filter(Boolean))],weak=row.ocrWeakAlternatives||[];
 const pool=vsCandidates(roster,names,browse);if(!weak.length)return pool;
 const strong=new Map(vsCandidates(roster,names.filter(n=>!weak.includes(n)),true).map(p=>[p.key,p.nameSimilarity]));
 return pool.map(p=>p.nameSimilarity===1&&strong.get(p.key)!==1?{...p,nameSimilarity:.98,strength:'Low-confidence reading — compare screenshot'}:p);
}

// The authorized weekly query includes recorded participants even after a transfer or departure.
// Donations deliberately continue to use loadFullPortalRoster (current NvSP only).
export async function loadWeeklyPortalRoster(call,week){
 vsReference('weekly',week);
 const [members,moves]=await Promise.all([readWeeklyMembers(call,week),readNvSPMoves(call,week)]);
 if(!Array.isArray(moves?.notes)||moves.error)throw Error('The weekly NvSP roster could not be loaded. Retry before matching.');
 return portalRoster(nvspVsRoster(members,week,moves.notes),{weekly:true});
}
async function readWeeklyMembers(call,week){
 const members=[];let total=0;
 for(let page=0;page<100;page++){
  const result=await call({action:'player-search',query:'',browse:true,alliance:'NvSP',server:'',sort:'name',week,duelView:true,page});
  if(!Array.isArray(result))throw Error('The weekly NvSP roster could not be loaded. Retry before matching.');
  total=Number(result[0]?.totalCount??total);
  if(!Number.isInteger(total)||total<0)throw Error('The weekly roster response was incomplete.');
  members.push(...result);
  if(members.length>=total)return members;
  if(!result.length)break;
 }
 throw Error('The weekly roster response was incomplete. Retry before matching.');
}

