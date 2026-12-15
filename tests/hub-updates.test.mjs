import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fetchUpdates,publishedUpdates} from '../hub-versions.mjs';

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
 assert.equal(row.pr,269);
 assert.match(row.title,/lineup/);
 assert.equal(row.date,build.created_at);
 assert.doesNotMatch(JSON.stringify(row),/PRIVATE|example.com/);
});

test('logs unreviewed pushes without copying personal text or unknown handles',()=>{
 const [entry]=publishedUpdates([{...build,actor:{id:100,login:'PRIVATE'},head_commit:{message:'Fix train for PRIVATE <private@example.com> (#77777)'}}]);
 assert.equal(entry.title,'Train');
 assert.equal(entry.pr,77777);
 assert.equal(entry.account,'GitHub #100');
 assert.doesNotMatch(JSON.stringify(entry),/PRIVATE|example.com/);
 assert.equal(publishedUpdates([{...build,actor:null}])[0].account,null);
 assert.equal(publishedUpdates([{...build,actor:{...build.actor,login:'PRIVATE'}}])[0].account,'GitHub #1658856');
});

test('public feed omits credentials and the portal URL, and errors allow retry',async()=>{
 const rows=await fetchUpdates(async(url,options)=>{
  assert.equal(new URL(url).hostname,'api.github.com');
  assert.equal(options.credentials,'omit');
  assert.equal(options.referrerPolicy,'no-referrer');
  return {ok:true,json:async()=>({workflow_runs:[build]})};
 });
 assert.equal(rows.length,1);
 await assert.rejects(fetchUpdates(async()=>({ok:false,status:403})));
 await assert.rejects(fetchUpdates(async()=>({ok:true,json:async()=>({workflow_runs:[]})})));
});

test('the shared update disclosure follows the dynamic section anchor and precedes the project credit',()=>{
 const html=readFileSync(new URL('../alliance-hub.html',import.meta.url),'utf8');
 assert.match(html,/<\/footer>\s*<details id="hub-updates">[\s\S]+?<\/details>\s*<small class="project-credit"/);
 assert.match(html,/src="\.\/hub-updates\.mjs/);
});
