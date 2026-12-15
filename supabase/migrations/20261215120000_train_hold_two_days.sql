-- One queue change at the second qualifying date in a single Hold week.
-- Refuse to replace an unreviewed version of this function.
begin;
do $check$
declare digest text;
begin
 select md5(prosrc) into strict digest from pg_proc where oid='nova_evidence_private.sync_train_hold(date)'::regprocedure;
 if digest not in ('219d40322f50832ad9e915caf30cedf8','dee14f4d528a5e57618fc798a02eb9d8') then
  raise exception 'The deployed sync_train_hold(date) has changed. Review it before replacing it.';
 end if;
end $check$;

create or replace function nova_evidence_private.sync_train_hold(w date)
returns void language plpgsql set search_path='' as $$
declare system_actor constant text:='train-rotation@system.invalid';
begin
 if w is null or w<date '2026-12-14' then return;end if;
 perform pg_advisory_xact_lock(161606,w-date '2026-12-14');
 -- Select the latest published reading BEFORE applying the cap. A correction
 -- can remove an overage or move the second qualifying day later in the week.
 with latest as (
  select distinct on (s.player_key,s.period_start)
   s.player_key,s.period_start,s.score
  from nova_evidence_private.published_scores s
  join nova_evidence_private.batches b on b.id=s.batch_id
  where s.metric='vs' and s.period_type='day' and s.alliance='NvSP' and s.server='1616'
    and s.period_start between w and w+3
    and exists(select from nova_evidence_private.duel_week_strategy where week=w and mode='hold')
    and (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1'))
  order by s.player_key,s.period_start,s.published_at desc,s.id desc
 ), eligible_days as (
  -- Latest has one reading per player/date. Only distinct, eligible days count.
  select player_key,period_start,score,
   row_number() over by_day as day_number,
   lag(period_start) over by_day as first_date,lag(score) over by_day as first_score
  from latest
  where score>14000000 and nova_evidence_private.score_in_service(player_key,period_start,'vs',score)
  window by_day as (partition by player_key order by period_start)
 ), second_over as (
  select * from eligible_days where day_number=2
 ), bookings as (
  select r->>'playerKey' k,min(w+(r->>'day')::int) booked
  from nova_evidence_private.train_weeks t cross join lateral jsonb_array_elements(t.published->'rows') r
  where t.week=w and r->>'slot'='2' and (r->>'day')::int between 1 and 6
   and coalesce(r->>'trainType','')<>'purchased' and coalesce(r->>'status','scheduled') in ('scheduled','completed','recorded')
  group by 1
 ), prior as (
  select * from nova_evidence_private.player_hr where rotation_hold->>'week'=w::text
 ), decisions as (
  select coalesce(f.player_key,h.player_key) k,coalesce(f.period_start,h.event_date) as incident_date,
   case when f.player_key is null then h.rotation_hold||'{"active":false}'::jsonb
   else jsonb_build_object('week',w,'date',f.period_start,'score',f.score,
          'firstDate',f.first_date,'firstScore',f.first_score,'active',true,'booked',b.booked) end decision
  from second_over f full join prior h using(player_key)
  left join bookings b on b.k=f.player_key
  where h.id is not null or exists(
   select from transfer_private.portal_records p cross join nova_evidence_private.train_settings cfg
   where cfg.id and p.kind='players' and p.key=f.player_key and nova_evidence_private.is_current_nvsp(p.payload)
    and not coalesce((cfg.leadership_overrides->>p.key)::boolean,p.payload->>'allianceRank'='R4'
      or nova_evidence_private.has_r3_plus(p.key,p.payload->>'allianceRank'),false)
  )
 ), changed as (
  insert into nova_evidence_private.player_hr as h
   (player_key,category,title,details,event_date,status,author_name,author_email,updated_by,rotation_hold)
  select k,'Performance',
   case when decision->>'active'='true' then 'VS Hold · OVER · Alliance Rotation' else 'VS Hold · Rotation penalty reversed' end,
   case when decision->>'active'='false' then
     format('Hold week of %s. The two-day rule is no longer met. No rotation penalty applies.',w)
    else format('Hold week of %s. VS exceeded 14,000,000 on two days (Mon–Thu). %s on %s and %s on %s. %s',w,
     to_char((decision->>'firstScore')::bigint,'FM999,999,999,999,999,999,990'),decision->>'firstDate',
     to_char((decision->>'score')::bigint,'FM999,999,999,999,999,999,990'),incident_date,
     case when decision->>'booked' is not null then format('Keep the regular 06:00 turn on %s. At the next regular turn, move to the back for one full rotation.',decision->>'booked')
      else 'Moved to the back of the regular 06:00 queue for one full rotation.' end)
   end,
   incident_date,'Resolved','Alliance Rotation',system_actor,system_actor,decision
  from decisions order by k
  on conflict(player_key,(rotation_hold->>'week')) where rotation_hold is not null do update
   set title=excluded.title,details=excluded.details,event_date=excluded.event_date,
       rotation_hold=excluded.rotation_hold,revision=h.revision+1,updated_at=now(),updated_by=system_actor
  where h.rotation_hold is distinct from excluded.rotation_hold
  returning player_key,id,rotation_hold
 )
 insert into nova_evidence_private.train_audit(week,author,operation,details)
 select w,system_actor,'vs-hold-rotation',rotation_hold||jsonb_build_object('playerKey',player_key,'leadershipRecord',id)
 from changed;
end $$;
revoke all on function nova_evidence_private.sync_train_hold(date) from public,anon,authenticated;

-- Re-evaluate previously flagged weeks. Preserve all manual notes, the audit
-- trail, published bookings, regular rides, VIPs, gifts and passenger history.
do $sync$
declare w date;
begin
 for w in
  select week from nova_evidence_private.duel_week_strategy where mode='hold' and week>=date '2026-12-14'
  union
  select (rotation_hold->>'week')::date from nova_evidence_private.player_hr
   where rotation_hold->>'active'='true'
  order by 1
 loop
  perform nova_evidence_private.sync_train_hold(w);
 end loop;
end $sync$;

commit;
