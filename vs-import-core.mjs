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
export function portalRoster(players){
 if(!Array.isArray(players))throw Error('The NvSP roster could not be loaded. Retry before matching.');
 const seen=new Set();const members=players.filter(p=>!p.deleted&&!p.mergedInto&&String(p.server)==='1616'&&['nvsp','novasapphire','nvspnovasapphire'].includes(String(p.alliance||'').toLowerCase().replace(/[^a-z0-9]/g,''))).map(p=>{
  const key=String(p.key||'');if(!key||seen.has(key))throw Error('The roster contains conflicting player links. Refresh before matching.');seen.add(key);
  return {...p,uid:String(p.sourceUid||p.uid||key),contactKey:key,preferredMatchingName:p.name,linkState:'linked',previousNames:[p.previousName,...(p.previousGameNames||[])].map(text).filter(n=>n&&!/^new\s+contact$/i.test(n)),matchingNames:[p.translatedName,p.nickname,...(p.aliases||[]).map(text)].filter(Boolean)};
 });
 if(!members.length)throw Error('No current NvSP members returned. Retry before matching.');
 return {tag:'NvSP',server:1616,members};
}
export function vsCandidates(roster,names,browse=false){return rosterCandidates([roster],{server:1616,tag:'NvSP',names,browse}).map(p=>({...p,rosterSource:'portal'}));}
export function availablePlayer(profile,rows,current){return !!profile?.key&&!rows.some(r=>r!==current&&!r.excluded&&String(r.playerKey)===String(profile.key));}
export function validateScreenshots(files){
 if(!files.length||files.length>30)throw Error('Choose 1–30 screenshots per upload.');
 if(files.some(f=>!['image/png','image/jpeg'].includes(f.type)||f.size<1||f.size>10*1024*1024))throw Error('Use JPG or PNG screenshots, up to 10 MB each.');
 if(files.reduce((n,f)=>n+f.size,0)>150*1024*1024)throw Error('Keep each upload below 150 MB.');
}
