import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

// Run against the same authenticated accounts and roster as member-intake-postgres.
export async function checkPlayerSupport(db, call) {
  await db.exec(`create role service_role;
    revoke all on function public.nova_manual_accounts(text,jsonb) from public,anon,authenticated;
    grant execute on function public.nova_manual_accounts(text,jsonb) to service_role;`);
  const sql = await fs.readFile(new URL('../backend/player-support.sql', import.meta.url), 'utf8');
  await db.exec(sql);
  await db.exec(sql);
  for (const role of ['anon','authenticated','service_role']) {
    const grants = (await db.query(`select
      has_table_privilege($1,'nova_evidence_private.player_support','SELECT, INSERT, UPDATE, DELETE, TRUNCATE') as direct,
      has_function_privilege($1,'nova_evidence_private.player_support_action(text,jsonb,text,text)','EXECUTE') as helper,
      has_function_privilege($1,'public.nova_manual_accounts(text,jsonb)','EXECUTE') as rpc`,[role])).rows[0];
    assert.deepEqual(grants,{direct:false,helper:false,rpc:role==='service_role'});
  }
  const member = {token:'1'.repeat(64)};
  const leader = {staffEmail:'leader@test',playerKey:'p0'};
  const first = {revision:0,access:'named',players:'Alpha, Bravo',contacts:'Charlie'};
  const mine = () => call('member-support-get', member);
  const theirs = () => call('hub-support-get', leader);
  const save = changes => call('member-support-save', {...member,...first,...changes});
  assert.equal((await mine()).record,null);
  assert.equal((await call('member-support-save',first)).error,'invalid_session');
  await db.exec(`insert into nova_evidence_private.hub_staff values
    ('out@test','active','r4',false,'["Other"]'),('off@test','inactive','master',true,'[]')`);
  for (const staffEmail of ['out@test','off@test',null]) {
    for (const action of ['hub-support-get','hub-support-save']) {
      const denied = await call(action,{...first,...leader,staffEmail});
      assert.ok(denied.error);
      assert.equal(denied.history,undefined);
    }
  }
  for (const bad of [{access:'delete'},{players:''},{contacts:'x'.repeat(301)},{access:'unknown',players:'',contacts:''}]) {
    assert.equal((await save(bad)).error,'support_invalid');
  }
  assert.equal((await save({playerKey:'p1',source:'leader'})).record.source,'member');
  assert.equal((await call('member-support-get',{token:'2'.repeat(64),playerKey:'p0'})).record,null);
  assert.equal((await mine()).record.players,first.players);
  const staff = await call('hub-support-save',{...leader,...first,access:'shared',players:'',contacts:'Private'});
  assert.equal(staff.record.source,'leader');
  assert.equal(staff.record.access,'shared');
  assert.equal(staff.member.contacts,'Charlie');
  // Two editors saw revision 1. The second write must never silently replace the first.
  const edits = await Promise.all(['Delta','Echo'].map(contacts=>save({revision:1,contacts})));
  assert.equal(edits.filter(x=>x.error==='support_conflict').length,1);
  const current = await mine();
  assert.equal(current.record.revision,2);
  assert.equal(current.history,undefined);
  assert.ok(!JSON.stringify([current,edits]).includes('Private'));
  await call('member-support-delete',{...member,revision:2});
  await call('hub-support-delete',{...leader,revision:1});
  const review = await theirs();
  assert.equal(review.record.contacts,'Private');
  assert.equal(review.member.contacts,current.record.contacts);
  assert.equal(review.history.length,3);
  assert.equal(review.history.at(-1).contacts,'Charlie');
  assert.equal(review.history[0].revision,2);
  assert.ok(review.history.every(row=>Number.isFinite(Date.parse(row.updatedAt))));
  assert.ok(!JSON.stringify(await call('member-intake-get',member)).includes('Private'));
  await db.exec(`begin;
    update transfer_private.portal_records set payload=payload || '{"alliance":"Other"}'
    where kind='players' and key='p0'`);
  assert.equal((await mine()).error,'invalid_session');
  assert.equal((await theirs()).error,'not_member');
  assert.equal((await save({revision:2})).error,'invalid_session');
  await db.exec('rollback');
  await db.exec(sql);
  assert.deepEqual(await theirs(),review);
  console.log('PASS: support records, session scope, staff scope, independent revisions, immutable history and stale saves.');
}
