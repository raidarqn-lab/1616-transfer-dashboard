-- Report shares the leader-only ledger's filters, including the exact
-- [startMs, endMs) interval and the repeat-pair window before pagination.
-- Leave the normal paginated branch and the participant picker intact.
set local lock_timeout='3s';
do $migration$
declare
 src text:=pg_get_functiondef('nova_scout_private.read_war_logs(jsonb)'::regprocedure);
 field_ text;
 old_ text;
 new_ text;
begin
 -- Keep service grants, security invoker status, existing access checks and
 -- the single matched CTE. Refuse to patch an unexpected reader definition.
 for field_,old_,new_ in select * from (values
  ('request',$old$ if op not in ('','participants') or$old$,
   $new$ if (args?'report' and jsonb_typeof(args->'report')<>'boolean') or
    (args->'report'='true'::jsonb and op<>'') or
    op not in ('','participants') or$new$),
  ('page size',$old$ skip_:=coalesce((args->>'offset')::int,0);$old$,
   $new$ skip_:=coalesce((args->>'offset')::int,0);
 if args->'report'='true'::jsonb then
  maxrows:=null; -- LIMIT NULL gives all matching events in the same snapshot.
  skip_:=0;
 end if;$new$),
  ('origin lookups',$old$'defenderKey',w.defender_key,$old$,
   $new$'defenderKey',w.defender_key)
    ||case when $7::int is null then '{}'::jsonb else jsonb_build_object($new$),
  ('origin close',$old$w.params->>3,w.params->>2,w."time") end)$old$,
   $new$w.params->>3,w.params->>2,w."time") end) end$new$),
  ('response',$old$'logs',page_,'total',total_,'hasMore',skip_+maxrows<total_$old$,
   $new$case when maxrows is null then 'report' else 'logs' end,page_,
      'total',total_,'hasMore',maxrows is not null and skip_+maxrows<total_$new$)
 ) patches(name,old_value,new_value) loop
  if cardinality(string_to_array(src,old_))<>2 then
   raise exception 'Unexpected War log reader at %',field_;
  end if;
  src:=replace(src,old_,new_);
 end loop;
 execute src;
end $migration$;
