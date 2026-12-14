-- Staff-only, one system record per player / Hold week. Human-authored records
-- have no rotation_hold metadata and are never selected for reconciliation.
alter table nova_evidence_private.player_hr add column if not exists rotation_hold jsonb;
create unique index if not exists player_hr_rotation_hold_week
 on nova_evidence_private.player_hr(player_key,(rotation_hold->>'week')) where rotation_hold is not null;

create or replace function nova_evidence_private.sync_train_hold(w date)
returns void language plpgsql set search_path='' as $$
declare system_actor constant text:='train-rotation@system.invalid';
begin
 if w is null or w<date '2026-12-14' then return;end if;
 perform pg_advisory_xact_lock(161606,w-date '2026-12-14');
 -- Select the latest published reading BEFORE applying the cap. A correction
 -- can remove an overage or move the first qualifying day later in the week.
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
 ), first_over as (
  select distinct on (player_key) * from latest where score>14000000
   and nova_evidence_private.score_in_service(player_key,period_start,'vs',score)
  order by player_key,period_start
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
   else jsonb_build_object('week',w,'date',f.period_start,'score',f.score,'active',true,'booked',b.booked) end decision
  from first_over f full join prior h using(player_key)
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
   format('Hold week of %s. %s VS points on %s exceeded the 14,000,000 daily cap (Mon–Thu). %s',w,
    to_char((decision->>'score')::bigint,'FM999,999,999,999,999,999,990'),incident_date,
    case when decision->>'active'='false' then 'Score or strategy corrected. No rotation penalty applies for this week.'
     when decision->>'booked' is not null then format('Keep the regular 06:00 turn on %s. At the next regular turn, skip once and move to the back for a full rotation.',decision->>'booked')
     else 'Moved to the back of the regular 06:00 queue for one full rotation.' end),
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

-- Reconcile once per affected week per score statement. Cover bulk imports,
-- rejections, day/key corrections, strategy changes and attendance corrections.
create or replace function nova_evidence_private.sync_train_hold_changes()
returns trigger language plpgsql security definer set search_path='' as $$
declare weeks date[]:='{}';w date;
begin
 if tg_table_name='published_scores' then
  if tg_op<>'DELETE' then
   weeks:=array(select distinct date_trunc('week',period_start::timestamp)::date from new_scores
    where metric='vs' and period_type='day' and period_start>=date '2026-12-14' and extract(isodow from period_start)<=4);
  end if;
  if tg_op<>'INSERT' then
   weeks:=weeks||array(select distinct date_trunc('week',period_start::timestamp)::date from old_scores
    where metric='vs' and period_type='day' and period_start>=date '2026-12-14' and extract(isodow from period_start)<=4);
  end if;
 elsif tg_table_name='batches' then
  if new.state is not distinct from old.state and new.notes->>'autoScoreSync' is not distinct from old.notes->>'autoScoreSync' then return null;end if;
  weeks:=array(select distinct date_trunc('week',period_start::timestamp)::date from nova_evidence_private.published_scores
   where batch_id=new.id and metric='vs' and period_type='day' and period_start>=date '2026-12-14');
 else
  if tg_op<>'INSERT' then weeks:=array_append(weeks,old.week);end if;
  if tg_op<>'DELETE' then weeks:=array_append(weeks,new.week);end if;
 end if;
 for w in select distinct unnest(weeks) order by 1 loop
  perform nova_evidence_private.sync_train_hold(w);
 end loop;
 return null;
end $$;

create or replace trigger train_hold_insert after insert on nova_evidence_private.published_scores
 referencing new table as new_scores for each statement execute function nova_evidence_private.sync_train_hold_changes();
create or replace trigger train_hold_update after update on nova_evidence_private.published_scores
 referencing old table as old_scores new table as new_scores for each statement execute function nova_evidence_private.sync_train_hold_changes();
create or replace trigger train_hold_delete after delete on nova_evidence_private.published_scores
 referencing old table as old_scores for each statement execute function nova_evidence_private.sync_train_hold_changes();
create or replace trigger train_hold_batch after update of state,notes on nova_evidence_private.batches
 for each row execute function nova_evidence_private.sync_train_hold_changes();
create or replace trigger train_hold_strategy after insert or update of week,mode or delete on nova_evidence_private.duel_week_strategy
 for each row execute function nova_evidence_private.sync_train_hold_changes();
create or replace trigger train_hold_booking after insert or update of published or delete on nova_evidence_private.train_weeks
 for each row execute function nova_evidence_private.sync_train_hold_changes();

create or replace function nova_evidence_private.train_hold_over(as_of date)
returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(rotation_hold||jsonb_build_object('playerKey',player_key) order by event_date,player_key),'[]'::jsonb)
 from nova_evidence_private.player_hr
 where rotation_hold is not null and rotation_hold->>'active'='true' and event_date<=as_of
$$;
revoke all on function nova_evidence_private.train_hold_over(date),nova_evidence_private.sync_train_hold(date),
 nova_evidence_private.sync_train_hold_changes() from public,anon,authenticated;

do $init$
declare w date;
begin
 for w in select week from nova_evidence_private.duel_week_strategy where week>=date '2026-12-14' and mode='hold' order by week loop
  perform nova_evidence_private.sync_train_hold(w);
 end loop;
end $init$;

-- Extend only the existing staff train-load response. Keep member schedules private
-- from the score details and leave all booking, attendance and publishing paths intact.
do $train$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 anchor text:=$old$'rotationOrder',$old$;
begin
 if strpos(src,'''holdOver''')>0 then return;end if;
 if array_length(string_to_array(src,anchor),1)<>2 then
  raise exception 'Review the staff rotation response before adding Hold events';
 end if;
 execute replace(src,anchor,$new$'holdOver',nova_evidence_private.train_hold_over(least(today,w+6)),'rotationOrder',$new$);
end $train$;
