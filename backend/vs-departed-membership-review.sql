begin;
-- Weekly participation and current alliance membership are different facts.
do $migration$
declare definition text;needle text:=$needle$or (args->>'duelView'='true' and (exists ($needle$;
begin
 definition:=pg_get_functiondef('nova_evidence_private.nova_matching_store_before_hardsave(text,jsonb)'::regprocedure);
 if position('vs_departed_membership_v1' in definition)=0 then
  if position(needle in definition)=0 then raise exception 'Unexpected weekly participant query';end if;
  definition:=replace(definition,needle,$replacement$or (args->>'duelView'='true' and (
   -- vs_departed_membership_v1: preserve this week's observed movers without inventing a score.
   exists(select 1 from nova_evidence_private.vs_membership_notes move
    where move.player_key=portal_records.key and move.alliance='NvSP' and move.server=1616
     and move.week=date_trunc('week',coalesce(nullif(args->>'week','')::date,current_date))::date)
   or exists ($replacement$);
  execute definition;
 end if;
end $migration$;
do $migration$
declare definition text;needle text:=$needle$if not exists(select 1 from nova_evidence_private.published_scores$needle$;
begin
 definition:=pg_get_functiondef('nova_evidence_private.vs_membership_store(text,jsonb)'::regprocedure);
 if position('vs_existing_move_review_v1' in definition)=0 then
  if position(needle in definition)=0 then raise exception 'Unexpected movement review guard';end if;
  definition:=replace(definition,needle,$replacement$-- vs_existing_move_review_v1: an already-authorized weekly record stays reviewable after a membership update.
   if not exists(select 1 from nova_evidence_private.vs_membership_notes move where move.week=w and move.alliance=team and move.server=sv and move.uid=uid_ and move.player_key=k)
    and not exists(select 1 from nova_evidence_private.published_scores$replacement$);
  execute definition;
 end if;
end $migration$;
-- A departure can predate the selected week; its label then applies to every day.
do $migration$
declare definition text;needle text:='effective is null or effective<w or effective>w+6';
begin
 definition:=pg_get_functiondef('nova_evidence_private.vs_membership_store(text,jsonb)'::regprocedure);
 if position(needle in definition)>0 then
  definition:=replace(definition,needle,'effective is null or effective>w+6');
  definition:=replace(definition,'Enter the alliance and a move date within this week','Enter the alliance and a move date on or before the end of this week');
  execute definition;
 end if;
end $migration$;
commit;
