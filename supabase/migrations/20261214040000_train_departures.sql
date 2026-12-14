-- The canonical day and slot identify the reward and rotation credit forever.
-- Only departureIndex changes. 0 = Mon reset, 1 = Mon 06:00 ... 13 = Sun 06:00.
begin;
alter table nova_evidence_private.train_settings add column if not exists leadership_order jsonb not null default '[]';
create or replace function nova_evidence_private.train_departures(doc jsonb, baseline jsonb, moves jsonb, w date, today date)
returns jsonb language plpgsql immutable set search_path='' as $$
declare i int; r jsonb; old_row jsonb; pos jsonb; prev int; seen int[]:='{}'; dest int;
begin
 if jsonb_array_length(doc->'rows') is distinct from 14 or
    (moves is not null and (jsonb_typeof(moves)<>'array' or jsonb_array_length(moves)<>14))
 then raise exception 'A full week of 14 departures is required';end if;
 for i in 0..13 loop
  r:=doc->'rows'->i;
  if (r->>'day')::int is distinct from i/2 or (r->>'slot')::int is distinct from i%2+1
  then raise exception 'Invalid train row';end if;
  old_row:=case when jsonb_array_length(baseline->'rows')=14 then baseline->'rows'->i end;
  prev:=coalesce((old_row->>'departureIndex')::int,i);
  pos:=coalesce(moves->i,r->'departureIndex',to_jsonb(prev));
  if jsonb_typeof(pos)<>'number' or pos::text !~ '^([0-9]|1[0-3])$' or pos::text::int=any(seen)
  then raise exception 'Each departure must occur exactly once';end if;
  dest:=pos::text::int;
  if dest<>prev and (old_row->>'status'<>'scheduled' or r->>'status'<>'scheduled' or w+least(prev,dest)/2<today)
  then raise exception 'Past days and recorded attendance cannot be moved';end if;
  seen:=array_append(seen,dest);
  if dest<>i then r:=r||jsonb_build_object('departureIndex',dest);
  else r:=r-'departureIndex';end if;
  doc:=jsonb_set(doc,array['rows',i::text],r);
 end loop;
 return doc;
end $$;
revoke all on function nova_evidence_private.train_departures(jsonb,jsonb,jsonb,date,date) from public,anon,authenticated;

do $patch$
declare definition text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure); pair text[];
begin
 if position('-- train-departures-v1' in definition)>0 then return;end if;
 foreach pair slice 1 in array array[
  [$old$'vsDays',s.vs_days$old$,$new$'trainTimezone',p.payload#>>'{memberIntake,planning,timezone}','vsDays',s.vs_days$new$],
  [$old$'quickCompletionSupported',true$old$,$new$'leadershipOrder',(select leadership_order from nova_evidence_private.train_settings where id),'departuresSupported',true,'quickCompletionSupported',true$new$],
  [$old$-- train-quick-completion-v1$old$,$new$-- train-departures-v1
 if args ? 'departures' then
  if action<>'train-publish' or args ?| array['draft','attendance','attendanceBatch','settings'] or rec.published is null
  then raise exception 'Choose a published schedule to edit departure times';end if;
  -- Work from the locked publication. No client-supplied names, VIPs or awards.
  d:=nova_evidence_private.train_departures(rec.published,rec.published,args->'departures',w,today);
  -- Keep unpublished conductor edits private. An independent draft timetable
  -- must be reconciled in the planner first.
  if exists(select from generate_series(0,13) i where rec.draft is not null and
    rec.draft->'rows'->i->'departureIndex' is distinct from rec.published->'rows'->i->'departureIndex')
  then raise exception 'Review the private departure changes before editing the published schedule';end if;
  update nova_evidence_private.train_weeks set published=d,
   draft=case when rec.draft is not null then nova_evidence_private.train_departures(rec.draft,rec.draft,args->'departures',w,today) end,
   revision=revision+1,author=author_name,updated_at=now() where week=w;
  insert into nova_evidence_private.train_audit(week,author,operation,details)
   values(w,author_name,'train-departures',jsonb_build_object('before',rec.published,'after',d));
  return public.nova_train_store('train-load',args-'departures');
 end if;
 -- train-quick-completion-v1$new$],
  [$old$if w+day_idx>today then raise exception 'Future trains cannot be marked completed';end if;$old$,''],
  [$old$effective_row:=nova_evidence_private.train_effective$old$,$new$if w+coalesce((published_row->>'departureIndex')::int/2,day_idx)>today then raise exception 'Future trains cannot be marked completed';end if;
   effective_row:=nova_evidence_private.train_effective$new$],
  [$old$for idx in 0..13 loop$old$,$new$d:=nova_evidence_private.train_departures(d,coalesce(rec.draft,rec.published),null,w,today);
 if action='train-publish' and rec.published is not null then
  perform nova_evidence_private.train_departures(d,rec.published,
   (select jsonb_agg(coalesce(x->'departureIndex',to_jsonb(i-1)) order by i) from jsonb_array_elements(d->'rows') with ordinality z(x,i)),w,today);
 end if;
 for idx in 0..13 loop$new$],
  [$old$r->>'status'='completed' and pd>$old$,$new$r->>'status'='completed' and w+coalesce((r->>'departureIndex')::int/2,day_idx)>$new$]
 ] loop
  if (length(definition)-length(replace(definition,pair[1],'')))/length(pair[1])<>1
   then raise exception 'Unexpected train store definition at %',pair[1];end if;
  definition:=replace(definition,pair[1],pair[2]);
 end loop;
 execute definition;
end $patch$;
commit;
