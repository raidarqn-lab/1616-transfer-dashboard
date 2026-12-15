// GitHub Pages automatically builds main. The original actor is the account
// behind that build, even if somebody else retries it. Git authors can differ.
const repository='raidarqn-lab/1616-transfer-dashboard';
const batchSize = 50;
const feed='https://api.github.com/repos/'+repository+'/actions/runs?branch=main&event=dynamic&per_page='+batchSize;
const handles=new Map([[1658856,'Sunnyharry'],[329330728,'raidarqn-lab']]);

// Reviewed release copy only. Never render arbitrary Git messages, author
// names, email addresses, branch names, or GitHub profile fields.
const notes=new Map([
 [271,'Added separate starter and substitute power averages to the CS and DS boards.'],
 [270,'Added version history to the Alliance Hub footer.'],
 [269,'Share a single PvP lineup without requiring sign-in.'],
 [268,'The PvP planner now builds directly from NovaPVP.'],
 [267,'Added the project credit to page footers.'],
 [266,'Added a second Master while keeping account management owner-only.'],
 [265,'Added a comet animation to the Alliance Hub loading screen.'],
 [264,'Made portal navigation easier to use on mobile.'],
 [263,'Adjusted the VS roster for players who left at the start of the week.'],
 [262,'Clarified Dig Alerts and added a switch for leaders.'],
 [261,'Leaders can edit Discord usernames in player profiles.'],
 [260,'Added Dig Alerts settings and alert history to player profiles.'],
 [259,'Added a practice week for train swaps and assignments.'],
 [258,'Unified the Alliance Hub loading screen.'],
 [257,'Separated train conductor edits from departure swaps.'],
 [256,'Updated rotation skips, exemptions and leadership decisions.'],
 [255,'Separated weekend leadership turns from weekday awards.'],
 [254,'Recovered skipped VS and donation screenshots from recordings.'],
 [253,'Separated weekend leadership rotation from ranks and permissions.'],
 [252,'Locked past absence changes after server reset.'],
 [251,'Published the new HQ and profession minimums in all member languages.'],
 [250,'Limited member Storm results to team assignments.'],
 [249,'Added starter and substitute roles to the Storm feed.'],
 [248,'Added round results for Meteorite and grouped Storm signups.'],
 [247,'Added weekly results to the member leaderboard.'],
 [246,'Paired train suggestion ranks with recorded scores.'],
 [245,'Added Meteorite suggestions and multilingual train exports.'],
 [244,'Added reasons for Alliance Standout awards to the train schedule.'],
 [243,'Train suggestions now fill in editable award reasons.'],
 [242,'Added the latest rotation turn to train suggestions and search.'],
 [241,'Added pages and evidence filters to train suggestions.'],
 [240,'Updated the weekly ledger and enabled VIP edits in both previews.']
]);

// Unreviewed pushes still get a version, change link and a safe topic.
const topics=[
 [/\bdig alerts?\b|discord/i,'Discord'],[/\bpvp\b|nvsp draft|novapvp/i,'PvP Events'],
 [/\btrains?\b|conductor/i,'Train'],[/\bvs\b/i,'VS'],[/\bbount(y|ies)\b/i,'Bounties'],
 [/\bpassport\b|roster|member/i,'Members'],[/\baccess\b|sign.in/i,'Portal access'],
 [/announcement/i,'Announcements'],[/attendance/i,'Attendance'],[/\bsearch\b/i,'Search']
];
function description(subject,pr){
 if(notes.has(pr))return notes.get(pr);
 if(subject.startsWith('Move Portal updates to a separate page'))return 'Moved Portal updates to a separate page with 20 releases per page.';
 return null;
}

export function publishedUpdates(runs){
 const entries=[],seen=new Set();
 for(const run of runs){
  if(run?.path!=='dynamic/pages/pages-build-deployment'||run.event!=='dynamic'||
     run.head_branch!=='main'||run.conclusion!=='success'||run.status!=='completed')continue;
  const {head_sha:sha,run_number:version,actor,created_at:date}=run;
  if(!/^[0-9a-f]{40}$/.test(sha)||seen.has(sha)||!Number.isSafeInteger(version)||version<1||!Number.isFinite(Date.parse(date)))continue;
  const subject=String(run.head_commit?.message||'').split(/\r?\n/,1)[0];
  const pr=Number(subject.match(/\(#(\d{1,9})\)$/)?.[1]||0);
  // Unknown or renamed accounts get their stable GitHub ID until reviewed.
  const handle=handles.get(actor?.id);
  const account=handle&&handle.toLowerCase()===actor?.login?.toLowerCase()?'@'+handle:
   Number.isSafeInteger(actor?.id)?'GitHub #'+actor.id:null;
  const note=description(subject,pr);
  const title=note||topics.find(([pattern])=>pattern.test(subject))?.[1]||'Alliance Hub';
  entries.push({sha,version,date,account,pr,title,topic:!note});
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
