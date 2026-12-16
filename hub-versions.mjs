import {releases, upcomingReleases} from './hub-release-notes.mjs?v=4';

// GitHub Pages automatically builds main. The original actor is the account
// behind that build, even if somebody else retries it. Git authors can differ.
const repository='raidarqn-lab/1616-transfer-dashboard';
const batchSize = 50;
const feed='https://api.github.com/repos/'+repository+'/actions/runs?branch=main&event=dynamic&per_page='+batchSize;
const handles=new Map([[1658856,'Sunnyharry'],[329330728,'raidarqn-lab']]);

// Use Git metadata only to find reviewed copy. Do not display it or infer
// changes from keywords (e.g. a train poster change is not a scheduling change).
function releaseCopy(version, subject) {
  return releases[version] ?? upcomingReleases.get(subject.replace(/ \(#\d+\)$/, '')) ??
    ['Portal update', 'Release notes are pending review.'];
}

export function publishedUpdates(runs){
 const entries=[],seen=new Set();
 for(const run of runs){
  if(run?.path!=='dynamic/pages/pages-build-deployment'||run.event!=='dynamic'||
     run.head_branch!=='main'||run.conclusion!=='success'||run.status!=='completed')continue;
  const {head_sha:sha,run_number:version,actor,created_at:date}=run;
  if(!/^[0-9a-f]{40}$/.test(sha)||seen.has(sha)||!Number.isSafeInteger(version)||version<1||!Number.isFinite(Date.parse(date)))continue;
  const subject=String(run.head_commit?.message||'').split(/\r?\n/,1)[0];
  // Unknown or renamed accounts get their stable GitHub ID until reviewed.
  const handle=handles.get(actor?.id);
  const account=handle&&handle.toLowerCase()===actor?.login?.toLowerCase()?'@'+handle:
   Number.isSafeInteger(actor?.id)?'GitHub #'+actor.id:null;
  const [title,summary]=releaseCopy(version,subject);
  entries.push({sha,version,date,account,title,summary});
  seen.add(sha);
 }
 return entries.sort((a,b)=>b.version-a.version);
}

export const pageSize = 20;

// GitHub's batches can include repeat builds. Retain only the public display
// fields, and look ahead one version so Next never opens an empty page.
export function createUpdatePager(request = fetch) {
  const entries = [];
  const seen = new Set();
  let batch = 1, finished = false;
  return async function readPage(page) {
    if (!Number.isSafeInteger(page) || page < 1) throw RangeError('Invalid page');
    const end = page * pageSize;
    while (!finished && entries.length <= end) {
      const response = await request(feed + '&page=' + batch, {
        credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) throw Error('History unavailable');
      const {workflow_runs: runs, total_count: total} = await response.json();
      for (const row of publishedUpdates(runs)) {
        if (seen.has(row.sha)) continue;
        seen.add(row.sha);
        entries.push(row);
      }
      finished = runs.length < batchSize || batch * batchSize >= total;
      batch++;
    }
    if (!entries.length) throw Error('No published versions');
    return {rows: entries.slice(end - pageSize, end), hasNext: entries.length > end};
  };
}
