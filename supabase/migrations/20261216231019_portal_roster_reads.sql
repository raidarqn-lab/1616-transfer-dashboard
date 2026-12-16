-- Match the absence recorder predicate exactly. In particular a merged player
-- and a member with a blank name cannot record an absence. Role checks stay live.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create index if not exists portal_absence_recorders_v1
 on transfer_private.portal_records (lower(payload->>'name'),key)
 where kind='players' and payload->>'server'='1616'
  and regexp_replace(lower(payload->>'alliance'),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire')
  and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null
  and nullif(trim(payload->>'name'),'') is not null;

-- The score roster permits additional servers and past participants.
create index if not exists portal_score_members_v1
 on transfer_private.portal_records (key) where kind='players'
 and regexp_replace(lower(coalesce(payload->>'alliance','')),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire');
create index if not exists portal_membership_history_v1
 on transfer_private.portal_records (key) where kind='players'
 and jsonb_typeof(payload->'membershipEvents')='array' and payload->'membershipEvents'<>'[]'::jsonb;

do $migration$
declare
 src text:=pg_get_functiondef('nova_evidence_private.nova_matching_store_before_hardsave(text,jsonb)'::regprocedure);
 needle text:=$old$from transfer_private.portal_records where kind='players' and coalesce(payload->>'deleted','false')<>'true'$old$;
begin
 if strpos(src,'portal_score_candidates_v1')>0 then return;end if;
 if array_length(string_to_array(src,needle),1)<>2 or strpos(src,'vs_departed_membership_v1')=0
  or strpos(src,'hub_reviewer(actor)')=0 or strpos(src,'player_week_summary')=0 then
  raise exception 'Weekly participant reader changed. Review the candidate set.';
 end if;
 -- A superset only. The existing reader still checks all membership, batch,
 -- server, week and search conditions before computing totals and paging.
 execute replace(src,needle,$new$
 from (
  select key,payload from transfer_private.portal_records
   where coalesce(args->>'alliance','')<>'NvSP' and kind='players'
  union all
  select player.key,player.payload from (
   select key from transfer_private.portal_records where kind='players'
    and regexp_replace(lower(coalesce(payload->>'alliance','')),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire')
   union
   select key from transfer_private.portal_records where args->>'duelView'='true' and kind='players'
    and jsonb_typeof(payload->'membershipEvents')='array' and payload->'membershipEvents'<>'[]'::jsonb
   union
   select m.player_key from nova_evidence_private.vs_membership_notes m
    where args->>'duelView'='true' and m.alliance='NvSP' and m.server=1616
     and m.week=date_trunc('week',coalesce(nullif(args->>'week','')::date,current_date))::date
   union
   select s.player_key from nova_evidence_private.published_scores s
    where args->>'duelView'='true' and s.metric='vs'
     and s.period_start between date_trunc('week',coalesce(nullif(args->>'week','')::date,current_date))::date
       and date_trunc('week',coalesce(nullif(args->>'week','')::date,current_date))::date+6
  ) candidates
  cross join lateral (
   select p.key,p.payload from transfer_private.portal_records p
    where p.kind='players' and p.key=candidates.key offset 0
  ) player where args->>'alliance'='NvSP'
 ) portal_records -- portal_score_candidates_v1
 where coalesce(payload->>'deleted','false')<>'true'$new$);
end $migration$;
commit;
