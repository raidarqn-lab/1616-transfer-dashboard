import {releases} from './hub-release-notes.mjs?v=3';

// GitHub Pages automatically builds main. The original actor is the account
// behind that build, even if somebody else retries it. Git authors can differ.
const repository='raidarqn-lab/1616-transfer-dashboard';
const batchSize = 50;
const feed='https://api.github.com/repos/'+repository+'/actions/runs?branch=main&event=dynamic&per_page='+batchSize;
const handles=new Map([[1658856,'Sunnyharry'],[329330728,'raidarqn-lab']]);

// Until a deployment is reviewed, describe it with fixed vocabulary only.
// Git messages, profile names, emails and branch names must never become UI text.
const topics = [
  [/\bdig alerts?\b/i, 'Dig Alerts', 'Discord dig alerts'],
  [/discord/i, 'Discord', 'the Discord integration'],
  [/\bpvp\b|nvsp draft|novapvp|\bstorm\b/i, 'PvP Events', 'the event planner'],
  [/\btrains?\b|conductor/i, 'Train', 'train scheduling'],
  [/\bvs\b|alliance duel/i, 'VS', 'Alliance Duel'],
  [/\bbount(y|ies)\b/i, 'Bounties', 'bounty management'],
  [/passport/i, 'Member Passport', 'member Passports'],
  [/roster/i, 'Roster', 'the player roster'],
  [/\baccess\b|sign.in|login/i, 'Portal access', 'sign-in and account access'],
  [/announcement/i, 'Announcements', 'announcements'],
  [/attendance/i, 'Attendance', 'attendance tracking'],
  [/\bsearch\b/i, 'Search', 'portal search'],
  [/member/i, 'Members', 'member tools']
];

function releaseCopy(version, subject) {
  if (releases[version]) return releases[version];
  if (/^Improve the member announcement editor and publishing workflow(?: \(#\d+\))?$/.test(subject)) {
    return ['Member Announcements', 'Leaders can preview announcements, attach images and set expiry in server time. Category icons help members spot train schedules, rewards and event updates.'];
  }
  const topic = topics.find(([pattern]) => pattern.test(subject));
  if (!topic) return ['Alliance Hub', 'A new version of the portal was published. A detailed summary is pending review.'];
  const [, title, feature] = topic;
  const action = /^fix(ed|es)?\b/i.test(subject) ? 'Fixed an issue with ' :
    /^add(ed|s)?\b/i.test(subject) ? 'Added functionality to ' : 'Updated ';
  return [title, action + feature + '.'];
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
