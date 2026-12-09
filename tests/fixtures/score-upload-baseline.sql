begin;
-- Private staff-only uploads reuse the existing evidence, review and archive pipeline.
create or replace function nova_evidence_private.staff_score_upload(action text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor text:=lower(args->>'staffEmail'); b nova_evidence_private.batches;
 manifest jsonb:=args->'files'; item jsonb; ref text:=args->>'bounty'; game date;
 request uuid; seq integer; old nova_evidence_private.files; object_path text; total bigint:=0; expected text;
begin
 if not coalesce(nova_evidence_private.hub_reviewer(actor),false) then raise exception 'Access denied';end if;
 if action='vs-reserve' then
  request:=(args->>'requestId')::uuid;
  if request is null or coalesce(args->>'gameDate','')!~'^\d{4}-\d{2}-\d{2}$' then raise exception 'Invalid upload manifest';end if;
  game:=(args->>'gameDate')::date;
  if ref ~ '^(VSW|DNW)-[0-9]{8}$' and extract(isodow from game)=1 then expected:=split_part(ref,'-',1)||'-'||to_char(game,'YYYYMMDD');
  elsif ref ~ '^VSD(MON|TUE|WED|THU|FRI|SAT)-[0-9]{8}$' and extract(isodow from game)<7 then expected:='VSD'||(array['MON','TUE','WED','THU','FRI','SAT'])[extract(isodow from game)::int]||'-'||to_char(game,'YYYYMMDD');
  else raise exception 'Invalid score period';end if;
  if ref<>expected or game>current_date+1 or game<date '2020-01-01' then raise exception 'Invalid score period';end if;
  if jsonb_typeof(manifest) is distinct from 'array' or jsonb_array_length(manifest) not between 1 and 30 then raise exception 'Invalid upload manifest';end if;
  for item,seq in select value,ordinality::int from jsonb_array_elements(manifest) with ordinality loop
   if jsonb_typeof(item) is distinct from 'object' or (item->>'sequence')::int is distinct from seq
    or coalesce(item->>'name','')='' or length(item->>'name')>255
    or coalesce(item->>'mime','') not in ('image/png','image/jpeg')
    or coalesce(item->>'bytes','')!~'^[0-9]+$' or (item->>'bytes')::bigint not between 1 and 10485760 then raise exception 'Invalid upload manifest';end if;
   total:=total+(item->>'bytes')::bigint;
  end loop;
  if total>157286400 then raise exception 'Invalid upload manifest';end if;
  perform pg_advisory_xact_lock(hashtextextended('staff-score:'||request::text,0));
  select * into b from nova_evidence_private.batches where request_id=request limit 1;
  if b.id is not null then
   if b.provenance<>'staff_score_import' or b.notes->>'staffEmail' is distinct from actor or b.manifest is distinct from manifest or b.game_date<>game or b.bounty_reference<>ref then raise exception 'Request conflict';end if;
  else
   insert into nova_evidence_private.batches(id,bounty_reference,game_date,provenance,state,notes,manifest,request_id)
   values('staff-'||gen_random_uuid()::text,ref,game,'staff_score_import','awaiting_member_submission',
    jsonb_build_object('staffEmail',actor,'pinnedName',nova_evidence_private.admin_name(actor),'source','Alliance Hub leadership upload'),manifest,request) returning * into b;
  end if;
  return jsonb_build_object('id',b.id,'state',b.state);
 end if;
 select * into b from nova_evidence_private.batches where id=args->>'batchId' for update;
 if b.id is null then raise exception 'Missing batch';end if;
 if b.provenance<>'staff_score_import' or b.notes->>'staffEmail' is distinct from actor then raise exception 'Access denied';end if;
 if action='vs-commit' then
  if b.state='pending_review' then return jsonb_build_object('id',b.id,'state',b.state);end if;
  if b.state<>'awaiting_member_submission' then raise exception 'Submission is no longer pending';end if;
  if (select count(*) from nova_evidence_private.files where batch_id=b.id)<>jsonb_array_length(b.manifest)
   or exists(select 1 from jsonb_array_elements(b.manifest) m where not exists(select 1 from nova_evidence_private.files f where f.batch_id=b.id and f.sequence=(m->>'sequence')::int and f.bytes=(m->>'bytes')::bigint and f.sha256~'^[a-f0-9]{64}$')) then raise exception 'Missing screenshots';end if;
  update nova_evidence_private.batches set state='pending_review',submitted_at=now() where id=b.id;
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail) values(actor,'staff-score-upload',b.id,jsonb_build_object('bounty',b.bounty_reference,'screenshots',jsonb_array_length(b.manifest)));
  return jsonb_build_object('id',b.id,'state','pending_review','bounty',b.bounty_reference,'gameDate',b.game_date,'profileName',b.notes->>'pinnedName','fileCount',jsonb_array_length(b.manifest));
 end if;
 if action not in ('vs-slot','vs-uploaded') then raise exception 'Invalid action';end if;
 if b.state<>'awaiting_member_submission' then raise exception 'Submission is no longer pending';end if;
 seq:=(args->>'sequence')::int;item:=b.manifest->(seq-1);
 if seq is null or seq<1 or item is null or args->>'mime' is distinct from item->>'mime' or (args->>'bytes')::bigint is distinct from (item->>'bytes')::bigint or coalesce(args->>'sha256','')!~'^[a-f0-9]{64}$' then raise exception 'Invalid upload manifest';end if;
 object_path:='staff-imports/'||b.id||'/'||seq||case when item->>'mime'='image/png' then '.png' else '.jpg' end;
 select * into old from nova_evidence_private.files where batch_id=b.id and sequence=seq;
 if old.batch_id is not null and (old.sha256 is distinct from args->>'sha256' or old.bytes<>(args->>'bytes')::bigint or old.object_name<>object_path) then raise exception 'Request conflict';end if;
 if action='vs-uploaded' then
  insert into nova_evidence_private.files(batch_id,sequence,bucket_id,object_name,bytes,sha256) values(b.id,seq,'nova-bounty-evidence',object_path,(args->>'bytes')::bigint,args->>'sha256') on conflict(batch_id,sequence) do nothing;
 end if;
 return jsonb_build_object('path',object_path,'ok',true);
end $fn$;
revoke all on function nova_evidence_private.staff_score_upload(text,jsonb) from public,anon,authenticated;
-- Keep the live RPC and every existing action, adding only staff score uploads.
do $migration$
declare source text;updated text;
begin
 select pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure) into source;
 if position('nova_evidence_private.staff_score_upload' in source)=0 then
  updated:=regexp_replace(source,'\mbegin\M',E'begin\n if action in (''vs-reserve'',''vs-slot'',''vs-uploaded'',''vs-commit'') then return nova_evidence_private.staff_score_upload(action,args);end if;','i');
  if updated=source then raise exception 'Bounty wrapper changed; inspect before migration';end if;
  execute updated;
 end if;
 select pg_get_functiondef('nova_evidence_private.nova_score_store_before_bonus(text,jsonb)'::regprocedure) into source;
 if position('b.member_id is not null and not other_approved' in source)=0 then
  updated:=replace(source,'if not other_approved and not exists(select 1 from nova_evidence_private.bounty_reward_exclusions','if b.member_id is not null and not other_approved and not exists(select 1 from nova_evidence_private.bounty_reward_exclusions');
  if updated=source then raise exception 'Score reward rule changed; inspect before migration';end if;
  execute updated;
 end if;
 select pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure) into source;
 updated:=replace(source,'a on a.bounty=b.bounty_reference','a on a.batch_id=b.id');
 if updated<>source then execute updated;end if;
end $migration$;
-- Each staff batch must be archived, including extra screenshots for an existing week.
-- Existing member bounty archive keys retain their original behavior.
create or replace function nova_evidence_private.queue_drive_archive() returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.state='approved' and (tg_op='INSERT' or old.state is distinct from 'approved') then
  perform pg_advisory_xact_lock(hashtextextended('archive:'||new.bounty_reference,0));
  insert into nova_evidence_private.drive_archives(bounty,batch_id) values(
   case when new.provenance='staff_score_import' then new.bounty_reference||'--'||new.id else new.bounty_reference end,new.id) on conflict(bounty) do nothing;
 end if;return new;
end $fn$;
commit;
