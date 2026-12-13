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
  -- Keep the historical best-finish field for older Passport clients. Only
  -- expose display fields in the additional round-by-round breakdown.
  select row_number() over(partition by player_key order by place,event_day desc,round_no) as finish,
   place,label,round_no,event_day,
   jsonb_build_object('rank',place,'name',label,'score',score,'round',round_no,'date',event_day) as entry
  from nova_evidence_private.meteorite_results
  where event_day between w-7 and w-1 and board='player' and tag='NvSP' and server='1616'
   and player_key is not null and place between 1 and 100
   and round_no in (1,2)
 )
 select jsonb_build_object('week',w-7,
  'vs',coalesce((select entries from boards where metric='vs'),'[]'::jsonb),
  'donations',coalesce((select entries from boards where metric='donations'),'[]'::jsonb),
  'meteorite',coalesce((select jsonb_agg(entry order by place,label) from meteor where finish=1),'[]'::jsonb),
  'meteoriteRounds',coalesce((select jsonb_agg(entry order by round_no,event_day desc,place,label) from meteor),'[]'::jsonb))
$$;
revoke all on function nova_evidence_private.passport_results(date) from public,anon,authenticated;
