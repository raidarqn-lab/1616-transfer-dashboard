// Storm week uploads (20261217180000): checks on upload and the planner list (newest per week, last 35 days).
// Built from the real migration chain: upload function of 20261215180000, list of 20261215160000 with the
// lineup (20261215200000), newest-only (20261216220000) and limit (20261217000000) patches.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');

const read = (f) => fs.readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8');
const slice = (src, start) => {
  const a = src.indexOf(start);
  const b = src.indexOf('end $$;', a);
  assert.ok(a >= 0 && b > a, `missing ${start}`);
  return src.slice(a, b + 'end $$;'.length);
};
const db = new PGlite();
const q = async (sql, p) => (await db.query(sql, p)).rows;

await db.exec(`
create role anon; create role authenticated;
create schema nova_evidence_private;

create table nova_evidence_private.hub_staff(email text primary key, status text, role text, alliances jsonb, events boolean);
create table nova_evidence_private.data_upload_keys(id uuid primary key default gen_random_uuid(), staff_email text, label text,
  key_hash text unique, key_hint text, created_at timestamptz default now(), expires_at timestamptz, revoked_at timestamptz, last_used_at timestamptz);
create table nova_evidence_private.data_inbox(id uuid primary key default gen_random_uuid(), alliance text not null default 'NvSP',
  kind text not null, source text, key_id uuid, uploaded_by text, uploaded_at timestamptz default clock_timestamp(), game_date date, team text,
  payload jsonb not null, payload_hash text not null, state text not null default 'pending', handled_by text, handled_at timestamptz, target jsonb,
  unique(alliance,payload_hash));
create function nova_evidence_private.admin_name(e text) returns text language sql as $$select e$$;
create function nova_evidence_private.inbox_publish_scores(item_id uuid) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.nova_hub_store(action text, args jsonb) returns jsonb language plpgsql as $$begin return null; end $$;
`);
await db.exec(slice(read('20261215180000_tool_score_auto_import.sql'), 'create or replace function public.data_inbox_upload'));
await db.exec(slice(read('20261215160000_nvsp_data_inbox.sql'), 'create or replace function nova_evidence_private.pvp_inbox'));
for (const f of ['20261215200000_nvsp_inbox_lineups.sql', '20261216220000_nvsp_inbox_newest_only.sql', '20261217000000_nvsp_inbox_limit_1000.sql'])
  await db.exec(read(f));
const migration = read('20261217180000_nvsp_storm_week_uploads.sql');
await db.exec(migration);
await db.exec(migration); // idempotent

const KEY = 'nvsp_' + 'a'.repeat(64);
await db.exec(`insert into nova_evidence_private.hub_staff values('sunny@test.invalid','active','master','["NvSP"]',true);
 insert into nova_evidence_private.data_upload_keys(staff_email,label,key_hash,key_hint,expires_at)
  values('sunny@test.invalid','NOVA',encode(sha256(convert_to('${KEY}','UTF8')),'hex'),'aaaa',now()+interval '30 days');`);

const monday = (() => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
})();
const week = (mode, ctx = {}, extra = {}) => ({
  mode: `${mode}_storm_week`,
  exported_at: new Date().toISOString(),
  context: { schema: 'nova.storm.v1', week_id: `1616/nvsp/${mode}/${monday}`, server_id: 1616, tag: 'NvSP', event: mode,
    week_start: monday, server_offset: '-02:00', roster_at: null, roster_confirmed: false,
    matches: [{ match_key: 'k1', mail_uid: 'm1', mail_at: new Date().toISOString(), team: null, version: 1, mail_type: 109,
      stats: [{ uid: '1', score: 10, tag: 'NvSP' }], awards: [], alliances: [], sides: {} }], ...ctx },
  records: [{ uid: '1', player_name: 'One', requests: null, requested_at_snapshot: null, team: null, assignment: null }],
  ...extra,
});
const upload = async (...items) => (await q(`select public.data_inbox_upload($1,$2::jsonb) r`, [KEY, JSON.stringify(items.map((payload) => ({ tool: 'NOVA Tracker 1.4.0-rc9', payload })))]))[0].r;
const list = async () =>
  (await q(`select nova_evidence_private.pvp_inbox('hub-content-list','{"staffEmail":"sunny@test.invalid","operation":"inbox"}'::jsonb) r`))[0].r.items;

// Valid weeks are stored, the same file twice is a duplicate.
const first = week('desert');
let r = await upload(first, week('canyon'));
assert.deepEqual([r.accepted, r.duplicates, r.rejected.length], [2, 0, 0]);
r = await upload(first);
assert.equal(r.duplicates, 1);

// Rejections with a reason, nothing stored.
const bad = [
  [week('desert', { schema: 'nova.storm.v2' }), 'schema'],
  [week('desert', { tag: 'ROaR' }), 'alliance'],
  [week('desert', { server_id: 1579 }), 'server'],
  [week('desert', { event: 'canyon' }), 'event'],
  [week('desert', { week_start: '2026-12-15' }), 'Monday'],
  [week('desert', { week_start: 'soon' }), 'Monday'],
  [week('desert', { matches: Array.from({ length: 21 }, () => ({})) }), 'matches'],
  [week('desert', { padding: 'x'.repeat(270000) }), '256 KiB'],
];
const before = (await q(`select count(*)::int n from nova_evidence_private.data_inbox`))[0].n;
r = await upload(...bad.map(([p]) => p));
assert.equal(r.accepted, 0);
assert.equal(r.rejected.length, bad.length);
r.rejected.forEach((x, i) => assert.ok(x.index === i + 1 && x.reason.includes(bad[i][1]), JSON.stringify(x)));
assert.equal((await q(`select count(*)::int n from nova_evidence_private.data_inbox`))[0].n, before);

// Other kinds are not affected by the week checks.
r = await upload({ mode: 'desert_lineup', exported_at: new Date().toISOString(), context: { week_start: monday }, records: [] });
assert.equal(r.accepted, 1);

// Planner list: newest week per kind, also when the newest one is already handled.
const newer = week('desert', { roster_confirmed: true });
r = await upload(newer);
assert.equal(r.accepted, 1);
let items = await list();
const weeks = (k) => items.filter((i) => i.kind === k);
assert.equal(weeks('desert_storm_week').length, 1);
assert.equal(weeks('desert_storm_week')[0].payload.context.roster_confirmed, true);
assert.equal(weeks('canyon_storm_week').length, 1);
await db.exec(`update nova_evidence_private.data_inbox set state='dismissed' where kind='desert_storm_week' and payload->'context'->>'roster_confirmed'='true'`);
items = await list();
assert.equal(weeks('desert_storm_week').length, 0, 'an older week must not come back');

// Weeks older than 35 days are not listed any more.
await db.exec(`update nova_evidence_private.data_inbox set payload=jsonb_set(payload,'{context,week_start}','"2026-10-05"') where kind='canyon_storm_week'`);
items = await list();
assert.equal(weeks('canyon_storm_week').length, 0);
assert.equal(weeks('desert_lineup').length, 1);

console.log('storm week uploads: ok');
