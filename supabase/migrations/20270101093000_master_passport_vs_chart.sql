-- Home and Weekly only. Revert by restoring the prior master_passport definition.
begin;
set local lock_timeout='2s';
do $patch$
declare
 f regprocedure:='nova_evidence_private.master_passport(text,jsonb)'::regprocedure;
 src text:=pg_get_functiondef(f);
 anchor text:=$old$  if expanded then
   perf:=perf||nova_evidence_private.passport_dashboard_trains$old$;
begin
 if strpos(src,'master-vs-chart-v1')>0 then return;end if;
 if strpos(src,anchor)=0 or strpos(src,'role=''master''')=0 or strpos(src,'if account is null then return denied')=0
 or strpos(src,'elsif req=''member-leaderboards''')=0 then raise exception 'Review master Passport access checks';end if;
 src:=replace(src,$comment$  -- Compose member-safe sections directly. Never invoke the signed-in player's
  -- private progress, Hold, daily records, reminders or legacy score feeds.$comment$,'  -- Keep the weekly table separate from the selected player chart.');
 execute replace(src,anchor,$new$  -- master-vs-chart-v1. Only project the selected player's VS chart.
  if nullif(btrim(uid),'') is not null then
   with inputs as materialized (
    select date_trunc('week',today::timestamp)::date mon
   ), snapshot as materialized (
    select mon,nova_evidence_private.passport_private_progress(k,mon,today) doc from inputs
   ), plans as (
    select mon wk,doc->'hold' plan,true live from snapshot where doc#>>'{hold,week}'=mon::text
    union all
    select mon-i*7,entry->'hold',false from snapshot cross join generate_series(1,6) i
    cross join lateral jsonb_array_elements(doc->'weeks') entry where entry->>'week'=(mon-i*7)::text
   ), charts as (
    select wk,live,jsonb_build_object('week',wk,'mode',plan->'mode','days',
     jsonb_agg(jsonb_build_object('day',d->'day','mode',d->'mode','min',d->'min','max',d->'max',
       'complete',d->'complete','score',d->'score') order by d->>'day')) chart
    from plans cross join lateral jsonb_array_elements(plan->'days') d
    group by wk,live,plan->'mode'
   )
   select jsonb_build_object('hold',(select chart from charts where live),
    'weeks',coalesce(jsonb_agg(jsonb_build_object('week',wk,'mode',chart->'mode','hold',chart)
      order by wk desc) filter(where not live),'[]'::jsonb)) into v from charts;
   perf:=perf||jsonb_build_object('progress',v);
  end if;
$new$||anchor);
end $patch$;
commit;
