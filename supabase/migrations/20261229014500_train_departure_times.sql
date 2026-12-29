-- The departure index selects a position in the timetable, not a new award.
-- Store only non-default wall-clock times. No change to historical rows.
begin;
select pg_advisory_xact_lock(1616,2727);
create or replace function nova_evidence_private.train_timetable(
 doc jsonb, baseline jsonb, moves jsonb, w date, today date,
 clocks jsonb, operation text
) returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare
 i int; pos int; r jsonb; prior jsonb; value_in jsonb; tm text; standard text;
 previous text[]:=array_fill(null::text,array[14],array[0]);
 seen text[]:=array_fill(null::text,array[14],array[0]);
begin
 -- Retain the original day, slot, permutation and attendance checks.
 doc:=nova_evidence_private.train_departures(doc,baseline,moves,w,today);
 if clocks is not null and (jsonb_typeof(clocks)<>'array' or jsonb_array_length(clocks)<>14)
 then raise exception 'Provide 14 server times';end if;
 if jsonb_array_length(baseline->'rows')=14 then
  for i in 0..13 loop
   prior:=baseline->'rows'->i;
   previous[coalesce((prior->>'departureIndex')::int,i)]:=prior->>'departureTime';
  end loop;
 end if;
 for i in 0..13 loop
  r:=doc->'rows'->i;
  pos:=coalesce((r->>'departureIndex')::int,i);
  standard:=case when pos%2=0 then '00:00' else '06:00' end;
  -- A direct publication uses the locked schedule plus a time per destination.
  -- A draft supplies explicit defaults for resets. Old clients omit this field.
  value_in:=case when operation='direct' then clocks->pos else r->'departureTime' end;
  if value_in is null and operation<>'verify' then tm:=coalesce(previous[pos],standard);
  elsif value_in is null then tm:=standard;
  elsif jsonb_typeof(value_in)='string' and (value_in#>>'{}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   then tm:=value_in#>>'{}';
  else raise exception 'Use a 24-hour server time (HH:MM)';end if;
  prior:=baseline->'rows'->i;
  if tm<>coalesce(previous[pos],standard) and
    (w+pos/2<today or coalesce(prior->>'status','scheduled')<>'scheduled' or r->>'status' is distinct from 'scheduled')
  then raise exception 'Past days and recorded attendance cannot be retimed';end if;
  if seen[pos # 1]=tm then raise exception 'Choose distinct departure times for the same day';end if;
  seen[pos]:=tm;
  r:=r-'departureTime';
  if tm<>standard then r:=r||jsonb_build_object('departureTime',tm);end if;
  doc:=jsonb_set(doc,array['rows',i::text],r);
 end loop;
 return doc;
end $$;
revoke all on function nova_evidence_private.train_timetable(jsonb,jsonb,jsonb,date,date,jsonb,text) from public,anon,authenticated;

-- Patch only the existing revision-checked paths. Keep access, auditing,
-- UTC minus 26 hours, attendance, gifts, VIPs and award rules unchanged.
do $patch$
declare src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 pair text[];
begin
 if strpos(src,'-- train-clock-v1')>0 then return;end if;
 if strpos(src,'Another leader updated this week')=0 or
    strpos(src,'Another leader updated this week')>strpos(src,'-- train-departures-v1')
 then raise exception 'Check train revision guard';end if;
 foreach pair slice 1 in array array[
  [$a$'departuresSupported',true$a$,$b$'departureTimesSupported',true,'departuresSupported',true$b$],
  [$a$-- train-departures-v1$a$,$b$-- train-clock-v1
 if args ? 'departureTimes' and not (args ? 'departures') then raise exception 'Choose a published schedule';end if;
 -- train-departures-v1$b$],
  [$a$train_departures(rec.published,rec.published,args->'departures',w,timetable_day)$a$,
   $b$train_timetable(rec.published,rec.published,args->'departures',w,timetable_day,args->'departureTimes','direct')$b$],
  [$a$train_departures(rec.draft,rec.draft,args->'departures',w,timetable_day)$a$,
   $b$train_timetable(rec.draft,rec.draft,args->'departures',w,timetable_day,args->'departureTimes','direct')$b$],
  [$a$rec.draft->'rows'->i->'departureIndex' is distinct from rec.published->'rows'->i->'departureIndex'$a$,
   $b$(rec.draft->'rows'->i->'departureIndex' is distinct from rec.published->'rows'->i->'departureIndex'
     or rec.draft->'rows'->i->'departureTime' is distinct from rec.published->'rows'->i->'departureTime')$b$],
  [$a$args-'departures'$a$,$b$args-'departures'-'departureTimes'$b$],
  [$a$train_departures(d,coalesce(rec.draft,rec.published),null,w,timetable_day)$a$,
   $b$train_timetable(d,coalesce(rec.draft,rec.published),null,w,timetable_day,null,'draft')$b$],
  [$a$train_departures(d,rec.published,
   (select jsonb_agg(coalesce(x->'departureIndex',to_jsonb(i-1)) order by i) from jsonb_array_elements(d->'rows') with ordinality z(x,i)),w,timetable_day)$a$,
   $b$train_timetable(d,rec.published,
   (select jsonb_agg(coalesce(x->'departureIndex',to_jsonb(i-1)) order by i) from jsonb_array_elements(d->'rows') with ordinality z(x,i)),w,timetable_day,null,'verify')$b$]
 ] loop
  if (length(src)-length(replace(src,pair[1],'')))/length(pair[1])<>1
   then raise exception 'Review train timetable migration at %',pair[1];end if;
  src:=replace(src,pair[1],pair[2]);
 end loop;
 execute src;
end $patch$;
commit;
