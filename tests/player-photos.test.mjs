import test from 'node:test';
import assert from 'node:assert/strict';
import {photoHandler} from '../supabase/functions/player-photos/handler.mjs';
import {cleanPhotos,matchingCopy} from '../player-photos.mjs';

const url='https://example.supabase.co',service='sb_secret_fixture',ticket='5f4d10dd-2bba-4506-8202-b11b5766d6e3';
const origin='https://portal.join1616.com',source='https://lastwar-cdn.akamaized.net/a.jpg';
const id='22664488-1200-1234-5678-019900008877';
const headers={'Content-Type':'application/json',origin,apikey:'sb_publishable_fixture','x-portal-token':'fixture'};
const request=(body,extra={})=>new Request(url,{method:'POST',headers:{...headers,...extra},body:JSON.stringify(body)});
const worker=()=>new Request(url,{method:'POST',headers:{'x-photo-worker':ticket}});
const response=data=>Response.json(data);
const handler=fetcher=>photoHandler({url,service,fetcher});

test('refuses requests without a portal token or a scheduler ticket',async()=>{
 let calls=0;const handle=handler(()=>calls++);
 for(const req of [request({},{origin:'https://evil.invalid'}),request({},{'x-portal-token':''}),
  new Request(url,{method:'POST',headers:{'x-photo-worker':'wrong'}}),request({playerKey:'a'.repeat(2500)})]){
  assert([400,403].includes((await handle(req)).status));
 }
 assert.equal(calls,0);
});
test('exact authorized player only, server-selected object, short-lived signed URL',async()=>{
 const calls=[];
 const handle=handler((target,options)=>{
  calls.push([target,options]);
  if(target.endsWith('/nova-bounty'))return response({key:'p',photoHistory:[{url:source,asset:id},{url:source,asset:id}]});
  return response([{path:'game/'+id,signedURL:'/object/sign/nova-player-photos/game/'+id+'?token=test'}]);
 });
 const r=await handle(request({playerKey:'p',staffEmail:'forged',asset:'evil',action:'worker'}));
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
 assert.equal(calls.length,2);
 assert.deepEqual(JSON.parse(calls[0][1].body),{action:'profile',playerKey:'p',photoHistoryOnly:true,includeActivity:false});
 assert.equal(calls[0][1].headers.apikey,headers.apikey);
 assert.equal(calls[1][1].headers.apikey,service);
 assert.deepEqual(JSON.parse(calls[1][1].body),{paths:['game/'+id],expiresIn:900});
 const rows=(await r.json()).photos;
 assert.equal(rows[0].copy,url+'/storage/v1/object/sign/nova-player-photos/game/'+id+'?token=test');
 assert.equal(rows[0].asset,undefined);
 assert.equal(rows.length,2);
});
test('stale, mismatched and unauthorized profile replies never mint signed links',async()=>{
 for(const result of [{key:'other',photoHistory:[{asset:id}]},{key:'p',details:{}},{}]){
  const calls=[];const handle=handler(path=>{calls.push(path);return response(result);});
  assert.equal((await handle(request({playerKey:'p'}))).status,403);
  assert.equal(calls.length,1);
 }
});
test('archive worker bounds downloads, denies credential leakage, records failures and never overwrites',async()=>{
 const jobs=[source,'https://other.invalid',source+'?big',source+'?fake',source+'?gone',source+'?duplicate'].map((url,i)=>({id:i,url,tries:1}));
 const receipts=[],uploads=[],downloads=[];
 const handle=handler((target,options)=>{
  if(target.endsWith('/nova_photo_claim')){assert.deepEqual(JSON.parse(options.body),{worker_ticket:ticket});return response(jobs);}
  if(target.endsWith('/nova_photo_finish')){receipts.push(JSON.parse(options.body));return new Response(null,{status:204});}
  if(target.startsWith(url+'/storage/')){
   if(options.method==='HEAD')return new Response(null);
   uploads.push(options);return target.endsWith('/5')?new Response(null,{status:409}):response({ok:true});
  }
  downloads.push([target,options]);
  if(target.endsWith('gone'))return new Response(null,{status:404});
  if(target.endsWith('big'))return new Response('big',{headers:{'content-length':'3000000'}});
  if(target.endsWith('fake'))return new Response('<svg onload="invalid"></svg>');
  return new Response(Uint8Array.from([255,216,255,...new Array(20).fill(0)]));
 });
 const result=await (await handle(worker())).json();
 assert.deepEqual(result,{claimed:6,archived:2});
 assert.equal(uploads.length,2);
 for(const o of uploads){
  assert.equal(o.headers['Content-Type'],'image/jpeg');assert.equal(o.headers['x-upsert'],'false');
 }
 assert.equal(downloads.length,5);
 for(const [target,o] of downloads){
  assert(target.startsWith(source));assert.equal(o.headers,undefined);assert.equal(o.redirect,'error');
 }
 assert.equal(receipts.length,6);assert.equal(receipts.filter(r=>r.problem).length,4);
});
test('browser drops external, non-image and manual photo sources',()=>{
 const bad=['javascript:foo','data:image/png;base64,AA==','https://lastwar-cdn.akamaized.net@evil.invalid/','http://lastwar-cdn.akamaized.net/a',null];
 assert.deepEqual(cleanPhotos(bad.map(url=>({url}))),[]);
 const [row]=cleanPhotos([{url:source,copy:'https://evil.invalid/avatar'}]);assert.equal(row.copy,'');
});
test('an expired or reused ticket gets no work',async()=>{
 const calls=[];
 const handle=handler(target=>{calls.push(target);return response(null);});
 assert.equal((await handle(worker())).status,403);
 assert.deepEqual(calls,[url+'/rest/v1/rpc/nova_photo_claim']);
});

test('owners see archived photos only for matching names and times',()=>{
 const rows=[
  {copy:'new',name:'Pine',recorded:'2026-06-01'},
  {copy:'other',name:'Oak',recorded:'2026-02-01'},
  {copy:'earlier',name:'Pine',recorded:'2026-01-01'}
 ];
 assert.equal(matchingCopy(rows,'Pine','2026-03-01'),'earlier');
 assert.equal(matchingCopy(rows,'Pine'),'new');
 assert.equal(matchingCopy(rows,'Elm'),'');
 assert.equal(matchingCopy([{name:'Pine',url:source}],'Pine'),'');
 assert.equal(matchingCopy([{name:'Pine',copy:'undated'}],'Pine','2026-03-01'),'');
});
