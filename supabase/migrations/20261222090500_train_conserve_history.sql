-- Extend only the authorized scheduler response. The signed-in member path
-- and publication checks remain unchanged. Reapply safely on retries.
begin;
set local lock_timeout='3s';
do $migration$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 anchor text:=$a$return jsonb_build_object('revision',coalesce(rec.revision,0),'draft'$a$;
 start_at integer:=strpos(src,anchor);
 expr text;
begin
 if strpos(src,'-- conserve-history-v1')>0 then return;end if;
 if strpos(src,'-- conserve-train-v1')=0 or start_at=0 or
    strpos(substr(src,start_at+1),anchor)>0 then
  raise exception 'Review train-load before adding Save Week history';
 end if;
 expr:=split_part(substr(src,start_at+length('return ')),';',1);
 if strpos(expr,$a$'previousVsPlan',$a$)=0 or strpos(expr,$a$'players',roster$a$)=0 then
  raise exception 'Expected authorized train-load roster';
 end if;
 execute replace(src,'return '||expr||';',$patch$
  -- conserve-history-v1
  declare
   schedule jsonb:=$patch$||expr||$patch$;
   saved_plan jsonb;
   saved_monday date;
   enriched jsonb;
  begin
   if schedule#>>'{previousVsPlan,mode}' is distinct from 'conserve' then return schedule;end if;
   -- One common earlier plan for everyone. Never substitute a different
   -- week for a member whose evidence is missing or incomplete.
   select s.week,jsonb_build_object('week',s.week,'limits',s.limits)
   into saved_monday,saved_plan
   from nova_evidence_private.duel_week_strategy s
   where s.mode='hold' and s.week<w-7 order by s.week desc limit 1;
   if saved_monday is not null then
    -- Reuse the scheduler's approved-batch filter and duplicate resolution
    -- once for this week. Return only current roster members, in roster order.
    with history_days as materialized (
     select player_key,vs_days from nova_evidence_private.train_previous_scores(saved_monday+7)
    )
    select coalesce(jsonb_agg(r.item||jsonb_build_object('lastSaveDays',h.vs_days)
       order by r.pos),'[]'::jsonb) into enriched
    from jsonb_array_elements(schedule->'players') with ordinality r(item,pos)
    left join history_days h on h.player_key=r.item->>'key';
    schedule:=jsonb_set(schedule,'{players}',enriched);
   end if;
   return schedule||jsonb_build_object('lastSaveWeek',saved_plan);
  end;
 $patch$);
end $migration$;
commit;
