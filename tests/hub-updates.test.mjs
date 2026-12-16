import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {releases,upcomingReleases} from '../hub-release-notes.mjs';
import {createUpdatePager,publishedUpdates} from '../hub-versions.mjs';

const build={
 path:'dynamic/pages/pages-build-deployment',event:'dynamic',head_branch:'main',
 status:'completed',conclusion:'success',run_number:689,head_sha:'a'.repeat(40),
 created_at:'2026-12-14T21:55:15Z',
 actor:{id:1658856,login:'Sunnyharry',name:'PRIVATE'},
 triggering_actor:{id:329330728,login:'raidarqn-lab'},
 head_commit:{message:'PRIVATE (#269)\n\nPRIVATE',author:{name:'PRIVATE',email:'private@example.com'}}
};

test('successful Pages builds on main only, newest first, one per revision',()=>{
 const older={...build,run_number:688,head_sha:'b'.repeat(40)};
 const invalid=[{path:'other'},{event:'pull_request'},{head_branch:'feature'},
  {conclusion:'failure'},{status:'in_progress'},{run_number:null},{created_at:'invalid'},{head_sha:'../'}];
 assert.deepEqual(publishedUpdates(invalid.map(item=>({...build,...item}))),[]);
 assert.deepEqual(publishedUpdates([older,build,build]).map(row=>row.version),[689,688]);
});

test('attribution uses the original GitHub actor, never a retry account or Git author',()=>{
 const [row]=publishedUpdates([build]);
 assert.equal(row.account,'@Sunnyharry');
 assert.equal('pr' in row,false);
 assert.equal(row.title,'PvP lineup sharing');
 assert.match(row.summary,/lineup without signing in/);
 assert.equal(row.date,build.created_at);
 assert.doesNotMatch(JSON.stringify(row),/PRIVATE|example.com/);
});

test('logs unreviewed pushes without copying personal text or unknown handles',()=>{
 const [entry]=publishedUpdates([{...build,run_number:99999,actor:{id:100,login:'PRIVATE'},head_commit:{message:'Fix train for PRIVATE <private@example.com> (#77777)'}}]);
 assert.match(entry.summary,/pending review/);
 assert.doesNotMatch(entry.summary,/train scheduling/i);
 assert.equal(entry.account,'GitHub #100');
 assert.doesNotMatch(JSON.stringify(entry),/PRIVATE|example.com/);
 assert.equal(publishedUpdates([{...build,actor:null}])[0].account,null);
 assert.equal(publishedUpdates([{...build,actor:{...build.actor,login:'PRIVATE'}}])[0].account,'GitHub #1658856');
});

test('every historical release has a self-contained description independent of Git metadata',()=>{
 const skipped=new Set([5,80,168,210,211,220,377,436,485,487]);
 for(let version=1;version<=748;version++){
  if(skipped.has(version))continue;
  assert.ok(releases[version], 'Missing summary for v'+version);
  const [row]=publishedUpdates([{...build,run_number:version,head_commit:null}]);
  assert.ok(row.title && row.summary && row.title!==row.summary);
  assert.ok(row.summary.length>=75 && row.summary.length<=250, 'Unexpected summary length for v'+version);
  assert.doesNotMatch(row.summary+row.title, /@|https?:|<|>|via upload/i);
 }
});

test('recent train changes identify the affected feature even without commit text',()=>{
 for(const [version,detail] of [[747,/PNG/],[745,/VIP column/],[742,/carriage/],[738,/Tabular/],[700,/Hold warning/]]){
  const [row]=publishedUpdates([{...build,run_number:version,head_commit:null}]);
  assert.match(row.summary,detail);
 }
});

test('a reviewed title can ship before the Pages run number is known',()=>{
 const note=(message,run_number=99999)=>publishedUpdates([{...build,run_number,head_commit:{message}}])[0];
 for(const [subject,copy] of upcomingReleases){
  for(const message of [subject,subject+' (#123)\n\nPRIVATE']){
   const row=note(message);
   assert.deepEqual([row.title,row.summary],copy);
   assert.doesNotMatch(JSON.stringify(row),/PRIVATE|example.com/);
  }
  assert.match(note(subject+' PRIVATE').summary,/pending review/);
  assert.equal(note(subject,747).summary,releases[747][1]);
 }
 assert.match(note('constructor').summary,/pending review/);
});

function batch(first, length) {
 return Array.from({length}, (_, i) => ({
  ...build,run_number:first-i,head_sha:(first-i).toString(16).padStart(40,'0')
 }));
}

test('20 releases per page with cached navigation across GitHub batches',async()=>{
 const calls=[];
 const read=createUpdatePager(async(url,options)=>{
  const target=new URL(url);
  assert.equal(target.hostname,'api.github.com');
  assert.equal(target.searchParams.get('event'),'dynamic');
  assert.equal(options.credentials,'omit');
  assert.equal(options.referrerPolicy,'no-referrer');
  const page=Number(target.searchParams.get('page'));
  calls.push(page);
  const runs=page===1?batch(100,50):batch(51,13); // one overlap when a newer build lands
  return {ok:true,json:async()=>({workflow_runs:runs,total_count:63})};
 });
 const first=await read(1),second=await read(2);
 assert.deepEqual(calls,[1]);
 const third=await read(3),last=await read(4);
 assert.deepEqual([first,second,third,last].map(p=>p.rows.length),[20,20,20,2]);
 assert.deepEqual([first,second,third,last].map(p=>p.hasNext),[true,true,true,false]);
 assert.deepEqual([first,second,third,last].flatMap(p=>p.rows.map(r=>r.version)),Array.from({length:62},(_,i)=>100-i));
 assert.deepEqual(await read(1),first);
 assert.deepEqual(calls,[1,2]);
});

test('unpublished builds do not leave gaps in a 20-release page',async()=>{
 const runs=batch(100,24);
 runs[0].status='in_progress';
 runs[10].conclusion='failure';
 runs[20].conclusion='cancelled';
 const read=createUpdatePager(async()=>({ok:true,json:async()=>({workflow_runs:runs})}));
 const first=await read(1);
 assert.equal(first.rows.length,20);
 assert.equal(first.rows[0].version,99);
 assert.equal(first.rows.at(-1).version,78);
 assert.equal((await read(2)).rows[0].version,77);
});

test('an exact last page has no empty Next page and a failed fetch retries the same batch',async()=>{
 let attempts=0;
 const read=createUpdatePager(async()=>{
  attempts++;
  if(attempts===1)return {ok:false,status:403};
  return {ok:true,json:async()=>({workflow_runs:batch(100,40)})};
 });
 await assert.rejects(read(1));
 assert.equal((await read(1)).rows.length,20);
 assert.equal((await read(2)).hasNext,false);
 assert.equal(attempts,2);
 await assert.rejects(read(0));
 await assert.rejects(createUpdatePager(async()=>({ok:true,json:async()=>({workflow_runs:[]})}))(1));
});

test('the Hub footer only links to history, which loads on its own page',()=>{
 const hub=readFileSync(new URL('../alliance-hub.html',import.meta.url),'utf8');
 assert.match(hub,/<footer[^>]*>[\s\S]*?href="\.\/portal-updates\.html"[\s\S]*?Portal updates[\s\S]*?Private leadership workspace[\s\S]*?<small class="project-credit"[^>]*>[^<]+<\/small>\s*<\/footer>/);
 assert.doesNotMatch(hub,/id="hub-updates"|hub-updates\.(mjs|css)|data-more/);
 const page=readFileSync(new URL('../portal-updates.html',import.meta.url),'utf8');
 assert.match(page,/href="\.\/alliance-hub\.html"/);
 assert.match(page,/src="\.\/hub-updates\.mjs/);
 assert.match(page,/data-previous[\s\S]+data-next/);
 assert.doesNotMatch(page,/alliance-hub\.js|supabase|<details|github\.com/i);
 const renderer=readFileSync(new URL('../hub-updates.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(renderer,/github\.com|createElement\(['"]a['"]\)|\.href\s*=/i);
});
