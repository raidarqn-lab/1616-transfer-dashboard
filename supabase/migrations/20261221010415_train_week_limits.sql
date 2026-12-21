-- Weekly Duel plans hold two independent Monday–Saturday sets of raw points.
-- Changing the selected mode or its limits reconciles that week only. The
-- original score readings, completed turns and published schedules stay put.
begin;
set local lock_timeout='3s';

create or replace function nova_evidence_private.default_duel_limits()
returns jsonb language sql immutable security invoker set search_path='' as $$
 select jsonb_build_object(
  'hold',jsonb_agg(jsonb_build_object('min',7200000,'max',case when d<4 then 14000000 end) order by d),
  'win',jsonb_agg(jsonb_build_object('min',7200000,'max',null) order by d))
 from generate_series(0,5) d
$$;

-- Reject strings, extra fields, omitted days, negative/fractional points and
-- inverted ranges. Only JSON null on the maximum means an uncapped day.
create or replace function nova_evidence_private.valid_duel_limits(v jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare plan text; day_value jsonb; lo numeric; hi numeric;
begin
 if jsonb_typeof(v) is distinct from 'object' or v-array['win','hold']<>'{}'::jsonb then return false;end if;
 foreach plan in array array['win','hold'] loop
  if jsonb_typeof(v->plan) is distinct from 'array' or jsonb_array_length(v->plan)<>6 then return false;end if;
  for day_value in select value from jsonb_array_elements(v->plan) loop
   if jsonb_typeof(day_value) is distinct from 'object' or day_value-array['min','max']<>'{}'::jsonb
     or jsonb_typeof(day_value->'min') is distinct from 'number'
     or coalesce(jsonb_typeof(day_value->'max'),'') not in ('number','null') then return false;end if;
   lo:=(day_value->>'min')::numeric;
   hi:=(day_value->>'max')::numeric;
   if lo<>trunc(lo) or lo not between 0 and 1000000000000
      or (hi is not null and (hi<>trunc(hi) or hi not between lo and 1000000000000)) then return false;end if;
  end loop;
 end loop;
 return true;
end $$;

revoke all on function nova_evidence_private.default_duel_limits(),
 nova_evidence_private.valid_duel_limits(jsonb) from public,anon,authenticated;
alter table nova_evidence_private.duel_week_strategy
 add column if not exists limits jsonb not null default nova_evidence_private.default_duel_limits()
 constraint duel_week_limits_valid check (nova_evidence_private.valid_duel_limits(limits));

-- Keep the existing staff check, revision lock, author attribution and audit.
-- An older client that only edits the note or mode keeps both sets of limits.
do $strategy$
declare
 src text:=pg_get_functiondef('nova_evidence_private.nova_bounty_store_before_hardsave(text,jsonb)'::regprocedure);
 pair text[];
begin
 if strpos(src,'-- duel-limits-v1')>0 then return;end if;
 if strpos(src,'hub_reviewer(actor)')=0 or strpos(src,'expectedRevision')=0 then
  raise exception 'Review the Duel permissions and revision guard';end if;
 foreach pair slice 1 in array array[
 [$old$insert into nova_evidence_private.duel_week_strategy(week,mode,note,updated_by) values(strategy_week,args->>'mode',trim(coalesce(args->>'note','')),actor) on conflict(week) do update set mode=excluded.mode,note=excluded.note,updated_by=actor$old$,
  $new$-- duel-limits-v1
 if args ? 'limits' and not nova_evidence_private.valid_duel_limits(args->'limits') then
  raise exception 'Invalid daily VS limits';end if;
 insert into nova_evidence_private.duel_week_strategy(week,mode,note,updated_by,limits)
 values(strategy_week,args->>'mode',trim(coalesce(args->>'note','')),actor,
   coalesce(args->'limits',strategy.limits,nova_evidence_private.default_duel_limits()))
 on conflict(week) do update set mode=excluded.mode,note=excluded.note,limits=excluded.limits,updated_by=actor$new$],
 [$old$'duel-week-strategy',strategy_week::text,jsonb_build_object('mode',args->>'mode','note',args->>'note')$old$,
  $new$'duel-week-strategy',strategy_week::text,jsonb_build_object('mode',args->>'mode','note',args->>'note',
   'limits',coalesce(args->'limits',strategy.limits,nova_evidence_private.default_duel_limits()),'previousLimits',strategy.limits)$new$],
 [$old$'week',strategy_week,'mode',coalesce(strategy.mode,'unset')$old$,
  $new$'week',strategy_week,'mode',coalesce(strategy.mode,'unset'),
  'limits',coalesce(strategy.limits,nova_evidence_private.default_duel_limits())$new$]
 ] loop
  if array_length(string_to_array(src,pair[1]),1)<>2 then raise exception 'Review the weekly Duel route';end if;
  src:=replace(src,pair[1],pair[2]);
 end loop;
 execute src;
end $strategy$;

-- This function already reconciles corrections, protected days, existing
-- bookings and membership. Apply the day-specific cap before numbering days.
do $sync$
declare
 src text:=pg_get_functiondef('nova_evidence_private.sync_train_hold(date)'::regprocedure);
 pair text[];
begin
 if strpos(src,'-- duel-limits-v1')>0 then return;end if;
 if strpos(src,'vs_train_protection')=0 or strpos(src,'second_over as')=0 then
  raise exception 'Review the two-day protection rule';end if;
 foreach pair slice 1 in array array[
 [$old$declare system_actor constant text$old$,
  $new$-- duel-limits-v1
declare caps jsonb; system_actor constant text$new$],
 [$old$with latest as ($old$,
  $new$select limits->'hold' into caps from nova_evidence_private.duel_week_strategy where week=w and mode='hold';
 with latest as ($new$],
 [$old$s.period_start between w and w+3
    and exists(select from nova_evidence_private.duel_week_strategy where week=w and mode='hold')$old$,
  $new$s.period_start between w and w+5 and caps is not null$new$],
 [$old$where score>14000000 and nova_evidence_private.score_in_service$old$,
  $new$where score>(caps->(period_start-w)->>'max')::numeric and nova_evidence_private.score_in_service$new$],
 [$old$'firstDate',f.first_date,'firstScore',f.first_score,'active',true$old$,
  $new$'firstDate',f.first_date,'firstScore',f.first_score,
          'firstMax',caps->(f.first_date-w)->'max','max',caps->(f.period_start-w)->'max','active',true$new$],
 [$old$VS exceeded 14,000,000 on two days (Mon–Thu). %s on %s and %s on %s. %s',w,$old$,
  $new$VS exceeded the daily limits of %s and %s. %s on %s and %s on %s. %s',w,
     to_char((decision->>'firstMax')::numeric,'FM999,999,999,999,999,999,990'),
     to_char((decision->>'max')::numeric,'FM999,999,999,999,999,999,990'),$new$]
 ] loop
  if array_length(string_to_array(src,pair[1]),1)<>2 then raise exception 'Review the Hold score source';end if;
  src:=replace(src,pair[1],pair[2]);
 end loop;
 execute src;
end $sync$;

do $triggers$
declare src text:=pg_get_functiondef('nova_evidence_private.sync_train_hold_changes()'::regprocedure);
begin
 if strpos(src,'extract(isodow from period_start)<=6')>0 then return;end if;
 if array_length(string_to_array(src,'extract(isodow from period_start)<=4'),1)<>3 then
  raise exception 'Review the score change triggers';end if;
 execute replace(src,'extract(isodow from period_start)<=4','extract(isodow from period_start)<=6');
end $triggers$;
create or replace trigger train_hold_strategy after insert or update of week,mode,limits or delete
 on nova_evidence_private.duel_week_strategy for each row execute function nova_evidence_private.sync_train_hold_changes();

-- A missing cap must never pass a protection check through SQL's null logic.
do $protection$
declare
 src text:=pg_get_functiondef('nova_evidence_private.vs_train_protection_store(text,jsonb)'::regprocedure);
 anchor text:=$old$or not (points<7200000 or (points>14000000 and w>=date '2026-12-14' and d<=w+3
     and exists(select from nova_evidence_private.duel_week_strategy where week=w and mode='hold')))$old$;
begin
 if strpos(src,'-- duel-limits-v1')>0 then return;end if;
 if array_length(string_to_array(src,anchor),1)<>2 then raise exception 'Review the VS protection route';end if;
 execute replace(src,anchor,$new$-- duel-limits-v1
    or not (points<coalesce((select (limits->mode->(d-w)->>'min')::numeric
      from nova_evidence_private.duel_week_strategy where week=w),7200000)
     or (w>=date '2026-12-14' and exists(select from nova_evidence_private.duel_week_strategy
       where week=w and mode='hold' and points>(limits->'hold'->(d-w)->>'max')::numeric)))$new$);
end $protection$;

-- Resolve the plan for the scoring week even when an older draft says Win.
-- Every day is required for a Save award. A protected score is still a score.
do $train$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 pair text[];
begin
 if strpos(src,'-- duel-limits-v1')>0 then return;end if;
 foreach pair slice 1 in array array[
 [$old$'vsDays',s.vs_days,'lastTrain'$old$,
  $new$'vsDays',s.vs_days,'scoreService',nova_evidence_private.score_service(p.key),'lastTrain'$new$],
 [$old$'holdOver',nova_evidence_private.train_hold_over(least(today,w+6))$old$,
  $new$'previousVsPlan',(select jsonb_build_object('week',w-7,'mode',coalesce(s.mode,'unset'),
      'limits',coalesce(s.limits,nova_evidence_private.default_duel_limits()))
    from (values (w-7)) as base(scoring_week)
    left join nova_evidence_private.duel_week_strategy s on s.week=base.scoring_week),
   'holdOver',nova_evidence_private.train_hold_over(least(today,w+6))$new$],
 [$old$if idx=0 and action='train-publish' and d->>'mode'='hold' and not$old$,
  $new$-- duel-limits-v1
   if idx=0 and action='train-publish' and coalesce((select nullif(mode,'unset')
     from nova_evidence_private.duel_week_strategy where week=w-7),d->>'mode')='hold' and not$new$],
 [$old$if p is null or (select count(*) from jsonb_each(p))<>6 or exists(select 1 from jsonb_each(p) x where (x.value#>>'{}')::numeric is null or (x.value#>>'{}')::numeric<7200000) then raise exception 'Save Week VS requires at least 7,200,000 on each of the six previous-week VS days';end if;$old$,
  $new$if p is null or exists(
     select from generate_series(0,5) n
     left join nova_evidence_private.duel_week_strategy strategy on strategy.week=w-7
     cross join lateral (select (p->>((w-7+n)::text))::numeric points,
       coalesce(strategy.limits,nova_evidence_private.default_duel_limits())->'hold'->n bounds) day_score
     where points is null or points<(bounds->>'min')::numeric or points>(bounds->>'max')::numeric
       or not nova_evidence_private.score_in_service(k,w-7+n,'vs',points)
    ) then raise exception 'Save Week VS requires an eligible score within the daily limits on each of the six previous-week VS days';end if;$new$]
 ] loop
  if array_length(string_to_array(src,pair[1]),1)<>2 then raise exception 'Review the train award route';end if;
  src:=replace(src,pair[1],pair[2]);
 end loop;
 execute src;
end $train$;

commit;
