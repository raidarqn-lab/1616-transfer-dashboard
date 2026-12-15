// Read-only planning: PUBLIC_SNAPSHOTS AUTH_ROSTERS PRIVATE_OUTPUT SUPABASE_CLI
// Optional --current CURRENT_JSON uses a previously fetched narrow projection.
import {readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {planPlayerStatsRefresh} from '../backend/player-stats-refresh.mjs';
const [publicDir,rosterDir,target,cli,option,currentPath]=process.argv.slice(2);
if(!publicDir||!rosterDir||!target||!cli||(option&&option!=='--current')||(option&&!currentPath))throw Error('Supply public source directory, roster directory, private output, Supabase CLI and optional --current file');
const output=resolve(target),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
if(output===repo||output.startsWith(repo+'/'))throw Error('Keep player import artifacts outside the public checkout');
mkdirSync(output,{recursive:true,mode:0o700});
let current;
if(currentPath)current=JSON.parse(readFileSync(currentPath,'utf8'));
else{
 const query=resolve(fileURLToPath(new URL('../backend/player-stats-projection.sql',import.meta.url)));
 const response=spawnSync(cli,['db','query','--linked','--project-ref','dycbjythqwumyzseskfh','--file',query,'-o','json'],{encoding:'utf8',maxBuffer:60e6,timeout:90000});
 if(response.status!==0)throw Error('Current stats projection failed: '+String(response.stderr).slice(0,1500));
 current=JSON.parse(response.stdout);
}
if(!Array.isArray(current.rows))throw Error('Expected narrow projection rows');
writeFileSync(join(output,'current.json'),JSON.stringify(current),{mode:0o600});
const publicSources=Array.from({length:62},(_,i)=>JSON.parse(readFileSync(join(publicDir,(1575+i)+'.json'),'utf8')));
const rosters=readdirSync(rosterDir).filter(file=>file.endsWith('.json')).sort().map(file=>JSON.parse(readFileSync(join(rosterDir,file),'utf8'))).filter(x=>x.source?.sourceKind==='authenticated-roster'&&x.source.server>=1575&&x.source.server<=1636);
const plan=planPlayerStatsRefresh(current.rows,[...publicSources,...rosters]);
writeFileSync(join(output,'plan.json'),JSON.stringify(plan,null,2),{mode:0o600});
console.log(JSON.stringify({output,publicSources:publicSources.length,authenticatedRosters:rosters.length,digest:plan.digest,...plan.summary}));
