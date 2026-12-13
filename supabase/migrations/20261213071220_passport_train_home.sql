-- Weekly member results, behind the same member/staff check as published scores.
-- w is the Monday AFTER the displayed week. Reuse the Awards Train totals so
-- weekly screenshots and daily uploads can never both count toward one score.
create or replace function nova_evidence_private.passport_results(w date)
returns jsonb language sql stable security invoker set search_path='' as $$
 with totals as (
  select s.player_key, p.payload->>'name' as name, s.vs, s.donations
  from nova_evidence_private.train_previous_scores(w) s
  join transfer_private.portal_records p on p.kind='players' and p.key=s.player_key
  where nullif(p.payload->>'name','') is not null
 ), ranked as (
  select t.name, m.metric, m.score, rank() over(partition by m.metric order by m.score desc) as place
  from totals t cross join lateral (values ('vs',t.vs),('donations',t.donations)) m(metric,score)
  where m.score>0
 ), boards as (
  select metric,jsonb_agg(jsonb_build_object('name',name,'rank',place,'score',score)
   order by place,name) as entries from ranked where place<=5 group by metric
 ), meteor as (
  select distinct on (player_key) label,place,score,round_no,event_day
  from nova_evidence_private.meteorite_results
  where event_day between w-7 and w-1 and board='player' and tag='NvSP' and server='1616'
   and player_key is not null and place between 1 and 100
  order by player_key,place,event_day desc,round_no
 )
 select jsonb_build_object('week',w-7,
  'vs',coalesce((select entries from boards where metric='vs'),'[]'::jsonb),
  'donations',coalesce((select entries from boards where metric='donations'),'[]'::jsonb),
  'meteorite',coalesce((select jsonb_agg(jsonb_build_object('rank',place,'name',label,'score',score,
   'round',round_no,'date',event_day) order by place,label) from meteor),'[]'::jsonb))
$$;
revoke all on function nova_evidence_private.passport_results(date) from public,anon,authenticated;

create or replace function nova_evidence_private.passport_weekly(today date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare w date:=today-(extract(isodow from today)::int-1); result jsonb;
begin
 result:=nova_evidence_private.passport_results(w);
 -- The first week of coverage can finish on Saturday without an older archive.
 -- Only fall forward on Sunday when both complete scoreboards are available.
 if today=w+6 and result->'vs'='[]' and result->'donations'='[]' and result->'meteorite'='[]' then
  declare latest jsonb:=nova_evidence_private.passport_results(w+7);
  begin
   if latest->'vs'<>'[]' and latest->'donations'<>'[]' then return latest; end if;
  end;
 end if;
 return result;
end $$;
revoke all on function nova_evidence_private.passport_weekly(date) from public,anon,authenticated;

-- Preserve the original RPC, ownership, permissions, legacy periods and authorization.
-- Leader handoffs forward staffEmail alone, so include their summary additively.
do $patch$
declare
 def text:=pg_get_functiondef('nova_evidence_private.nova_score_store_before_bonus(text,jsonb)'::regprocedure);
 guard text:=$g$if not member_ok then raise exception 'Access denied';end if;select jsonb_build_object('alliance','NvSP','periods',$g$;
 tail text:=$t$limit 160) periods;return coalesce(result,$t$;
 summary text:=$s$nova_evidence_private.passport_weekly(((now() at time zone 'America/Los_Angeles')+interval '5 hours')::date)$s$;
begin
 if position('nova_evidence_private.passport_weekly(' in def)>0 then return; end if;
 if position(guard in def)=0 or position(tail in def)=0 then raise exception 'Unexpected leaderboard definition'; end if;
 def:=replace(def,guard,replace(guard,'end if;select',format($f$end if;
  if args->>'view'='passport-home' then return jsonb_build_object('home',%s);end if;
  select$f$,summary)));
 def:=replace(def,tail,replace(tail,';return',format($f$;
  if args->>'staffEmail' is not null then result:=result||jsonb_build_object('home',%s);end if;
  return$f$,summary)));
 execute def;
end $patch$;
