import test from 'node:test';
import assert from 'node:assert/strict';
import {createDirectoryLookup} from '../directory-lookup.mjs';
test('repeated searches share a request and obsolete queued terms never load',async()=>{
 const lookup=createDirectoryLookup(),started=[],jobs=new Map();
 let current;
 function search(term){
  current=term;
  return lookup(term,()=>current===term,()=>{
   started.push(term);
   const job=Promise.withResolvers();jobs.set(term,job);return job.promise;
  });
 }
 const first=search('ab'),second=search('abc'),duplicate=search('abc');
 const stale=search('abcd'),latest=search('abcde');
 await Promise.resolve();
 assert.deepEqual(started,['ab','abc']);
 jobs.get('abc').resolve('match');
 assert.deepEqual(await Promise.all([second,duplicate]),['match','match']);
 assert.equal(await stale,undefined);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(started,['ab','abc','abcde']);
 jobs.get('abcde').resolve('final');jobs.get('ab').resolve('old');
 assert.equal(await first,'old');assert.equal(await latest,'final');
});
test('lookup retries errors, skips hidden views and never caches a completed response',async()=>{
 const lookup=createDirectoryLookup(),visible=()=>true;
 await assert.rejects(lookup('a',visible,async()=>{throw Error('offline')}),/offline/);
 assert.equal(await lookup('a',visible,()=>1),1);
 assert.equal(await lookup('a',visible,()=>2),2);
 assert.equal(await lookup('a',()=>false,()=>assert.fail()),undefined);
});
