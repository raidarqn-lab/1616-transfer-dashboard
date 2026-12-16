// Tool uploads of alliance trains go straight into the passenger and cargo tables (20261216230000).
// Fixture: live definitions of import_passenger_trips, import_train_cargo, save_train_robbers and inbox_publish_auto (16.12.2026).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');

const migration = fs.readFileSync(new URL('../supabase/migrations/20261216230000_train_tool_auto_import.sql', import.meta.url), 'utf8');
const db = new PGlite();
const q = async (sql, p) => (await db.query(sql, p)).rows;

await db.exec(`
create role anon; create role authenticated;
create schema nova_evidence_private;
create table nova_evidence_private.data_inbox(id uuid primary key default gen_random_uuid(), alliance text not null default 'NvSP',
  kind text not null, source text, key_id uuid, uploaded_by text, uploaded_at timestamptz default clock_timestamp(), game_date date, team text,
  payload jsonb not null, payload_hash text not null, state text not null default 'pending', handled_by text, handled_at timestamptz, target jsonb,
  unique(alliance,payload_hash));
create table nova_evidence_private.hub_audit(id serial, actor_email text, action text, subject text, detail jsonb);
create table nova_evidence_private.passenger_trips (
 train_id text primary key check(train_id ~ '^[0-9]+$'), sent_at timestamptz not null,
 owner_uid text not null, conductor text not null, vip_uid text, rider_count integer not null check(rider_count>=0));
create table nova_evidence_private.passenger_rides (
 train_id text references nova_evidence_private.passenger_trips(train_id),
 player_uid text check(player_uid ~ '^[0-9]+$'), carriage smallint not null check(carriage>0), primary key(train_id,player_uid));
create table nova_evidence_private.train_cargo (
 train_id text primary key references nova_evidence_private.passenger_trips(train_id),
 paid boolean not null, robberies integer not null check(robberies>=0), cars jsonb not null check(jsonb_array_length(cars)=5));
create table nova_evidence_private.train_vip_cars (train_id text primary key references nova_evidence_private.train_cargo(train_id),
 picks jsonb not null check (jsonb_typeof(picks)='array' and jsonb_array_length(picks)=2 and picks->0<>picks->1 and '[1,2,3,4]'::jsonb @> picks));
create table nova_evidence_private.train_robbers (train_id text primary key references nova_evidence_private.train_cargo(train_id),
 raids jsonb not null check(jsonb_typeof(raids)='array' and jsonb_array_length(raids)>0));
create function nova_evidence_private.inbox_publish_scores(item_id uuid) returns jsonb language sql as $$select '{"scores":true}'::jsonb$$;
create function nova_evidence_private.inbox_publish_events(item_id uuid) returns jsonb language sql as $$select '{"events":true}'::jsonb$$;
-- Reduced copy of the live upload loop: same kinds line and publish call.
create function public.data_inbox_upload(upload_key text, items jsonb) returns jsonb language plpgsql security definer set search_path='' as $f$
declare item jsonb; payload jsonb; kind_ text; new_id uuid; pub jsonb; scores jsonb:='[]'; i integer:=0;
begin
 for item in select value from jsonb_array_elements(items) loop
  i:=i+1; payload:=item; kind_:=payload->>'mode';
  new_id:=null;
  insert into nova_evidence_private.data_inbox(kind,source,uploaded_by,payload,payload_hash)
   values(kind_,'test','sunny@test.invalid',payload,encode(sha256(convert_to(payload::text,'UTF8')),'hex'))
   on conflict (alliance,payload_hash) do nothing returning id into new_id;
  if new_id is null then continue;end if;
  if kind_ in ('daily_rank','donation_weekly_rank','marshall','zombie','boss_39','boss_64','boss_87') then
   begin
    pub:=nova_evidence_private.inbox_publish_auto(new_id);
    scores:=scores||jsonb_build_object('index',i)||coalesce(pub,'{}');
   exception when others then
    update nova_evidence_private.data_inbox set target=jsonb_build_object('error',left(sqlerrm,200)) where id=new_id;
    scores:=scores||jsonb_build_object('index',i,'error',left(sqlerrm,200));
   end;
  end if;
 end loop;
 return jsonb_build_object('scores',scores);
end $f$;
`);
await db.exec(fs.readFileSync(new URL('./fixtures/train-import-live.sql', import.meta.url), 'utf8'));

const SEND = 1765900800123; // ms
const people = (tid, extra = []) => [
  { uid: '100', player_name: 'Conductor', role: 'conductor', carriage: 0 },
  { uid: '200', player_name: 'Vip', role: 'guardian' },
  { uid: '301', player_name: 'P1', role: 'passenger', carriage: 1 },
  { uid: '302', player_name: 'P2', role: 'passenger', carriage: 2 },
  ...extra,
];
const doc = (tid, train, recs = people(tid), exported = '2026-12-16T18:53:06+00:00') => ({
  mode: 'alliance_train', exported_at: exported, records: recs,
  context: { arrived: true, alliance: { alliance_abbr: 'NvSP' }, train_id: tid, mail_uid: 'm' + tid, ...(train ? { train } : {}) },
});
const slot = (id, n, lost = 0) => [id, n, lost, n - lost];
const cars = [[...Array(6)].map((_, i) => slot(10 + i, 1)), ...[1, 2, 3, 4].map((c) => [...Array(6)].map((_, i) => slot(c * 100 + i, 5)))];
const last = (o) => o[0].r.scores.at(-1);
const insertRaw = (d) => q(`insert into nova_evidence_private.data_inbox(kind,source,uploaded_by,payload,payload_hash) values('alliance_train','old','sunny@test.invalid',$1::jsonb,md5($1::text)) returning id`, [JSON.stringify(d)]);

// Before the migration: one train saved by hand, its upload pending; one new train pending without send time.
await db.exec(`insert into nova_evidence_private.passenger_trips values('111','2026-12-14 14:12:00.477+00','100','Conductor','200',2);
 insert into nova_evidence_private.passenger_rides values('111','301',1),('111','302',2);`);
await insertRaw(doc('111'));
await insertRaw(doc('222'));

await db.exec(migration);
let rows = await q(`select payload->'context'->>'train_id' t, state, target from nova_evidence_private.data_inbox order by t`);
assert.equal(rows[0].state, 'applied'); assert.equal(rows[0].target.reason, 'already saved');
assert.equal(rows[1].state, 'pending'); assert.equal(rows[1].target.error, 'Missing send_time_ms');

// Migration runs twice without harm.
await db.exec(migration);

// New upload of train 222 with send time and cargo (VIP picks, no robbery) through the real upload path.
let out = await q(`select public.data_inbox_upload('k',$1) r`, [JSON.stringify([doc('222', { send_time_ms: SEND, cargo: { paid: true, robberies: 0, cars, vipCars: [1, 3], raids: [] } })])]);
assert.equal(last(out).saved, true, JSON.stringify(out[0].r));
assert.equal(last(out).cargo, 'saved', JSON.stringify(out[0].r));
const trip = (await q(`select (extract(epoch from sent_at)*1000)::bigint ms, owner_uid, conductor, vip_uid, rider_count from nova_evidence_private.passenger_trips where train_id='222'`))[0];
assert.deepEqual({ ...trip, ms: Number(trip.ms) }, { ms: SEND, owner_uid: '100', conductor: 'Conductor', vip_uid: '200', rider_count: 2 });
assert.deepEqual((await q(`select picks from nova_evidence_private.train_vip_cars where train_id='222'`))[0].picks, [1, 3]);
// The fingerprint equals what Raid's train_cargo.py computes from the mail.
const fp = createHash('sha256').update(['222', String(SEND), '100', '200', ['301:1', '302:2'].sort().join(',')].join('|')).digest('hex');
const dbfp = (await q(`select encode(sha256(convert_to(concat_ws('|',t.train_id,(extract(epoch from t.sent_at)*1000)::bigint,t.owner_uid,coalesce(t.vip_uid,''),
  (select string_agg(r.player_uid||':'||r.carriage,',' order by (r.player_uid||':'||r.carriage) collate "C") from nova_evidence_private.passenger_rides r where r.train_id=t.train_id)),'UTF8')),'hex') f
  from nova_evidence_private.passenger_trips t where train_id='222'`))[0].f;
assert.equal(dbfp, fp);
// The old pending upload of 222 is closed with it.
rows = await q(`select state, target from nova_evidence_private.data_inbox where payload->'context'->>'train_id'='222' order by uploaded_at`);
assert.deepEqual(rows.map((r) => r.state), ['applied', 'applied']);
assert.equal(rows[0].target.reason, 'newer upload');

// Robbery: cargo with a loss needs matching raids; saved train 111 gets cargo later from an upload with the right send time.
const robbed = cars.map((c, i) => (i === 2 ? c.map((s, j) => (j === 0 ? slot(s[0], 5, 5) : s)) : c));
out = await q(`select public.data_inbox_upload('k',$1) r`, [JSON.stringify([doc('111', { send_time_ms: Date.parse('2026-12-14T14:12:00.477Z'), cargo: { paid: false, robberies: 1, cars: robbed, raids: [{ name: 'Robber', abbr: 'XYZ', server: 1600, loot: [[200, 5]] }] } })])]);
assert.equal(last(out).saved, false); assert.equal(last(out).cargo, 'saved', JSON.stringify(out[0].r));
assert.equal((await q(`select raids->0->>'name' n from nova_evidence_private.train_robbers where train_id='111'`))[0].n, 'Robber');

// Wrong send time for a saved train: rejected, stays pending with the reason, nothing changes.
out = await q(`select public.data_inbox_upload('k',$1) r`, [JSON.stringify([doc('111', { send_time_ms: SEND })])]);
assert.equal(last(out).error, 'Upload differs from the saved train');
// Different passengers for a saved train: rejected.
out = await q(`select public.data_inbox_upload('k',$1) r`, [JSON.stringify([doc('222', null, people('222', [{ uid: '303', player_name: 'P3', role: 'passenger', carriage: 4 }]), '2026-12-16T19:00:00+00:00')])]);
assert.equal(last(out).error, 'Upload differs from the saved train');
// Bad cargo: the trip is still saved, the cargo error is reported.
out = await q(`select public.data_inbox_upload('k',$1) r`, [JSON.stringify([doc('333', { send_time_ms: SEND + 5000, cargo: { paid: true, robberies: 0, cars: cars.slice(0, 4) } })])]);
assert.equal(last(out).saved, true); assert.equal(last(out).cargo, 'error', JSON.stringify(out[0].r));
// Other alliance or two conductors: rejected.
const other = doc('444', { send_time_ms: SEND }); other.context.alliance.alliance_abbr = 'ABC';
out = await q(`select public.data_inbox_upload('k',$1) r`, [JSON.stringify([other, doc('555', { send_time_ms: SEND }, people('555', [{ uid: '101', player_name: 'X', role: 'conductor' }]))])]);
assert.deepEqual(out[0].r.scores.filter((s) => s.error).map((s) => s.error), ['Only NvSP trains', 'One conductor with name, at most one VIP']);
assert.equal((await q(`select count(*)::int n from nova_evidence_private.passenger_trips`))[0].n, 3);
// Other kinds keep their publisher.
out = await q(`select public.data_inbox_upload('k',$1) r`, [JSON.stringify([{ mode: 'daily_rank', records: [] }, { mode: 'zombie', records: [] }])]);
assert.deepEqual(out[0].r.scores.filter((s) => !('index' in s)), [{ scores: true }, { events: true }]);
assert.equal((await q(`select count(*)::int n from nova_evidence_private.hub_audit where action='tool-train-import'`))[0].n, 4);
console.log('all train import tests passed');
