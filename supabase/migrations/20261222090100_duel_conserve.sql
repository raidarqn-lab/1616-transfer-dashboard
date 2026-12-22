begin;
set local lock_timeout='3s';

create or replace function nova_evidence_private.default_duel_limits()
returns jsonb language sql immutable security invoker set search_path='' as $$
 select jsonb_build_object(
  'hold',jsonb_agg(jsonb_build_object('min',7200000,'max',case when d<4 then 15000000 end) order by d),
  'conserve',jsonb_agg(jsonb_build_object('min',7200000,'max',case when d<4 then 30000000 end) order by d),
  'win',jsonb_agg(jsonb_build_object('min',7200000,'max',null) order by d))
 from generate_series(0,5) d
$$;

-- Reject strings, extra fields, omitted days, negative/fractional points and
-- inverted ranges. Only JSON null on the maximum means an uncapped day.
create or replace function nova_evidence_private.valid_duel_limits(v jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare plan text; day_value jsonb; lo numeric; hi numeric;
begin
 if jsonb_typeof(v) is distinct from 'object' or v-array['win','hold','conserve']<>'{}'::jsonb then return false;end if;
 foreach plan in array array['win','hold','conserve'] loop
  if plan='conserve' and not v ? plan then continue;end if;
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


-- Keep stored two-plan weeks unchanged. Require the third set when selected.
do $patch$
declare src text:=pg_get_functiondef('nova_evidence_private.nova_bounty_store_before_hardsave(text,jsonb)'::regprocedure);
 guard text:=$g$args->>'mode' not in ('unset','hold','win')$g$;
begin
 if strpos(src,'-- duel-three-plans')>0 then return;end if;
 if array_length(string_to_array(src,guard),1)<>2 or strpos(src,'-- duel-limits-v1')=0 then
  raise exception 'Review weekly strategy route';end if;
 src:=replace(src,guard,$g$args->>'mode' not in ('unset','hold','win','conserve')$g$);
 src:=replace(src,'-- duel-limits-v1',$g$-- duel-limits-v1
 -- duel-three-plans
 if (args->>'mode'='conserve' and not coalesce(args->'limits',strategy.limits,'{}'::jsonb) ? 'conserve')
 or (strategy.limits ? 'conserve' and args ? 'limits' and not (args->'limits' ? 'conserve')) then
  raise exception 'Invalid daily VS limits. Reload the editor.';end if;$g$);
 execute src;
end $patch$;

alter table nova_evidence_private.duel_week_strategy
 drop constraint if exists duel_week_strategy_mode_check,
 add constraint duel_week_strategy_mode_check check (mode in ('unset','hold','win','conserve') and (mode<>'conserve' or limits ? 'conserve'));
commit;
