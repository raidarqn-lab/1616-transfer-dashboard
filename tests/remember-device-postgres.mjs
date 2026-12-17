import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createManualAuthHandler} from '../deployment/manual-accounts/auth-handler.js';
import {generate} from '../portal-device.mjs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`
  create role anon;create role authenticated;create role service_role;
  create schema nova_evidence_private;create schema transfer_private;create schema extensions;
  create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
  create table nova_evidence_private.hub_staff(email text primary key,role text,alliances jsonb,status text,accounts_manage boolean,updated_by text);
  create table nova_evidence_private.admin_identities(email text primary key,display_name text,player_key text);
  create table nova_evidence_private.member_links(account_id uuid primary key,player_key text,active boolean);
  insert into nova_evidence_private.hub_staff values('fixture@test.invalid','r4','[]','active',false,'test');
  create function extensions.digest(t text,algorithm text) returns bytea language sql as $$select sha256(convert_to(t,'UTF8'))$$;
  create function extensions.gen_random_bytes(n int) returns bytea language sql as $$select sha256(convert_to(gen_random_uuid()::text,'UTF8'))$$;
 `);
 for(const path of ['deployment/manual-accounts/accounts.sql','backend/applicant-messenger.sql','supabase/migrations/20261217200740_portal_remember_device.sql'])
  await db.exec(await readFile(new URL('../'+path,import.meta.url),'utf8'));
 await db.exec(`insert into nova_evidence_private.manual_accounts(account_id,leader_email,username,password_hash,password_salt,updated_by)
  values(gen_random_uuid(),'fixture@test.invalid','fixture',repeat('a',64),repeat('b',64),'fixture')`);
 const rpc=async(action,args)=>(await db.query('select public.nova_manual_accounts($1,$2::jsonb) as r',[action,JSON.stringify(args)])).rows[0].r;
 const handler=createManualAuthHandler({rpc,derive:async()=>'a'.repeat(64)});
 const request=async(action,body={},status=200,origin='https://portal.join1616.com')=>{
  const response=await handler(new Request('https://test.invalid',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({action,...body})}));
  assert.equal(response.status,status,action);return response.json();
 };
 const login={username:'fixture',password:'test-fixture'};
 const ordinary=await request('login',login);
 assert.equal(ordinary.deviceId,undefined);
 assert(Math.abs(Date.parse(ordinary.expiresAt)-Date.now()-8*3600e3)<60000);
 const keys=await generate();
 assert.equal(keys.privateKey.extractable,false);
 const enroll=()=>request('login',{...login,deviceKey:keys.publicKey});
 const registered=await enroll(),deviceId=registered.deviceId;
 assert(deviceId);assert(Math.abs(Date.parse(registered.deviceExpiresAt)-Date.now()-30*86400e3)<60000);
 const getProof=async(key,nonce)=>{
  const payload=new TextEncoder().encode('nova-portal-device-v1|'+deviceId+'|'+nonce);
  const signature=Buffer.from(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,payload)).toString('hex');
  return {deviceId,deviceKey:key.publicKey,nonce,signature};
 };
 await request('device-start',{deviceId},401,'https://nova.join1616.com');
 const first=await request('device-start',{deviceId}),second=await request('device-start',{deviceId});
 const proof=await getProof(keys,first.nonce);
 await request('device-resume',{...proof,signature:'0'.repeat(128)},401);
 await request('device-resume',await getProof(await generate(),first.nonce),401);
 const session=await request('device-resume',proof);
 assert.equal(session.user.id,registered.user.id);assert.notEqual(session.token,registered.token);
 await request('device-resume',proof,401);
 const otherTab=await request('device-resume',await getProof(keys,second.nonce));
 await rpc('logout',{token:session.token});
 for(const {token} of [registered,session,otherTab])assert.equal((await rpc('session',{token})).error,'invalid_session');
 assert((await rpc('session',{token:ordinary.token})).user);
 await request('device-start',{deviceId},401);
 const expiring=await enroll();
 await db.exec("update nova_evidence_private.portal_devices set expires_at=now()-interval '1 minute'");
 await request('device-start',{deviceId:expiring.deviceId},401);
 const disabled=await enroll();
 await db.exec('update nova_evidence_private.manual_accounts set active=false');
 await request('device-start',{deviceId:disabled.deviceId},401);
 await db.exec('update nova_evidence_private.manual_accounts set active=true');
 await request('device-start',{deviceId:disabled.deviceId},401);
 const reset=await enroll();
 await db.exec('update nova_evidence_private.manual_accounts set version=version+1');
 await request('device-start',{deviceId:reset.deviceId},401);
 assert.equal((await rpc('session',{token:reset.token})).error,'invalid_session');
 console.log('Device proof, concurrent tabs, replay prevention, expiry, sign-out, disabled accounts and reset passed.');
}finally{await db.close()}
