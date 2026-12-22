-- Keep the existing permission, audit, publication and completed-trip guards.
begin;
set local lock_timeout='3s';
do $rules$
declare fn regprocedure; src text; pair text[];
begin
 foreach fn in array array[
 'nova_evidence_private.sync_train_hold(date)'::regprocedure,
 'nova_evidence_private.vs_train_protection_store(text,jsonb)'::regprocedure,
 'public.nova_train_store(text,jsonb)'::regprocedure] loop
  src:=pg_get_functiondef(fn);
  if strpos(src,'-- conserve-train-v1')>0 then continue;end if;
  if strpos(src,'-- duel-limits-v1')=0 then raise exception 'Review weekly limits in %',fn;end if;
  foreach pair slice 1 in array case fn
   when 'nova_evidence_private.sync_train_hold(date)'::regprocedure then array[
    [$a$select limits->'hold' into caps from nova_evidence_private.duel_week_strategy where week=w and mode='hold';$a$,
     $a$select limits->mode into caps from nova_evidence_private.duel_week_strategy where week=w and mode in ('hold','conserve');$a$],
    [$a$Hold week of %s.$a$,$a$VS week of %s.$a$]]
   when 'nova_evidence_private.vs_train_protection_store(text,jsonb)'::regprocedure then array[
    [$a$where week=w and mode='hold' and points>(limits->'hold'$a$,
     $a$where week=w and mode in ('hold','conserve') and points>(limits->mode$a$]]
   else array[
    [$a$not in ('hold','win','manual')$a$,$a$not in ('hold','conserve','win','manual')$a$],
    [$a$d->>'mode')='hold' and not$a$,$a$d->>'mode') in ('hold','conserve') and not$a$],
    [$a$coalesce(strategy.limits,nova_evidence_private.default_duel_limits())->'hold'->n bounds$a$,
     $a$coalesce(strategy.limits->(coalesce(nullif(strategy.mode,'unset'),d->>'mode')),
       nova_evidence_private.default_duel_limits()->(coalesce(nullif(strategy.mode,'unset'),d->>'mode')))->n bounds$a$],
    [$a$Save Week VS requires an eligible score$a$,$a$This VS award requires an eligible score$a$]]
  end loop
   if strpos(src,pair[1])=0 then raise exception 'Review train rule in %: %',fn,pair[1];end if;
   src:=replace(src,pair[1],pair[2]);
  end loop;
  execute replace(src,'-- duel-limits-v1',E'-- duel-limits-v1\n -- conserve-train-v1');
 end loop;
end $rules$;
-- Only reconcile already confirmed conserve plans, never waived weeks.
select nova_evidence_private.sync_train_hold(week)
from nova_evidence_private.duel_week_strategy
where mode='conserve' and week between date '2026-12-21' and (now() at time zone 'Etc/GMT+2')::date;
commit;
