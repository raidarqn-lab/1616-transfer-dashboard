import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {directoryRequest} from '../hub-directory-data.mjs';
export async function checkChat({db,one,sql}){
 const reader=await sql('20261231210500_chat_warning'),writer=await readFile(process.env.SCOUT_CHAT_SQL,'utf8');
 for(let i=0;i<2;i++)await db.exec(writer+reader);
 if(process.env.SCOUT_CHAT_LEGEND_SQL){
  const legend=await readFile(process.env.SCOUT_CHAT_LEGEND_SQL,"utf8");await db.exec(legend+legend);
  assert.equal(await one("select count(*)::int v from nova_evidence_private.lw_field_legend,jsonb_array_elements(payload->'fields') f where f->>'field'='chatBanTime'"),3);
 }
 const away={key:'traveler',server:'1617',sourceUid:'424242'},home={key:'a',server:'1616',sourceUid:'100001'};
 const observed=Math.floor(Date.now()/1000)-100,deadline=observed*1000+7200123;
 const send=(player,chatUntil,step=0,device=1)=>one('select nova_scout_private.save_birthdays($1,$2) v',
  [device,{metric:'birthdays',server:Number(player.server),observed:observed+step,rows:[{uid:player.sourceUid,chatUntil,gender:1}]}]).then(r=>r.status);
 const profile=(p=away,staffEmail='lead',extra={})=>one("select public.nova_bounty_store('profile',$1) v",
  [{staffEmail,playerKey:p.key,fixture:{key:p.key,details:p},...extra}]).then(r=>r.chatRestriction);
 const history=(p=away,staffEmail='lead')=>one("select public.nova_bounty_store('profile',$1) v",
  [{staffEmail,playerKey:p.key,fixture:{key:p.key,details:p}}]).then(r=>r.chatRestrictionHistory);
 const list=(rosterOnly=false,staffEmail='lead',extra={})=>one("select public.nova_matching_store('player-search',$1) v",
  [{...directoryRequest({prefs:{sort:'name',pageSize:25},rosterOnly}),staffEmail,fixture:rosterOnly?[home]:{players:[away]},...extra}])
  .then(r=>(rosterOnly?r:r.players)[0].chatRestriction);
 assert.equal(await history(),undefined);
 assert.equal(await profile(),undefined);
 for(const bad of [null,false,-1,1,String(deadline),observed,deadline+0.5])assert.equal(await send(away,bad),422);
 assert.equal(await send(away,deadline),200);
 const active=await profile();
 assert.equal(Date.parse(active.endsAt),deadline);
 assert.equal(active.server,1617);
 assert.deepEqual(await list(),active);
 assert.equal(await profile({...away,server:'1616'}),undefined);
 assert.equal(await list(true),undefined);
 await db.exec("update transfer_private.portal_records set payload=payload||'{\"deleted\":true}' where key='c'");
 assert.equal(await send(home,deadline),200);
 assert.equal((await list(true)).server,1616);
 await send(home,deadline+1000,0);
 assert.equal(await history(home),undefined);
 assert.equal(await profile(home),undefined);
 assert.equal(await list(true,'lead',{duelView:true}),undefined);
 await db.exec("create schema if not exists nova_photos_private; create function nova_photos_private.history(text,text) returns jsonb language sql as $$select jsonb_build_object()$$");
 assert.equal(await profile(away,'lead',{photoHistoryOnly:true}),undefined);
 for(const actor of ['member','assistant','past']){
  assert.equal(await profile(away,actor),undefined);
  assert.equal(await history(away,actor),undefined);
  assert.equal(await list(false,actor),undefined);
  assert.equal(await list(true,actor),undefined);
 }
 await send(away,undefined,1);
 assert.deepEqual(await profile(),active);
 await send(away,0,3);
 await send(away,deadline,2);
 assert.equal(await profile(),undefined);
 assert.equal((await history()).length,1);
 assert.equal(Date.parse((await history())[0].clearedAt),(observed+3)*1000);
 assert.equal(await history({...away,server:'1616'}),undefined);
 await send(away,deadline,4);
 await send(away,deadline+9000,4);
 assert.equal(await profile(),undefined);
 await send(away,deadline,5,2);
 assert.equal(await profile(),undefined);
 await send(away,deadline,6);
 assert.equal((await profile()).server,1617);
 await send(away,observed*1000+9000,7);
 assert.equal(await profile(),undefined);
 const old=await history();
 assert.equal(old.length,2);
 assert.equal(Date.parse(old[0].endsAt),observed*1000+9000);
 assert.equal(Date.parse(old[1].firstSeenAt),observed*1000);
 assert.equal(Date.parse(old[1].lastSeenAt),(observed+6)*1000);
 await send(away,deadline+1000,10);
 await send(away,deadline+2000,11);
 assert.equal(Date.parse((await history())[1].revisedAt),(observed+11)*1000);
 await send(away,deadline+2000,12);
 assert.equal((await history()).length,4);
 await send(away,observed*1000-86400000,13);
 assert.equal(await profile(),undefined);
 const expired=(await history())[0];
 assert(Date.parse(expired.firstSeenAt)>Date.parse(expired.endsAt));
 for(const role of ['anon','authenticated','service_role']){
  assert.equal(await one("select has_table_privilege($1,'nova_scout_private.chat_reports','select') v",[role]),false);
  assert.equal(await one("select has_function_privilege($1,'nova_evidence_private.chat_history(jsonb,text)','EXECUTE') v",[role]),false);
  assert.equal(await one("select has_function_privilege($1,'nova_evidence_private.chat_warning_rows(jsonb,text)','EXECUTE') v",[role]),false);
  assert.equal(await one("select has_table_privilege($1,'nova_scout_private.chat_deadlines','select') v",[role]),false);
 }
 console.log('Chat deadlines, precision, expiry, zero, duplicates, scope, roles and credentials passed');
}
