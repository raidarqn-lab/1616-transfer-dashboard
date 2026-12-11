import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite} = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
try {
  await db.exec(`create role anon; create role authenticated;
    create schema nova_evidence_private;
    create table nova_evidence_private.hub_staff(email text primary key,role text,alliances jsonb,status text);
    insert into nova_evidence_private.hub_staff values
      ('owner@test.invalid','master','[]','active'),('leader@test.invalid','r4','["NvSP"]','active'),
      ('other@test.invalid','r4','["NvEM"]','active'),('revoked@test.invalid','r4','["NvSP"]','revoked');
    create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql as $$begin return '{"existing":true}'::jsonb;end;$$;`);
  const sql = await fs.readFile(new URL('../backend/r4-responsibilities.sql', import.meta.url), 'utf8');
  await db.exec(sql); await db.exec(sql);
  const call = async (action, args) => (await db.query('select public.nova_hub_store($1,$2) as result', [action, JSON.stringify({kind: 'r4-responsibilities', ...args})])).rows[0].result;
  const load = staffEmail => call('hub-content-list', {staffEmail});
  assert.equal((await load('owner@test.invalid')).boards.length, 1);
  assert.deepEqual((await load('leader@test.invalid')).boards.map(x => x.alliance), ['NvSP']);
  assert.deepEqual((await load('leader@test.invalid')).boards[0].items, []);
  for (const staffEmail of ['unknown@test.invalid', 'revoked@test.invalid']) await assert.rejects(load(staffEmail), /Access denied/);
  const item = {title: 'Events', lead: 'Test leader', backup: '', cadence: 'Weekly', duties: 'Prepare teams.'};
  const args = {staffEmail: 'leader@test.invalid', alliance: 'NvSP', revision: 0, state: 'draft', items: [item]};
  await assert.rejects(call('hub-content-save', {...args, staffEmail: 'other@test.invalid'}), /Access denied/);
  let saved = await call('hub-content-save', args); assert.equal(saved.board.revision, 1);
  assert.deepEqual((await load(args.staffEmail)).boards[0].items, [item]);
  assert.match((await call('hub-content-save', args)).error, /Another leader/);
  for (const patch of [{items: null}, {items: Array(51).fill(item)}, {items: [{...item, title: ''}]}, {items: [{...item, duties: 'x'.repeat(3001)}]}, {state: 'published'}, {revision: null}]) {
    assert.ok((await call('hub-content-save', {...args, revision: 1, ...patch})).error);
  }
  saved = await call('hub-content-save', {...args, revision: 1, state: 'agreed', items: [{...item, lead: 'Replacement', ignored: 'private-extra'}]});
  assert.equal(saved.board.state, 'agreed'); assert.equal(saved.board.revision, 2); assert.equal(saved.board.items[0].ignored, undefined);
  assert.equal((await db.query('select count(*)::int n from nova_evidence_private.r4_responsibilities_audit')).rows[0].n, 2);
  const previous = (await db.query('select previous from nova_evidence_private.r4_responsibilities_audit order by id desc limit 1')).rows[0].previous;
  assert.equal(previous.items[0].lead, 'Test leader');
  assert.deepEqual(await call('unrelated', {kind: 'other'}), {existing: true});
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select * from nova_evidence_private.r4_responsibilities'), /permission denied/);
  await db.exec('reset role');
  const seed = await fs.readFile(new URL('../backend/r4-responsibilities-seed-nvsp.sql', import.meta.url), 'utf8');
  await db.exec(seed);
  assert.equal((await load(args.staffEmail)).boards[0].revision, 2);
  await db.exec(`create schema transfer_private; create table transfer_private.portal_control(singleton boolean,admin_email text);
    insert into transfer_private.portal_control values(true,'owner@test.invalid');
    delete from nova_evidence_private.r4_responsibilities where alliance='NvSP';`);
  await db.exec(seed); await db.exec(seed);
  const seeded = (await load(args.staffEmail)).boards[0];
  assert.equal(seeded.items.length, 19); assert.equal(seeded.revision, 1);
  assert.ok(seeded.items.every(item => item.lead === '' && item.backup === '' && item.duties.length > 100));
  const assignedItems = seeded.items.map((row, index) => index ? row : {...row, lead: 'Existing lead', backup: 'Existing backup'});
  await call('hub-content-save', {staffEmail:'owner@test.invalid',alliance:'NvSP',revision:1,state:'agreed',items:assignedItems});
  // Exercise the upgrade from the production 30-row function, not just the new schema.
  await db.exec(sql.replace("jsonb_array_length(args->'items')>50", "jsonb_array_length(args->'items')>30").replace('Use at most 50 responsibilities.', 'Use at most 30 responsibilities.'));
  const selected = await fs.readFile(new URL('../backend/r4-responsibilities-selected-nvsp.sql', import.meta.url), 'utf8');
  await db.exec(selected);
  const merged = (await load(args.staffEmail)).boards[0];
  assert.equal(merged.items.length, 31);
  assert.equal(merged.state, 'agreed');
  assert.equal(merged.revision, 3);
  for (const original of assignedItems) {
    const matches = merged.items.filter(row => row.title === original.title);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].lead, original.lead);
    assert.equal(matches[0].backup, original.backup);
    assert.equal(matches[0].cadence, original.cadence);
    assert.ok(matches[0].duties.endsWith(original.duties));
  }
  assert.ok(merged.items.slice(19).every(row => !row.lead && !row.backup));
  assert.match(merged.items.find(row=>row.title==='Alliance Trains').duties, /cooldown only to the Awards train/);
  await db.exec(selected);
  assert.deepEqual((await load(args.staffEmail)).boards[0], merged);
  const {responsibilityCopySql,copy}=await import('../deployment/r4-point-form.mjs');
  // Live copy already uses the editorial spelling “Warzone”.
  const beforeCopy={...merged,items:merged.items.map(row=>({...row,duties:row.duties.replaceAll('WarZone','Warzone')}))};
  await db.query("update nova_evidence_private.r4_responsibilities set items=$1::jsonb where alliance='NvSP'",[JSON.stringify(beforeCopy.items)]);
  const auditBefore=(await db.query('select count(*)::int n from nova_evidence_private.r4_responsibilities_audit')).rows[0].n;
  await db.exec(responsibilityCopySql());
  const clarified=(await load(args.staffEmail)).boards[0];
  assert.equal(clarified.revision,beforeCopy.revision+1);assert.equal(clarified.state,beforeCopy.state);assert.equal(clarified.items.length,31);
  for(const original of beforeCopy.items){const revised=clarified.items.find(row=>row.title===original.title);const {duties,...rest}=revised;const {duties:prior,...priorRest}=original;assert.deepEqual(rest,priorRest);assert.ok(duties.startsWith('- '));assert.ok(duties.endsWith('Details:\n'+prior));assert.ok(duties.length<=3000);}
  assert.match(clarified.items.find(row=>row.title==='Alliance Trains').duties,/Golden Hammer/);
  await db.exec(responsibilityCopySql());assert.deepEqual((await load(args.staffEmail)).boards[0],clarified);
  assert.equal((await db.query('select count(*)::int n from nova_evidence_private.r4_responsibilities_audit')).rows[0].n,auditBefore+1);
  // Changed notes and missing roles abort the whole edit; no partial updates.
  await db.query("update nova_evidence_private.r4_responsibilities set items=$1::jsonb where alliance='NvSP'", [JSON.stringify(beforeCopy.items.map((row,i)=>i===30?{...row,duties:'New leadership note'}:row))]);
  const changed=(await load(args.staffEmail)).boards[0];
  await assert.rejects(db.exec(responsibilityCopySql()),/Description changed/);await db.exec('rollback');assert.deepEqual((await load(args.staffEmail)).boards[0],changed);
  await assert.rejects(db.exec(responsibilityCopySql([{...copy[0],title:'Missing role'}])),/Expected one responsibility/);await db.exec('rollback');assert.deepEqual((await load(args.staffEmail)).boards[0],changed);
  console.log('PASS: 31 point-form descriptions, original notes and assignments preserved, one audited edit, rerun safety and concurrent-note guard.');
  console.log('PASS: 31-role selection, 30-to-50 limit migration, preserved assignments and full notes, blank new owners, audit and idempotence.');
  console.log('PASS: 19-role seed, blank assignments, rerunnable seed and preservation of existing boards.');
  console.log('PASS: empty initial boards, alliance scope, revoked access, persistence, conflict protection, validation, audit, migration rerun, existing routes and private table access.');
} finally {await db.close();}
