// Apply only an explicitly reviewed plan; private SQL/results never enter the repo.
// node deployment/run-player-directory-refresh.mjs PLAN PRIVATE_OUTPUT SUPABASE_CLI preview
// node deployment/run-player-directory-refresh.mjs PLAN PRIVATE_OUTPUT SUPABASE_CLI apply EXACT_PLAN_DIGEST
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {refreshChunkSQL} from '../backend/player-directory-refresh.mjs';
const [planPath,target,cli,mode='preview',digest]=process.argv.slice(2);
if(!planPath||!target||!cli||!['preview','apply'].includes(mode))throw Error('Supply plan, private output, Supabase CLI and preview/apply');
const output=resolve(target),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
if(output===repo||output.startsWith(repo+'/'))throw Error('Keep import artifacts outside the public checkout');
const plan=JSON.parse(readFileSync(planPath,'utf8'));
if(createHash('sha256').update(JSON.stringify({changes:plan.changes,summary:plan.summary})).digest('hex')!==plan.digest)throw Error('Import plan content no longer matches its reviewed digest');
if(mode==='apply'&&digest!==plan.digest)throw Error('Exact reviewed plan digest required');
mkdirSync(output,{recursive:true,mode:0o700});
let processed=0;
for(let start=0;start<plan.changes.length;start+=500){
 const file=join(output,mode+'-'+start+'.sql'),resultFile=join(output,mode+'-'+start+'.json');
 writeFileSync(file,refreshChunkSQL(plan,start,500,{apply:mode==='apply'}),{mode:0o600});
 const result=spawnSync(cli,['db','query','--linked','--project-ref','dycbjythqwumyzseskfh','--file',file,'-o','json'],{encoding:'utf8',maxBuffer:5e6,timeout:90000});
 if(result.status!==0)throw Error('Chunk '+start+' failed: '+String(result.stderr).slice(0,1500));
 const parsed=JSON.parse(result.stdout),report=parsed.rows?.[0]?.result;
 if(!report||(!report.alreadyApplied&&report.written!==Math.min(500,plan.changes.length-start)))throw Error('Unconfirmed import result for chunk '+start);
 writeFileSync(resultFile,JSON.stringify({digest:plan.digest,...report}),{mode:0o600});
 processed+=Math.min(500,plan.changes.length-start);
 console.log(JSON.stringify({mode,processed,total:plan.changes.length,...report}));
}
console.log(JSON.stringify({mode,complete:true,processed,digest:plan.digest}));
