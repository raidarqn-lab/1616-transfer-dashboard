import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const origin='https://portal.invalid/';
// Includes lazy features. These are source bytes, not compressed network transfers.
export async function portalInventory(read=file=>fs.readFile(path.join(root,file),'utf8')){
 const html=await read('alliance-hub.html');
 const imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1]||'{}').imports||{};
 const aliases=new Map(Object.entries(imports).map(([from,to])=>[new URL(from,origin).href,new URL(to,origin).href]));
 const resolve=(url,base=origin)=>{const absolute=new URL(url,base).href;return aliases.get(absolute)||absolute;};
 const queue=[...html.matchAll(/<script[^>]+src="(\.\/[^\"]+)"/g)].map(m=>resolve(m[1]));
 const modules=new Map(),files=new Map(),styles=new Map();
 for(const tag of html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)){
  const url=tag[0].match(/(?:data-)?href="([^\"]+)"/)?.[1];if(!url||/^https?:/.test(url))continue;
  const file=new URL(url,origin).pathname.slice(1);styles.set(file,{bytes:Buffer.byteLength(await read(file)),deferred:tag[0].includes('data-hub-style=')});
 }
 while(queue.length){
  const url=queue.pop();if(modules.has(url))continue;
  const file=new URL(url).pathname.slice(1),source=await read(file),bytes=Buffer.byteLength(source);
  modules.set(url,bytes);if(!files.has(file))files.set(file,new Set());files.get(file).add(url);
  if(file.startsWith("vendor/"))continue; // Prebundled vendor code has internal CommonJS paths, not browser imports.
  for(const match of source.matchAll(/['"](\.\/[^'"\s]+\.(?:m?js)(?:\?[^'"\s]*)?)['"]/g))queue.push(resolve(match[1],url));
 }
 const duplicates=[...files].filter(([,urls])=>urls.size>1).map(([file,urls])=>({file,instances:urls.size,extraBytes:([...urls].length-1)*modules.get([...urls][0])}));
 return {modules:modules.size,uniqueFiles:files.size,moduleBytes:[...modules.values()].reduce((a,b)=>a+b,0),duplicateBytes:duplicates.reduce((sum,item)=>sum+item.extraBytes,0),duplicates,initialStyles:[...styles.values()].filter(s=>!s.deferred).length,initialStyleBytes:[...styles.values()].filter(s=>!s.deferred).reduce((a,b)=>a+b.bytes,0),deferredStyles:[...styles.values()].filter(s=>s.deferred).length,largestModules:[...files].map(([file,urls])=>({file,bytes:modules.get([...urls][0])})).sort((a,b)=>b.bytes-a.bytes).slice(0,8)};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const reference=process.argv.find(arg=>arg.startsWith('--compare='))?.slice(10),after=await portalInventory();
 const before=reference?await portalInventory(file=>execFileSync('git',['show',reference+':'+file],{cwd:root,encoding:'utf8'})):undefined;
 console.log(JSON.stringify(before?{before,after}:after,null,2));
}
