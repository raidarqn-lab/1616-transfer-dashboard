// Explicit flags adapter for the published LWServers player snapshot.
// It first validates the supported Toolkit player contract, then validates the
// additional country field from the same response hash. Never bypass a failed
// Toolkit read. Raw codes are profile labels, not verified nationality/location.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';

export function normalizeProfileFlags(raw,normalized){
 if(!Array.isArray(raw)||raw.length!==normalized.players.length)throw Error('Flag source population mismatch');
 const identities=new Map(normalized.players.map(p=>[p.uid,p]));
 if(identities.size!==raw.length)throw Error('Duplicate flag source identities');
 const seen=new Set();
 return raw.map(row=>{
  const p=identities.get(row.uid);
  if(!p||seen.has(row.uid)||p.warzone!==row.warzone)throw Error('Flag source identity mismatch');
  seen.add(row.uid);
  const value=row.country;
  if(value!=null&&(typeof value!=='string'||value.length>32))throw Error('Unsupported profile flag shape');
  return {uid:p.uid,server:p.warzone,profileFlag:value??null,observedAt:p.sourceRecordConfirmedAt??null,snapshotStatus:p.snapshotStatus};
 });
}

export async function collectPlayerFlags({LWClient,output,minServer=1575,maxServer=1636,progress=()=>{}}){
 if(!Number.isInteger(minServer)||!Number.isInteger(maxServer)||minServer<1||maxServer<minServer||maxServer-minServer>100)throw Error('Choose a bounded explicit server range');
 await mkdir(output,{recursive:true,mode:0o700});
 const manifest={format:'nova-player-flags',version:1,minServer,maxServer,startedAt:new Date().toISOString(),sources:[]};
 for(let server=minServer;server<=maxServer;server++){
  const c=new LWClient(),normalized=await c.players(c.resolveServer(server));
  const evidence=await c.transport.read(normalized.sourceUrl);
  if(evidence.responseSha256!==normalized.responseSha256)throw Error('Flag source changed during validation; rerun this server');
  const players=normalizeProfileFlags(evidence.raw,normalized);
  if(players.some(p=>p.server!==server))throw Error('Flag source server mismatch');
  const source={server,sourceUrl:evidence.sourceUrl,responseSha256:evidence.responseSha256,retrievedAt:evidence.retrievedAt,records:players.length,
   available:players.filter(p=>typeof p.profileFlag==='string'&&p.profileFlag.length>0).length,
   unknown:players.filter(p=>p.profileFlag==='UN').length,custom:players.filter(p=>p.profileFlag&&!/^[A-Z]{2}$/.test(p.profileFlag)).length};
  await writeFile(join(output,server+'.json'),JSON.stringify({source,players}),{mode:0o600});
  manifest.sources.push(source);progress({server,...source});
 }
 manifest.completedAt=new Date().toISOString();
 await writeFile(join(output,'manifest.json'),JSON.stringify(manifest,null,2),{mode:0o600});return manifest;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [toolkit,target,min='1575',max='1636']=process.argv.slice(2);
 if(!toolkit||!target)throw Error('Supply Toolkit root and private output');
 const output=resolve(target),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
 if(output===repo||output.startsWith(repo+'/'))throw Error('Keep source exports outside the public checkout');
 const {LWClient}=await import(pathToFileURL(join(resolve(toolkit),'dist/src/client.js')));
 const manifest=await collectPlayerFlags({LWClient,output,minServer:Number(min),maxServer:Number(max)});
 console.log(JSON.stringify({complete:true,servers:manifest.sources.length,records:manifest.sources.reduce((n,s)=>n+s.records,0),available:manifest.sources.reduce((n,s)=>n+s.available,0),unknown:manifest.sources.reduce((n,s)=>n+s.unknown,0),custom:manifest.sources.reduce((n,s)=>n+s.custom,0)}));
}
