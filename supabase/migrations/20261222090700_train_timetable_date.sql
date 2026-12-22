-- Use a separate date for timetable operations. Keep the original today
-- variable for VS scoring, penalty calculations and past-award checks.
do $patch$
declare src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 anchor text;
begin
 if strpos(src,'timetable_day date:=')>0 then return; end if;
 src:=replace(src,'today date:=',$a$timetable_day date:=((now() at time zone 'UTC')-interval '26 hours')::date;today date:=$a$);
 foreach anchor in array array[
  $a$'trainToday',today$a$,
  $a$train_member_portraits((args->>'week')::date,today$a$,
  'train_effective(published,week,today','train_effective(rec.draft,w,today',
  'train_effective(rec.published,w,today','train_combined_history(today)',
  'w,today,leaders','w,today);','w,today) end,',
  $a$>today then raise exception 'Future trains$a$
 ] loop
  if anchor like 'train_member_portraits%' and strpos(src,'train_member_portraits(')=0 then continue; end if;
  if strpos(src,anchor)=0 then raise exception 'Review timetable reference %',anchor; end if;
  src:=replace(src,anchor,replace(anchor,'today','timetable_day'));
 end loop;
 anchor:=$a$>((now() at time zone 'America/Los_Angeles')+interval '5 hours')::date then raise exception 'Future trains$a$;
 if strpos(src,anchor)=0 or strpos(src,'train_hold_over(least(today,w+6))')=0 then raise exception 'Review attendance and VS dates';end if;
 execute replace(src,anchor,$a$>timetable_day then raise exception 'Future trains$a$);
end $patch$;
