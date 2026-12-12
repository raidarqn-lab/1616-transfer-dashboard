const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
import fs from 'node:fs';
import assert from 'node:assert/strict';
const sql=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8');
const db=new PGlite();
await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema transfer_private;create schema nova_evidence_private;
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
 create table nova_evidence_private.admin_identities(email text,player_key text);
 create table nova_evidence_private.member_links(account_id uuid,player_key text,active boolean);
 create table nova_evidence_private.website_avatars(player_key text primary key,image_data text,updated_at timestamptz default now());
 insert into nova_evidence_private.hub_staff values('a','active','master','[]'),('b','active','leader','["NvSP"]'),('c','active','master','[]');
 insert into nova_evidence_private.admin_identities values('a','p1'),('b','p2');
 insert into transfer_private.portal_records values('players','p1','{"avatarUrl":"https://lastwar-cdn.akamaized.net/one.jpg"}'),('players','p2','{"avatarUrl":"https://elsewhere.example/other.jpg"}');
 ${sql('./fixtures/website-avatar-before.sql')}
 revoke all on function public.nova_website_avatar(text,jsonb) from public;
 grant execute on function public.nova_website_avatar(text,jsonb) to service_role;
`);
await db.exec(sql('../supabase/migrations/20261212083912_leader_game_avatar.sql'));
const rpc=async(action,args)=> (await db.query('select public.nova_website_avatar($1,$2) as result',[action,JSON.stringify(args)])).rows[0].result;
const a={staffEmail:'a',playerKey:'p2'},one='https://lastwar-cdn.akamaized.net/one.jpg',image='data:image/png;base64,AAAA';
assert.deepEqual(await rpc('get',a),{image:null,gameImage:one});
assert.deepEqual(await rpc('get',{leaderEmail:'a'}),{image:null});
assert.equal((await rpc('get',{staffEmail:'b'})).gameImage,null);
await assert.rejects(rpc('get',{staffEmail:'c'}),/Link your account/);
await assert.rejects(rpc('get',{staffEmail:'unknown'}),/Access denied/);
await assert.rejects(rpc('save',{...a,image:one}),/Invalid image/);
assert.equal((await rpc('save',{...a,image})).image,image);
await db.exec(`update transfer_private.portal_records set payload='{"avatarUrl":"https://lastwar-cdn.akamaized.net/new.jpg"}' where key='p1'`);
assert.equal((await rpc('get',a)).image,image);
let restored=await rpc('remove',a);
assert.equal(restored.image,null);assert.equal(restored.gameImage,one.replace('one','new'));
for(const patch of [{deleted:true},{status:'deleted'},{mergedInto:'p2'}]){
 await db.query("update transfer_private.portal_records set payload=$1::jsonb where key='p1'",[JSON.stringify({avatarUrl:one,...patch})]);
 assert.equal((await rpc('get',a)).gameImage,null);
}
console.log('Isolated avatar migration and permissions, link, validation, upload, refresh, removal, deleted record checks passed');
await db.close();
