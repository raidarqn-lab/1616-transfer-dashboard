// PGLITE_ENTRY can point to an installed @electric-sql/pglite/dist/index.js.
// Supply both HUB_TEST_* addresses privately to exercise the unmodified SQL.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const {PGlite} = await import(process.env.PGLITE_ENTRY || '@electric-sql/pglite');
const file = new URL('../supabase/migrations/20261214200000_second_portal_master.sql', import.meta.url);
const source = readFileSync(file, 'utf8');
const {HUB_TEST_OWNER, HUB_TEST_SECOND} = process.env;
assert.equal(Boolean(HUB_TEST_OWNER), Boolean(HUB_TEST_SECOND));
const owner = HUB_TEST_OWNER || 'owner@example.invalid';
const second = HUB_TEST_SECOND || 'delegate@example.invalid';
const other = 'other@example.invalid';
const hash = value => createHash('sha256').update(value).digest('hex');
const fingerprints = source.match(/[0-9a-f]{64}/g);
assert.equal(new Set(fingerprints).size, 2);
if (HUB_TEST_OWNER) assert.deepEqual(fingerprints, [hash(owner), hash(second)]);
const migration = HUB_TEST_OWNER ? source : source
  .replace(fingerprints[0], hash(owner)).replace(fingerprints[1], hash(second));

const db = new PGlite();
const staff = 'nova_evidence_private.hub_staff';
const snapshot = async () => (await db.query('select * from ' + staff + ' order by email')).rows;
const promote = email => db.query(`update ${staff} set role='master' where email=$1`, [email]);
const denied = promise => assert.rejects(promise, {code:'23514', constraint:'hub_admin_owner_only'});
try {
  await db.exec(`
    create schema nova_evidence_private;
    create table ${staff} (
      email text primary key, role text not null, alliances jsonb not null default '["NvSP"]',
      bounties boolean not null default false, events boolean not null default true,
      announcements boolean not null default false, accounts_manage boolean not null default false,
      status text not null default 'active', updated_by text not null default 'fixture',
      updated_at timestamptz not null default now(),
      constraint hub_admin_owner_only check (
        (not accounts_manage and role <> 'master') or email = '${owner.replaceAll("'", "''")}'
      )
    )`);
  await db.query(`insert into ${staff}(email,role,accounts_manage)
    values ($1,'master',true),($2,'r4',false),($3,'alliance_admin',false)`, [owner,second,other]);
  await denied(promote(second));
  const before = await snapshot();
  await db.exec(migration);
  assert.deepEqual(await snapshot(), before);
  assert.equal((await promote(second)).affectedRows, 1);
  const expected = before.map(row => row.email === second ? {...row,role:'master'} : row);
  assert.deepEqual(await snapshot(), expected);
  await db.exec(migration);
  await denied(promote(other));
  for (const email of [second,other]) {
    await denied(db.query(`update ${staff} set accounts_manage=true where email=$1`, [email]));
  }
  await denied(db.query(`insert into ${staff}(email,role) values ($1,'master')`, [second.toUpperCase()]));
  await denied(db.query(`update ${staff} set email=$1 where email=$2`, ['another@example.invalid',second]));
  assert.deepEqual(await snapshot(), expected);
  await db.query(`update ${staff} set role='r4' where email=$1`, [second]);
  assert.deepEqual(await snapshot(), before);
  console.log('Passed: owner, delegation, management denial, third-party denial, replay and demotion');
} finally {
  await db.close();
}
