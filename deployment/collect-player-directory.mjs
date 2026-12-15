// Reads published LWToolkit snapshots. Exports stay outside the public checkout.
// node deployment/collect-player-directory.mjs TOOLKIT_ROOT PRIVATE_OUTPUT [MIN_SERVER]
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';

export function directorySourcePlayer(p){
 if(typeof p?.uid!=='string'||!/^\d{1,30}$/.test(p.uid)||typeof p.name!=='string'||!p.name.trim()||!Number.isInteger(p.warzone))throw Error('Invalid source identity');
 let avatarUrl=null;
 try{const u=new URL(p.profilePictureUrl);if(u.protocol==='https:'&&u.hostname==='lastwar-cdn.akamaized.net'&&!u.username&&!u.password)avatarUrl=u.href;}catch{}
 return {uid:p.uid,name:p.name,server:p.warzone,alliance:p.alliance||'',avatarUrl,
  heroPower:p.thpQualityFlags?.length?null:p.heroPower,gamePower:p.gamePower,kills:p.kills,hqLevel:p.baseLevel,
  profession:p.profession?.level??null,thpSeenAt:p.thpSeenAt??null,observedAt:p.sourceRecordConfirmedAt??null,
  snapshotStatus:p.snapshotStatus,qualityFlags:p.qualityFlags||[]};
}

export async function collectDirectory({LWClient,output,minServer=1575,progress=()=>{}}){
 await mkdir(output,{recursive:true,mode:0o700});
 const client=new LWClient(),catalog=client.listSegments(),manifests=[];
 for(const segment of catalog.segments.filter(s=>s.max>=minServer))manifests.push(await client.manifest(segment.id));
 const servers=[...new Set(manifests.flatMap(m=>m.warzones).filter(s=>s>=minServer))].sort((a,b)=>a-b);
 if(!servers.length)throw Error('The source has no declared servers in this range');
 const manifest={format:'nova-player-directory',version:1,minServer,maxServer:servers.at(-1),startedAt:new Date().toISOString(),
  catalogEvidence:catalog.evidence,manifests:manifests.map(m=>({segment:m.segment,sourceUrl:m.sourceUrl,responseSha256:m.responseSha256,generatedAt:m.generatedAt,warzones:m.warzones})),sources:[]};
 await writeFile(join(output,'manifest.json'),JSON.stringify(manifest,null,2),{mode:0o600});
 for(const server of servers){
  // A fresh client releases whole-snapshot cache memory between servers.
  const c=new LWClient(),result=await c.players(c.resolveServer(server));
  const players=result.players.map(directorySourcePlayer);
  if(players.some(p=>p.server!==server)||new Set(players.map(p=>p.uid)).size!==players.length)throw Error('Source identity conflict on '+server);
  const source={server,sourceUrl:result.sourceUrl,responseSha256:result.responseSha256,retrievedAt:result.retrievedAt,records:players.length,photos:players.filter(p=>p.avatarUrl).length};
  await writeFile(join(output,server+'.json'),JSON.stringify({source,players}),{mode:0o600});
  manifest.sources.push(source);
  if(manifest.sources.length%25===0)progress({servers:manifest.sources.length,totalServers:servers.length,records:manifest.sources.reduce((n,s)=>n+s.records,0)});
 }
 manifest.completedAt=new Date().toISOString();manifest.records=manifest.sources.reduce((n,s)=>n+s.records,0);manifest.photos=manifest.sources.reduce((n,s)=>n+s.photos,0);
 await writeFile(join(output,'manifest.json'),JSON.stringify(manifest,null,2),{mode:0o600});return manifest;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [toolkit,target,min]=process.argv.slice(2);
 if(!toolkit||!target)throw Error('Supply TOOLKIT_ROOT and PRIVATE_OUTPUT');
 const output=resolve(target),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
 if(output===repo||output.startsWith(repo+'/'))throw Error('Keep player exports outside the public checkout');
 const {LWClient}=await import(pathToFileURL(join(resolve(toolkit),'dist/src/client.js')));
 const m=await collectDirectory({LWClient,output,minServer:min?Number(min):1575,progress:console.log});
 console.log(JSON.stringify({complete:true,minServer:m.minServer,maxServer:m.maxServer,servers:m.sources.length,records:m.records,photos:m.photos,output}));
}
