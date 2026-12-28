-- Extend the staff-only planner without modifying any booking or member response.
-- Existing weekday cooldown, VIP, ownership, gift and 06:00 rules stay independent.
do $train$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 part text[];
begin
 if strpos(src,'-- one-weekly-award-v1')>0 then return;end if;
 foreach part slice 1 in array array[
  array[$old$'history',hist$old$,
        $new$'history',hist,'adjacentAwards',(
    select coalesce(jsonb_agg(jsonb_build_object(
      'week',tw.week,'day',(entry->>'day')::int,'playerKey',entry->>'playerKey','published',v.is_public
    ) order by tw.week,v.is_public,(entry->>'day')::int),'[]'::jsonb)
    from nova_evidence_private.train_weeks tw
    cross join lateral (values (tw.draft,false),(tw.published,true)) v(doc,is_public)
    cross join lateral jsonb_array_elements(v.doc->'rows') entry
    where tw.week in (w-7,w+7) and coalesce((entry->>'slot')::int,1)=1
     and nullif(entry->>'playerKey','') is not null)$new$],
  array[$old$used:=array_append(used,(case when day_idx>=5 then 'weekend:' else 'weekday:' end)||k);$old$,
        $new$-- one-weekly-award-v1
    -- Rows are validated in fixed day order. Retain only exact published pairs
    -- so unrelated edits to legacy weeks cannot move either half of a double.
    if day_idx>=5 and ('weekday:'||k)=any(used) and not exists(
      select from generate_series(0,4) wd
      where d->'rows'->(wd*2)->>'playerKey'=k
        and rec.published->'rows'->(wd*2)->>'playerKey'=k
        and rec.published->'rows'->idx->>'playerKey'=k
    ) then raise exception 'A player can only conduct one Awards train per week';end if;
    used:=array_append(used,(case when day_idx>=5 then 'weekend:' else 'weekday:' end)||k);$new$]
 ] loop
  if array_length(string_to_array(src,part[1]),1)<>2 then
   raise exception 'Review train store before applying the weekly Awards limit: %',part[1];
  end if;
  src:=replace(src,part[1],part[2]);
 end loop;
 execute src;
end $train$;
