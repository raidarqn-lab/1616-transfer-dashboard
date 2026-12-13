// Private runtime input only. Never commit a player export or a reviewed key map.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export function normalizeSnapshot(rows,links={},now=Date.now()){
 if(!Array.isArray(rows)||!rows.length)throw Error('Empty snapshot');
 const ids=new Set(),targets=new Set();
 const out=rows.map(p=>{
  const uid=p.uid,seen=p.lastConfirmedAt?.seconds;
  if(typeof uid!=='string'||!/^\d{1,16}$/.test(uid)||!Number.isSafeInteger(Number(uid))||ids.has(uid)||
    Number(p.warzone)!==1616||p.snapshotStatus!=='present'||!Number.isInteger(seen)||seen<1||seen*1000>now+600000||
    typeof p.name!=='string'||!p.name.trim()||p.name.length>160)throw Error('Invalid UID, source date, player or server');
  ids.add(uid);
  const row={uid,name:p.name.trim(),seen,tag:p.alliance?.trim()||null};
  if(links[uid]){
   const link=links[uid],confirmed=typeof link==='object';
   const key=confirmed?link.key:link;
   if(targets.has(String(key))||!/^\d+$/.test(key))throw Error('Invalid reviewed link');
   row.link=String(key);targets.add(row.link);
   // A confirmed name is supplied only by the private operator map, never the snapshot.
   if(confirmed){
    if(rows.length!==1||typeof link.confirmedName!=='string'||!link.confirmedName.trim()||
       link.confirmedName.length>160||!row.tag||row.link===uid)throw Error('Invalid single-player confirmation');
    row.confirmedName=link.confirmedName;
   }
  }
  for(const [key,n,limit] of [['level',p.level,100],['power',p.gamePower,1e15],['kills',p.kills,1e15],['professionLevel',p.pf?.[0],500]]){
   if(Number.isSafeInteger(n)&&n>0&&n<=limit)row[key]=n;
  }
  if(typeof p.avatarUrl==='string'&&/^https:\/\/lastwar-cdn\.akamaized\.net\/[^\s]+$/.test(p.avatarUrl))row.avatarUrl=p.avatarUrl;
  const at=Date.parse(p.thpSeenAt);
  if(p.thpIsLegacy===false&&Number(p.thpBoardServer)===1616&&Number.isSafeInteger(p.heroPower)&&p.heroPower>0&&
     p.heroPower!==p.gamePower&&at>=now-7*86400000&&at<=now+600000){
   row.heroPower=p.heroPower;row.thpSeenAt=p.thpSeenAt;
  }
  return row;
 });
 if(Object.keys(links).some(uid=>!ids.has(uid)))throw Error('Unknown UID link');
 return out;
}
export function prepareSql(data,links,approval=''){
 const batch=normalizeSnapshot(data,links);
 const digest=createHash('sha256').update(JSON.stringify(batch)).digest('hex');
 if(approval&&!/^[0-9a-f]{32}$/.test(approval))throw Error('Invalid preview digest');
 const template=readFileSync(new URL('refresh-1616.sql',import.meta.url),'utf8');
 const values={batch,digest,approval};
 return template.replace('/*INPUT*/',()=>"'"+JSON.stringify(values).replaceAll("'","''")+"'::jsonb");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [source,links,digest]=process.argv.slice(2);
 process.stdout.write(prepareSql(JSON.parse(readFileSync(source)),JSON.parse(readFileSync(links)),digest));
}
