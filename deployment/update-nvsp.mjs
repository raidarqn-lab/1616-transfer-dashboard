// Update the PvP planner (NovaPVP) in vendor/nvsp from a portal build of the NovaPVP source.
// In the NovaPVP project: npm run build:portal  →  then here: node deployment/update-nvsp.mjs <path-to>/dist-portal
// Keeps the self-hosted text-recognition files (ocr-assets.json lists them with sha256) and the hub logo.
import {cpSync,existsSync,readdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';

const from=process.argv[2];
if(!from||!existsSync(join(from,'index.html')))throw new Error('Usage: node deployment/update-nvsp.mjs <NovaPVP dist-portal folder>');
const out=new URL('../vendor/nvsp/',import.meta.url);
const keep=/^(worker\.min\.js|tesseract-core.*\.js|.*\.traineddata\.gz|ocr-LICENSE\.txt|ocr-assets\.json|nova-blue\.png)$/;
for(const name of readdirSync(out))if(!keep.test(name))rmSync(new URL(name,out),{recursive:true,force:true});
for(const name of readdirSync(from))if(name!=='_headers')cpSync(join(from,name),new URL(name,out).pathname.replace(/^\/(\w:)/,'$1'),{recursive:true});
console.log('vendor/nvsp updated. Bump plannerPath (?v=) in pvp-events-beta.mjs to the new NovaPVP version.');
