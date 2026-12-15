// node deployment/plan-player-rank-refresh.mjs PRIVATE_CURRENT_JSON PRIVATE_COLLECTION_DIR PRIVATE_PLAN_JSON
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {planPlayerRankRefresh} from '../backend/player-rank-refresh.mjs';
const [currentFile,sourceDir,planFile,mode]=process.argv.slice(2);
if(!currentFile||!sourceDir||!planFile)throw Error('Supply narrow current snapshot, completed collection directory, private output plan');
const repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
for(const value of [currentFile,sourceDir,planFile]){const path=resolve(value);if(path===repo||path.startsWith(repo+'/'))throw Error('Keep source and import artifacts outside the public checkout');}
const current=JSON.parse(readFileSync(resolve(currentFile),'utf8')),collection=JSON.parse(readFileSync(join(resolve(sourceDir),'roster-collection-manifest.json'),'utf8'));
const allowPartial=mode==='--import-collected';
if(collection.status!=='complete'&&!(allowPartial&&collection.status==='stopped-by-user'))throw Error('Stopped collections require explicit --import-collected');
const envelopes=collection.tasks.filter(t=>collection.completed.includes(t.id)).map(t=>JSON.parse(readFileSync(join(resolve(sourceDir),'rosters',t.id+'.json'),'utf8')));
const plan=planPlayerRankRefresh(Array.isArray(current)?current:current.rows,envelopes,{collection,allowPartial,minServer:collection.minServer,maxServer:collection.maxServer});
writeFileSync(resolve(planFile),JSON.stringify(plan),{mode:0o600});
console.log(JSON.stringify({digest:plan.digest,summary:plan.summary,reviewReasons:plan.review.reduce((out,row)=>(out[row.reason]=(out[row.reason]||0)+1,out),{})}));
