const PHOTO_HOST='lastwar-cdn.akamaized.net';
export const SNAPSHOT_URL='https://lwservers.com/data/snapshots/1573-1700/players/1616.json';
const number=(value,label)=>{if(value==null)return null;if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>1e15)throw Error(`Invalid ${label}. Copy the roster again.`);return value;};
function photo(value){if(value==null||value==='')return null;try{const url=new URL(value);if(url.protocol==='https:'&&url.hostname===PHOTO_HOST&&!url.username&&!url.password&&!url.port)return url.href;}catch{}throw Error('The roster contains an unsupported photo address.');}
// The roster endpoint can lag behind player photos. Prefer the freshly fetched
// public player snapshot for the exact UID; use the roster when it has no photo.
export function rosterPhoto(member,snapshotRow){
 for(const value of [snapshotRow?.avatarUrl,member?.avatarUrl]){try{const src=photo(value);if(src)return src;}catch{}}
 return null;
}
export function parseRoster(text,now=Date.now()){
 if(typeof text!=='string'||text.length>500000)throw Error('Paste a roster export smaller than 500 KB.');
 let raw;try{raw=JSON.parse(text);}catch{throw Error('Paste the JSON copied by the NvSP roster bookmark.');}
 if(raw?.nvspRoster!==1||Number(raw.wz)!==1616||!Array.isArray(raw.members)||raw.members.length<1||raw.members.length>150)throw Error('This must be an NvSP roster export for server 1616.');
 if(raw.alliance&&raw.alliance!=='NvSP')throw Error('Choose the NvSP roster.');
 const at=Date.parse(raw.at);if(!Number.isFinite(at)||at>now+600000||at<now-30*86400000)throw Error('Copy a fresh roster from LWServers; this export is missing a date or is over 30 days old.');
 const ids=new Set();
 const members=raw.members.map(row=>{
  if(typeof row.uid!=='string'||!/^\d{1,30}$/.test(row.uid)||ids.has(row.uid))throw Error('Each member must have a unique text player ID.');ids.add(row.uid);
  if(typeof row.name!=='string'||!row.name.trim()||row.name.trim().length>160)throw Error('A member has an invalid name.');
  let rank=row.rank==null?null:String(row.rank).trim().toUpperCase();if(rank&&/^[1-5]$/.test(rank))rank='R'+rank;if(rank&&!/^R[1-5]$/.test(rank))throw Error('A member has an invalid rank.');
  const level=number(row.level??row.cityLevel,'HQ level');if(level!=null&&(!Number.isInteger(level)||level>100))throw Error('A member has an invalid HQ level.');
  return {uid:row.uid,name:row.name.trim(),avatarUrl:photo(row.avatarUrl),rank:rank||null,level,power:number(row.power,'total power')};
 });
 return {nvspRoster:1,wz:1616,at:new Date(at).toISOString(),updateNames:false,members};
}
export function enrichRoster(roster,snapshot,now=Date.now()){
 if(!Array.isArray(snapshot))throw Error('The public player snapshot has an unexpected format.');
 const byUid=new Map();for(const row of snapshot){const uid=String(row.uid??'');if(!/^\d+$/.test(uid)||byUid.has(uid))throw Error('The public snapshot has conflicting player IDs.');byUid.set(uid,row);}
 return {...roster,members:roster.members.map(member=>{
  const s=byUid.get(member.uid);if(!s)return member;
  const merged={...member,avatarUrl:rosterPhoto(member,s)};
  // Membership and names always come from the pasted roster, not the partial board.
  for(const [target,value] of [['kills',s.kills],['professionLevel',s.pf?.[0]]])if(typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=1e15)merged[target]=value;
  const seen=Date.parse(s.thpSeenAt),hp=s.heroPower,legacy=s.thpIsLegacy===true||s.thpIsLegacy===1;
  const suspect=typeof s.gamePower==='number'&&hp===s.gamePower;
  if(typeof hp==='number'&&Number.isFinite(hp)&&hp>0&&hp<=1e15&&!legacy&&!suspect&&Number.isFinite(seen)&&seen>=now-7*86400000&&seen<=now+600000){merged.heroPower=hp;merged.thpSeenAt=new Date(seen).toISOString();merged.thpIsLegacy=false;merged.powerSource='public-snapshot';}
  return merged;
 })};
}
export function rosterBookmark(){
 const code=`(async()=>{try{if(location.hostname!=='lwservers.com'&&!location.hostname.endsWith('.lwservers.com'))throw Error('Open LWServers and sign in before using this bookmark.');const {loadRoster}=await import('/js/dsb-roster.js');const rows=await loadRoster(1616,'NvSP');if(!Array.isArray(rows)||!rows.length)throw Error('No NvSP members were returned. Check your LWServers sign-in.');const PHOTO_HOST=${JSON.stringify(PHOTO_HOST)};const photo=${photo.toString()};const rosterPhoto=${rosterPhoto.toString()};let photos=[];try{const response=await fetch(${JSON.stringify(SNAPSHOT_URL)},{cache:'no-store',signal:AbortSignal.timeout(15000)});if(response.ok){const snapshot=await response.json();if(Array.isArray(snapshot))photos=snapshot;}}catch{}const data=JSON.stringify({nvspRoster:1,wz:1616,alliance:'NvSP',at:new Date().toISOString(),members:rows.map(p=>({uid:String(p.uid),name:p.name,power:p.power,level:p.level??p.cityLevel,avatarUrl:rosterPhoto(p,photos.find(s=>String(s.uid)===String(p.uid))),rank:p.rank}))});const box=document.createElement('dialog');box.style.cssText='background:#fff7e7;color:#302b25;border:1px solid #be9d66;border-radius:14px;padding:20px;max-width:480px;width:90%;font:14px/1.5 system-ui';const heading=document.createElement('h2');heading.textContent=rows.length+' NvSP Members Ready';heading.style.margin='0 0 8px';const note=document.createElement('p');note.textContent='Copy this roster, including available profile photos, then return to Alliance Hub → NvSP Roster → Refresh Roster. Missing photos keep the saved photo.';const input=document.createElement('textarea');input.value=data;input.readOnly=true;input.style.cssText='width:100%;height:100px;box-sizing:border-box;font:12px monospace';input.setAttribute('aria-label','NvSP roster export');const copy=document.createElement('button');copy.textContent='Copy Roster';copy.style.cssText='padding:10px 14px;margin:12px 8px 0 0';copy.onclick=async()=>{try{await navigator.clipboard.writeText(data);copy.textContent='Copied ✓'}catch{input.focus();input.select();note.textContent='Press Ctrl+C or Command+C to copy the selected roster.'}};const close=document.createElement('button');close.textContent='Close';close.onclick=()=>box.close();box.addEventListener('close',()=>box.remove());box.append(heading,note,input,copy,close);document.body.append(box);box.showModal();try{await navigator.clipboard.writeText(data);copy.textContent='Copied ✓'}catch{}}catch(error){alert(error.message||'Unable to read the NvSP roster.')}})()`;
 return 'javascript:'+encodeURIComponent(code);
}
