import test from 'node:test';import assert from 'node:assert/strict';import {pbkdf2Sync} from 'node:crypto';
import {createManualAuthHandler,passwordKey,equalKey} from '../deployment/manual-accounts/auth-handler.js';
import {generateTemporaryPassword,invitationWords} from '../deployment/manual-accounts/temporary-password.js';
const make=(body,headers={})=>new Request('https://example.test',{method:'POST',headers:{Origin:'https://portal.join1616.com','Content-Type':'application/json',...headers},body:JSON.stringify(body)});
const hash='a'.repeat(64),salt='b'.repeat(64);
test('PBKDF2 uses 600,000 SHA256 iterations and handles Unicode without truncation',async()=>{
 const password='test only é🔐'.repeat(4);assert.equal(await passwordKey(password,salt),pbkdf2Sync(password,Buffer.from(salt,'hex'),600000,32,'sha256').toString('hex'));assert.equal(equalKey(hash,hash),true);assert.equal(equalKey(hash,'b'.repeat(64)),false);
});
test('login never returns hash or salt and issues only after matching the stored hash',async()=>{
 const calls=[];const handler=createManualAuthHandler({derive:async()=>hash,rpc:async(action,args)=>{calls.push([action,args]);return action==='login-begin'?{hash,salt,accountId:'id',version:7}:{token:'c'.repeat(64),user:{id:'id'}};}});
 const response=await handler(make({action:'login',username:'TEST_USER',password:'test-only-secret',staffEmail:'forged@example.test'}));const body=await response.json();assert.equal(response.status,200);assert.equal(body.hash,undefined);assert.equal(body.salt,undefined);assert.equal(calls[0][1].password,undefined);assert.deepEqual(calls[1],['login-finish',{accountId:'id',version:7}]);
});
test('unknown and incorrect login both derive a key but never issue sessions',async()=>{
 for(const challenge of [{},{hash,salt,accountId:'id'}]){let derived=0;const handler=createManualAuthHandler({derive:async()=>{derived++;return 'f'.repeat(64);},rpc:async action=>{assert.equal(action,'login-begin');return challenge;}});assert.equal((await handler(make({action:'login',username:'test',password:'test-only-secret'}))).status,401);assert.equal(derived,1);}
});
test('rate limit stops hashing and returns 429',async()=>{
 const handler=createManualAuthHandler({derive:()=>assert.fail(),rpc:async()=>({error:'try_later'})});assert.equal((await handler(make({action:'login',username:'test',password:'test-only-secret'}))).status,429);
});
test('save verifies identity and owner before deriving and sends only password hash to database',async()=>{
 const calls=[];const handler=createManualAuthHandler({verifyGoogle:async token=>{assert.equal(token,'google');return {email:'owner@example.test'};},derive:async()=>hash,rpc:async(action,args)=>{calls.push([action,args]);return {ok:true};}});
 const response=await handler(make({action:'hub-login-save',staffEmail:'forged',password:'test-only-secret',username:'test',reason:'Reset for test',playerKey:'123'}, {'X-Portal-Token':'google'}));assert.equal(response.status,200);assert.equal(calls[0][0],'hub-login-search');assert.equal(calls[1][1].staffEmail,'owner@example.test');assert.equal(calls[1][1].password,undefined);assert.equal(calls[1][1].hash,hash);assert.equal(calls[1][1].salt.length,64);
});
test('member session cannot become staff from client-supplied email',async()=>{
 let count=0;const handler=createManualAuthHandler({rpc:async()=>{count++;return {user:{id:'member'}};}});assert.equal((await handler(make({action:'hub-login-search',query:'test',staffEmail:'owner'}, {'X-Portal-Token':'np_'+hash}))).status,403);assert.equal(count,1);
});
test('forbidden origins, malformed sessions and oversized requests never reach storage',async()=>{
 const handler=createManualAuthHandler({rpc:()=>assert.fail()});assert.equal((await handler(make({action:'login'}, {Origin:'https://evil.test'}))).status,403);assert.equal((await handler(make({action:'session'}))).status,401);assert.equal((await handler(make({padding:'x'.repeat(17000)}))).status,413);
});
import {firebaseVerifier} from '../firebase-verifier.js';
test('portal verification maps only a server-verified active leader, never a member',async()=>{
 for(const [user,status] of [[{uid:'manual:id',leaderEmail:'leader@example.test',playerName:'Leader'},200],[{id:'member'},200],[null,401]]){
  const verify=firebaseVerifier({projectId:'test',apiKey:'test',fetcher:async(url,options)=>{assert.match(url,/dycbjythqwumyzseskfh.*nova-auth/);assert.equal(options.headers['X-Nova-Session'],'Bearer '+hash);assert.deepEqual(JSON.parse(options.body),{action:'session'});return new Response(JSON.stringify({user}),{status});}});
  if(user?.leaderEmail)assert.deepEqual(await verify('np_'+hash),{uid:'manual:id',email:'leader@example.test',name:'Leader'});else await assert.rejects(verify('np_'+hash),/sign in again/);
 }
});
test('report read derives caller identity from session headers, ignoring forged staff fields',async()=>{
 const calls=[];const handler=createManualAuthHandler({rpc:async(action,args)=>{calls.push([action,args]);return {players:[]};}});
 assert.equal((await handler(make({action:'leadership-report-list',staffEmail:'owner'}, {'X-Nova-Session':'Bearer '+hash}))).status,200);
 assert.deepEqual(calls,[['leadership-report-list',{token:hash}]]);
 assert.equal((await handler(make({action:'leadership-report-list',staffEmail:'owner'}))).status,401);
});
test('report account setup uses owner verification and salted hashes',async()=>{
 const calls=[];const handler=createManualAuthHandler({verifyGoogle:async()=>({email:'owner@example.test'}),derive:async()=>hash,rpc:async(action,args)=>{calls.push([action,args]);return {ok:true};}});
 assert.equal((await handler(make({action:'hub-report-save',displayName:'Leader',username:'leader',password:'test-only-password'}, {'X-Portal-Token':'google'}))).status,200);
 assert.equal(calls[0][0],'hub-login-search');assert.equal(calls[1][0],'hub-report-save');assert.equal(calls[1][1].displayName,'Leader');assert.equal(calls[1][1].password,undefined);
});
test('member intake ignores client-supplied player and staff identities',async()=>{const calls=[];const handler=createManualAuthHandler({rpc:async(a,b)=>{calls.push([a,b]);return {current:null};}});const response=await handler(make({action:'member-intake-save',data:{coupons:2},revision:0,playerKey:'victim',staffEmail:'owner'},{'X-Nova-Session':'Bearer '+hash}));assert.equal(response.status,200);assert.deepEqual(calls,[['member-intake-save',{token:hash,data:{coupons:2},revision:0}]]);});
test('member password change requires the current password and never forwards plaintext',async()=>{const calls=[];const handler=createManualAuthHandler({derive:async()=>hash,rpc:async(a,b)=>{calls.push([a,b]);return a==='member-password-begin'?{hash,salt,accountId:'id',version:3}:{ok:true};}});assert.equal((await handler(make({action:'member-password-change',currentPassword:'current-secret',newPassword:'new-test-secret'},{'X-Nova-Session':'Bearer '+hash}))).status,200);assert.equal(calls[1][1].currentPassword,undefined);assert.equal(calls[1][1].newPassword,undefined);assert.equal(calls[1][1].version,3);});
test('invitation checks owner access before creating secrets and returns a unique temporary password only on success',async()=>{let derived=0;const denied=createManualAuthHandler({verifyGoogle:async()=>({email:'r4'}),derive:()=>{derived++;},rpc:async()=>({error:'access_denied'})});assert.equal((await denied(make({action:'hub-login-invite',playerKey:'p'},{'X-Portal-Token':'google'}))).status,403);assert.equal(derived,0);const calls=[];const handler=createManualAuthHandler({verifyGoogle:async()=>({email:'owner'}),derive:async()=>hash,rpc:async(a,b)=>{calls.push([a,b]);return a==='hub-login-roster'?{accounts:[]}:{ok:true,username:'player'};}});const r=await (await handler(make({action:'hub-login-invite',playerKey:'p'},{'X-Portal-Token':'google'}))).json();assert.match(r.temporaryPassword,/^(?:[A-Z][a-z]{3}){3}[0-9]{3}$/);assert.equal(calls[1][1].temporaryPassword,undefined);assert.equal(calls[1][1].password,undefined);assert.equal(calls[1][1].hash,hash);});

test('username change verifies password and sends only authenticated account identity',async()=>{
 const calls=[];const handler=createManualAuthHandler({verifyGoogle:async()=>{throw Error('not used')},derive:async()=>hash,rpc:async(action,args)=>{calls.push([action,args]);return action==='member-password-begin'?{salt,hash,accountId:'account-1',version:3}:{ok:true,username:'new_name'};}});
 const r=await handler(make({action:'member-username-change',username:' New_Name ',currentPassword:'example password',accountId:'forged',playerKey:'other'},{'x-nova-session':'a'.repeat(64)}));assert.equal(r.status,200);assert.deepEqual(calls[1],[ 'member-username-change',{token:'a'.repeat(64),accountId:'account-1',version:3,username:'new_name'}]);
});

test('member absence actions forward only scoped fields and the authenticated session',async()=>{let received;const handler=createManualAuthHandler({rpc:async(action,args)=>{received={action,args};return {records:[]};}});const response=await handler(make({action:'member-absence-save',playerKey:'someone-else',staffEmail:'owner@test',recorderKey:'forged',revision:0,start:'2026-12-10',end:'2026-12-11',reason:'Personal',notes:'Test comment'},{'X-Nova-Session':hash}));assert.equal(response.status,200);assert.equal(received.args.token,hash);assert.equal(received.args.playerKey,undefined);assert.equal(received.args.staffEmail,undefined);assert.equal(received.args.recorderKey,undefined);});
test('manual invitations hash the chosen password and send only normalized username and hashes to storage',async()=>{
 const calls=[],derived=[];const password='synthetic-temp-password';
 const handler=createManualAuthHandler({verifyGoogle:async()=>({email:'owner'}),derive:async(p,s)=>{derived.push([p,s]);return hash;},rpc:async(a,b)=>{calls.push([a,b]);return a==='hub-login-roster'?{accounts:[]}:{ok:true,username:b.username};}});
 const response=await handler(make({action:'hub-login-invite',playerKey:'p',version:3,reset:true,username:' NEW_USER ',passwordMode:'manual',password},{'X-Portal-Token':'google'}));
 assert.equal(response.status,200);assert.equal((await response.json()).temporaryPassword,password);assert.equal(derived[0][0],password);
 assert.equal(calls[1][1].username,'new_user');assert.equal(calls[1][1].version,3);assert.equal(calls[1][1].password,undefined);assert.equal(calls[1][1].hash,hash);
});
test('invitation validation and stale/duplicate errors never return a password',async()=>{
 let derived=0,stored=0;let failure='account_changed';
 const handler=createManualAuthHandler({verifyGoogle:async()=>({email:'owner'}),derive:async()=>{derived++;return hash;},rpc:async a=>a==='hub-login-roster'?{accounts:[]}:(stored++,{error:failure})});
 const run=extra=>handler(make({action:'hub-login-invite',playerKey:'p',...extra},{'X-Portal-Token':'google'}));
 for(const extra of [{passwordMode:'unknown'},{passwordMode:'manual'},{passwordMode:'manual',password:'short'},{passwordMode:'manual',password:'a'.repeat(129)},{passwordMode:'generate',password:'synthetic-password'},{username:'bad name'}])assert.equal((await run(extra)).status,400);
 assert.equal(derived,0);assert.equal(stored,0);
 for(const error of ['account_changed','username_taken']){failure=error;const response=await run({passwordMode:'manual',password:'synthetic-password'});assert.ok(response.status>=400);assert.equal((await response.json()).temporaryPassword,undefined);}
});
test('10-character passwords work for manual invites, owner resets, login and member password changes; 9 are rejected',async()=>{
 let derives=0;const handler=createManualAuthHandler({verifyGoogle:async()=>({email:'owner'}),derive:async()=>{derives++;return hash;},rpc:async a=>a==='hub-login-roster'?{accounts:[]}:a==='login-begin'||a==='member-password-begin'?{salt,hash,accountId:'id',version:1}:a==='login-finish'?{token:'c'.repeat(64)}:{ok:true}});
 const cases=[
  [n=>({action:'hub-login-invite',passwordMode:'manual',password:'x'.repeat(n)}),{'X-Portal-Token':'google'}],
  [n=>({action:'hub-login-save',password:'x'.repeat(n)}),{'X-Portal-Token':'google'}],
  [n=>({action:'login',username:'example',password:'x'.repeat(n)}),{}],
  [n=>({action:'member-password-change',currentPassword:'old-synthetic',newPassword:'x'.repeat(n)}),{'X-Nova-Session':'c'.repeat(64)}]
 ];
 for(const [body,headers] of cases){const before=derives;assert.ok((await handler(make(body(9),headers))).status>=400);assert.equal(derives,before);assert.equal((await handler(make(body(10),headers))).status,200);assert.equal((await handler(make(body(128),headers))).status,200);assert.ok((await handler(make(body(129),headers))).status>=400);}
});

test('temporary passwords use three independently selected words and three digits',()=>{
 assert.ok(invitationWords.length>=900);
 assert.equal(new Set(invitationWords).size,invitationWords.length);
 assert.ok(invitationWords.every(word=>/^[a-z]{4}$/.test(word)));
 const samples=new Set(Array.from({length:64},generateTemporaryPassword));
 assert.ok(samples.size>1);
 for(const value of samples){
  assert.equal(value.length,15);
  assert.match(value,/^(?:[A-Z][a-z]{3}){3}[0-9]{3}$/);
  for(const i of [0,4,8])assert.ok(invitationWords.includes(value.slice(i,i+4).toLowerCase()));
 }
});
test('generated resets hash the exact password including leading zeros',async t=>{
 const draws=[0xffffffff,0,1,2,7];
 t.mock.method(crypto,'getRandomValues',a=>{a[0]=a instanceof Uint32Array?draws.shift():1;return a;});
 let derived;
 const handler=createManualAuthHandler({verifyGoogle:async()=>({email:'owner'}),derive:async password=>{derived=password;return hash;},rpc:async a=>a==='hub-login-roster'?{accounts:[]}:{ok:true}});
 const response=await handler(make({action:'hub-login-invite',playerKey:'p',version:2,reset:true},{'X-Portal-Token':'google'}));
 assert.equal(response.status,200);
 const result=await response.json();
 assert.equal(result.temporaryPassword,derived);
 assert.match(derived,/^(?:[A-Z][a-z]{3}){3}007$/);
 assert.equal(draws.length,0);
});
test('member partner choice uses the session and forwards only the choice and revision',async()=>{
 const calls=[];
 const handler=createManualAuthHandler({rpc:async(action,args)=>{calls.push([action,args]);return {ok:true};}});
 const r=await handler(make({action:'member-win-win-save',partnerKey:'test-partner',revision:3,playerKey:'forged'},{'X-Nova-Session':hash}));
 assert.equal(r.status,200);
 assert.deepEqual(calls,[['member-win-win-save',{token:hash,partnerKey:'test-partner',revision:3}]]);
});

test('linked reset pins the account, member and version behind the owner check',async()=>{
 const calls=[],handler=createManualAuthHandler({verifyGoogle:async()=>({email:'owner@example.test'}),derive:async()=>hash,
  rpc:async(action,args)=>{calls.push({action,args});return {ok:true,username:'helper'};}});
 const data={action:'hub-login-linked-reset',accountId:'a',playerKey:'p',username:'helper',reset:true,version:4,staffEmail:'spoofed'};
 const request=body=>handler(make(body,{'X-Portal-Token':'google'}));
 for(const key of ['accountId','username','playerKey','version','reset']){
  const response=await request({...data,[key]:null});
  assert(!response.ok);
 }
 assert.equal(calls.length,0);
 const r=await request(data);
 assert.equal(r.status,200);
 assert.equal(calls[0].action,'hub-login-search');
 assert.equal(calls[1].action,data.action);
 assert.deepEqual([calls[1].args.staffEmail,calls[1].args.accountId,calls[1].args.version],['owner@example.test','a',4]);
 assert.equal(calls[1].args.password,undefined);
 assert.equal(calls[1].args.hash,hash);
});
test('the verified address is resolved on the server, and revoked aliases fail closed',async()=>{
 const {linkedGoogleEmail}=await import('../firebase-verifier.js');
 const env={get:key=>key==='SUPABASE_URL'?'https://fixture.invalid':'{"default":"mock"}'};
 const resolve=email=>linkedGoogleEmail('verified@example.test',async(url,options)=>{
  assert.equal(url,'https://fixture.invalid/rest/v1/rpc/nova_manual_accounts');
  assert.deepEqual(JSON.parse(options.body),{action:'verified-google-login',args:{verifiedEmail:'verified@example.test'}});
  return Response.json({email});
 },env);
 assert.equal(await resolve('main@example.test'),'main@example.test');
 await assert.rejects(resolve(null));
});

test('support records use the verified identity and reject stale saves',async()=>{
 const calls=[];
 const handler=createManualAuthHandler({rpc:async(action,args)=>{
  calls.push({action,args});
  if(action==='session')return {user:{leaderEmail:'verified@example.test'}};
  return action.endsWith('-save')?{error:'support_conflict'}:{record:null};
 }});
 const forged={staffEmail:'other@example.test',playerKey:'another',source:'leader',revision:0,access:'shared',players:'',contacts:'Nova'};
 const headers={'x-nova-session':hash,'x-portal-token':'np_'+hash};
 for(const prefix of ['member','hub']){
  for(const op of ['get','save']){
   const action=prefix+'-support-'+op;
   assert.equal((await handler(make({...forged,action},headers))).status,op==='get'?200:409);
   const {args}=calls.at(-1);
   assert.equal(args.source,undefined);
   assert.equal(args.staffEmail,prefix==='hub'?'verified@example.test':undefined);
   assert.equal(args.playerKey,prefix==='hub'?'another':undefined);
   assert.equal(args.token,prefix==='member'?hash:undefined);
  }
  assert.equal((await handler(make({action:prefix+'-support-get'}))).status,401);
 }
});
