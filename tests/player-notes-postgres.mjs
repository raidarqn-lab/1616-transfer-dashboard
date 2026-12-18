// Exercise the private writer in disposable Postgres, using only synthetic data.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`create schema nova_evidence_private;
 create schema transfer_private;
 create table transfer_private.portal_records(kind text,key text);
 insert into transfer_private.portal_records values('players','example');
 create table nova_evidence_private.player_hr(
  id uuid primary key default gen_random_uuid(),player_key text,category text,title text,details text,
  event_date date,follow_up date,author_name text,author_email text,updated_by text,
  created_at timestamptz default now(),updated_at timestamptz default now(),revision integer default 1,
  status text default 'Open' check(status in ('Open','In progress','Resolved')));
 create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
 create function nova_evidence_private.hub_reviewer(text) returns boolean language sql as $$select $1='reviewer'$$;
 insert into nova_evidence_private.player_hr(player_key,title) values('example','Earlier task');
 create function nova_evidence_private.bounty_before_overview(action text,args jsonb)
 returns jsonb language plpgsql set search_path='' as $$
 declare actor text:=args->>'staffEmail';entry nova_evidence_private.player_hr;
 begin
 if not nova_evidence_private.hub_reviewer(actor) then raise exception 'Access denied';end if;
 if args->>'hrOperation'='create' then
 insert into nova_evidence_private.player_hr(player_key,category,title,details,event_date,follow_up,author_name,author_email,updated_by) values(args->>'playerKey',args->>'category',trim(args->>'title'),trim(args->>'details'),(args->>'eventDate')::date,nullif(args->>'followUp','')::date,trim(args->>'authorName'),actor,actor) returning * into entry;
 insert into nova_evidence_private.hub_audit(detail) values(jsonb_build_object('entryId',entry.id,'status',entry.status,'revision',entry.revision));
 end if;
 return jsonb_build_object('hr',jsonb_build_array(to_jsonb(entry)));
 end $$;`);
 const migration=await fs.readFile(new URL('../supabase/migrations/20261218034210_player_note_status.sql',import.meta.url),'utf8');
 await db.exec(migration);
 const write=async options=>(await db.query("select nova_evidence_private.bounty_before_overview('profile',$1::jsonb) result",[JSON.stringify({
  staffEmail:'reviewer',hrOperation:'create',playerKey:'example',category:'General',title:'New note',
  details:'Sample',eventDate:'2026-12-16',authorName:'Reviewer',...options
 })])).rows[0].result.hr[0];
 for(const [input,status] of [[{},'Resolved'],[{followUp:''},'Resolved'],[{followUp:'2026-12-17'},'Open'],
  [{status:'Open'},'Open'],[{status:'In progress'},'In progress'],[{status:'In progress',followUp:'2026-12-19'},'In progress'],[{status:'Resolved'},'Resolved']]){
  const created=await write(input);
  assert.equal(created.status,status);
  assert.equal(created.follow_up,input.followUp||null);
  assert.deepEqual((await db.query("select detail from nova_evidence_private.hub_audit where detail->>'entryId'=$1",[created.id])).rows,
   [{detail:{entryId:created.id,status,revision:1}}]);
 }
 await assert.rejects(write({status:'invalid'}),/check constraint/);
 await assert.rejects(write({staffEmail:'outsider'}),/Access denied/);
 assert.deepEqual((await db.query("select status,revision from nova_evidence_private.player_hr where title='Earlier task'")).rows,[{status:'Open',revision:1}]);
 assert.equal((await db.query('select * from nova_evidence_private.hub_audit')).rows.length,7);
 console.log('PASS: default, dated, flagged and in-progress creation, single audit, authorization and unchanged previous notes');
}finally{await db.close();}
