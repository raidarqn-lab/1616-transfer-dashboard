// node deployment/run-player-rank-refresh.mjs PLAN PRIVATE_OUTPUT SUPABASE_CLI preview
// node deployment/run-player-rank-refresh.mjs PLAN PRIVATE_OUTPUT SUPABASE_CLI apply EXACT_PLAN_DIGEST
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {rankRefreshChunkSQL,rankPlanDigest,validateRankPreviewReceipt} from '../backend/player-rank-refresh.mjs';
const [planPath,target,cli,mode='preview',digest]=process.argv.slice(2);
if(!planPath||!target||!cli||!['preview','apply'].includes(mode))throw Error('Supply plan, private output, Supabase CLI and preview/apply');
const output=resolve(target),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
if(output===repo||output.startsWith(repo+'/'))throw Error('Keep rank import artifacts outside the public checkout');
const plan=JSON.parse(readFileSync(planPath,'utf8'));
if(rankPlanDigest(plan)!==plan.digest)throw Error('Rank plan content no longer matches its reviewed digest');
if(mode==='apply'&&digest!==plan.digest)throw Error('Exact reviewed plan digest required');
mkdirSync(output,{recursive:true,mode:0o700});
const chunkSize=2000; // Fixed partition; review production rollback timings before apply.
const templateDigest=createHash('sha256').update(readFileSync(new URL('../backend/player-rank-refresh.sql',import.meta.url))).digest('hex');
for(let start=0;start<plan.changes.length;start+=chunkSize){
 const file=join(output,mode+'-'+start+'.sql'),resultFile=join(output,mode+'-'+start+'.json');
 if(mode==='apply')validateRankPreviewReceipt(JSON.parse(readFileSync(join(output,'preview-'+start+'.json'),'utf8')),{digest:plan.digest,templateDigest,start,written:Math.min(chunkSize,plan.changes.length-start)});
 writeFileSync(file,rankRefreshChunkSQL(plan,start,chunkSize,{apply:mode==='apply'}),{mode:0o600});
 const result=spawnSync(cli,['db','query','--linked','--project-ref','dycbjythqwumyzseskfh','--file',file,'-o','json'],{encoding:'utf8',maxBuffer:5e6,timeout:90000});
 if(result.status!==0)throw Error('Rank chunk '+start+' failed: '+String(result.stderr).slice(0,1500));
 const parsed=JSON.parse(result.stdout),report=parsed.rows?.[0]?.result;
 if(!report||(!report.alreadyApplied&&report.written!==Math.min(chunkSize,plan.changes.length-start)))throw Error('Unconfirmed rank import result for chunk '+start);
 writeFileSync(resultFile,JSON.stringify({digest:plan.digest,templateDigest,...report}),{mode:0o600});
 console.log(JSON.stringify({mode,processed:Math.min(start+chunkSize,plan.changes.length),total:plan.changes.length,...report}));
}
console.log(JSON.stringify({mode,complete:true,processed:plan.changes.length,digest:plan.digest}));
