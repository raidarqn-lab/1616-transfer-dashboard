import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
// Static local module graph only. Dynamic features and remote auth SDKs are excluded.
export async function startupInventory(read=file=>fs.readFile(path.join(root,file),'utf8')){
 const html=await read('alliance-hub.html');
 const pending=[...html.matchAll(/<script[^>]+src="\.\/([^\"]+)"/g)].map(match=>match[1]),modules=new Map();
 while(pending.length){
  const url=pending.pop();if(modules.has(url))continue;
  const file=url.split('?')[0],source=await read(file);modules.set(url,Buffer.byteLength(source));
  for(const match of source.matchAll(/\b(?:import|export)\s+(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/g))if(match[1].startsWith('./'))pending.push(path.posix.join(path.posix.dirname(file),match[1]));
 }
 return {modules:modules.size,bytes:[...modules.values()].reduce((a,b)=>a+b,0),styles:[...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*\shref=/g)].length};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const reference=process.argv.find(arg=>arg.startsWith('--compare='))?.slice(10);
 const after=await startupInventory();
 const before=reference?await startupInventory(file=>execFileSync('git',['show',reference+':'+file],{cwd:root,encoding:'utf8'})):undefined;
 console.log(JSON.stringify(before?{before,after}:after,null,2));
}
