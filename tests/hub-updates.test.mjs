import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPrivatePager,createUpdatePager,publishedUpdates} from '../hub-versions.mjs';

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
 assert.ok(!('title' in row)&&!('summary' in row));
 assert.equal(row.date,build.created_at);
 assert.doesNotMatch(JSON.stringify(row),/PRIVATE|example.com/);
});

test('logs unreviewed pushes without copying personal text or unknown handles',()=>{
 const [entry]=publishedUpdates([{...build,run_number:99999,actor:{id:100,login:'PRIVATE'},head_commit:{message:'Fix train for PRIVATE <private@example.com> (#77777)'}}]);
 assert.ok(!('summary' in entry));
 assert.equal(entry.account,'GitHub #100');
 assert.doesNotMatch(JSON.stringify(entry),/PRIVATE|example.com/);
 assert.equal(publishedUpdates([{...build,actor:null}])[0].account,null);
 assert.equal(publishedUpdates([{...build,actor:{...build.actor,login:'PRIVATE'}}])[0].account,'GitHub #1658856');
});

test('each page requests only its own private copy and rechecks the grant on repeat reads',async()=>{
 const calls=[];
 const read=createPrivatePager(async query=>{
  calls.push(query);
  return calls.length===3?{allowed:false}:{allowed:true,notes:{101:['Example','Private sample']}};
 },async()=>({ok:true,json:async()=>({workflow_runs:batch(101,22)})}));
 const first=await read(1);
 assert.equal(first.rows[0].summary,'Private sample');
 assert.match(first.rows[1].summary,/pending review/);
 assert.deepEqual(calls[0],{action:'hub-content-list',kind:'development-desk',operation:'portal-updates',versions:Array.from({length:20},(_,i)=>101-i)});
 assert.equal((await read(2)).rows.length,2);
 assert.deepEqual(calls[1].versions,[81,80]);
 await assert.rejects(read(1),/unavailable/);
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

test('old links delegate to the Hub without a public archive or footer route',()=>{
 const hub=readFileSync(new URL('../alliance-hub.html',import.meta.url),'utf8');
 assert.doesNotMatch(hub,/updates-link|portal-updates\.html/);
 assert.match(hub,/id="hub-sub-developer" hidden>[\s\S]*?data-hub-view="portal-updates" hidden/);
 assert.match(hub,/data-section="portal-updates" id="hub-updates" hidden/);
 const page=readFileSync(new URL('../portal-updates.html',import.meta.url),'utf8');
 assert.match(page,/content="0;url=.\/alliance-hub.html#portal-updates"/);
 assert.doesNotMatch(page,/<script|github\.com|data-previous|data-next/i);
 assert.throws(()=>readFileSync(new URL('../hub-release-notes.mjs',import.meta.url)),{code:'ENOENT'});
 const renderer=readFileSync(new URL('../hub-updates.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(renderer,/github\.com|createElement\(['"]a['"]\)|\.href\s*=/i);
});
