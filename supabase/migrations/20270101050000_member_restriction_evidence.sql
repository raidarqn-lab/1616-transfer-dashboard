begin;
set local lock_timeout='3s';
-- Only enrich an already verified, active automatic decision. Never infer
-- evidence for a manual decision or project a player's full score history.
create or replace function nova_evidence_private.member_incident(d nova_evidence_private.eligibility, as_of date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare details jsonb;
begin
 if d.automatic is not true or d.source_uid is null then return '{}';end if;
 if d.category in ('awards','rotation') then
  with matched as materialized (
   select v.*,case when v.reason='donations-under' then v.w else v.incident end score_day
   from nova_evidence_private.train_violations(as_of,d.player_key) v
   where v.k=d.player_key and v.uid=d.source_uid
    and ((d.category='awards' and v.award_id=d.id) or (d.category='rotation' and v.move_id=d.id))
  )
  select jsonb_agg(jsonb_build_object('date',m.incident,'week',m.w,'reason',m.reason,
    'strategy',case when m.reason<>'donations-under' then plan.mode end,'score',latest.score,
    'limit',case when m.reason='donations-under' then 35000
     else (plan.limits->plan.mode->(m.incident-m.w)->>(case when m.reason='vs-over' then 'max' else 'min' end))::numeric end)
    order by m.incident)
   into details from matched m
   left join nova_evidence_private.duel_week_strategy plan on plan.week=m.w
   cross join lateral (
    select s.score from nova_evidence_private.published_scores s
    join nova_evidence_private.batches b on b.id=s.batch_id
    where s.server='1616' and s.alliance='NvSP' and s.player_key=m.k and s.period_start=m.score_day
     and ((m.reason='donations-under' and s.metric='donations' and s.period_type='week')
       or (m.reason in ('vs-over','vs-under') and s.metric='vs' and s.period_type='day'))
     and (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1'))
    order by s.published_at desc,s.id desc limit 1
   ) latest;
  if details is not null then return jsonb_build_object('evidence',details);end if;
 elsif d.category in ('canyon','desert') then
  -- The originating event can differ from the restricted event when scope is both.
  with source as (
   select j from nova_evidence_private.pvp_workspace p cross join lateral jsonb_each(p.events) i(id,j)
   where p.alliance='NvSP' and j->>'date'=d.incident_on::text and j->>'mode' in ('desert','canyon')
    and overlay(overlay(md5(jsonb_build_array('storm',d.player_key,d.source_uid,d.category,i.id,
     d.incident_on,d.eligible_on,d.reason)::text) placing '4' from 13 for 1) placing 'a' from 17 for 1)::uuid=d.id
  )
  select jsonb_build_object('mode',j->>'mode','team',case when count(team)=1 then min(team) end,
    'role',case when count(team)=1 then min(slot) end)
   into details from source left join lateral (
    select team,slot from (values('A'),('B')) t(team) cross join (values('start'),('sub')) r(slot)
    where coalesce(j->'teamIds','["A","B"]'::jsonb) ? team and j#>array['teams',team,slot] ? d.source_uid
   ) roster on true group by j->>'mode';
  if details is not null then return jsonb_build_object('storm',details);end if;
 end if;
 return '{}';
end $$;
revoke all on function nova_evidence_private.member_incident(nova_evidence_private.eligibility,date)
 from public,anon,authenticated,service_role;

-- Preserve existing member session checks, master preview redaction and staff responses.
do $patch$
declare src text:=pg_get_functiondef('nova_evidence_private.eligibility_action(text,jsonb,text,text)'::regprocedure);
 anchor text:=$a$case when member or route='master-eligibility-read' then '{}'::jsonb else$a$;
begin
 if strpos(src,'nova_evidence_private.member_incident(')>0 then return;end if;
 if cardinality(string_to_array(src,anchor))<>2 or strpos(src,'k:=member_key;actor:=member_actor;')=0
 then raise exception 'Check eligibility routing before applying evidence';end if;
 execute replace(src,anchor,$a$case when member and route in ('member-eligibility-list','member-eligibility-review')
    and e.active and e.automatic and e.player_key=member_key and e.source_uid=uid
    then nova_evidence_private.member_incident(e.decision,today)
   when member or route='master-eligibility-read' then '{}'::jsonb else$a$);
end $patch$;
commit;
