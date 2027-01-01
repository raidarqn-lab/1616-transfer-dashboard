-- Keep existing VS decisions and revision checks. Weekly donations use separate
-- state, with no effect on train holds, automatic absences, AVR or raw points.
begin;
set local lock_timeout='2s';
do $guard$
begin
 if not exists(select from pg_proc where oid='nova_evidence_private.vs_train_protection_store(text,jsonb)'::regprocedure
  and not prosecdef and md5(replace(prosrc,chr(13),''))='a885af3c95b563c5d7c18c03ad4a11d6') then
  raise exception 'Review current VS protection rules before applying score excuses';
 end if;
end $guard$;
create table nova_evidence_private.donation_excuses(
 player_key text not null, week date not null check(extract(isodow from week)=1),
 protected boolean not null, revision bigint not null, primary key(week,player_key)
);
alter table nova_evidence_private.donation_excuses enable row level security;
revoke all on nova_evidence_private.donation_excuses from public,anon,authenticated;

CREATE OR REPLACE FUNCTION nova_evidence_private.vs_train_protection_store(action text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 donations boolean:=coalesce(args->>'metric','vs')='donations';
 reason_ text:=btrim(args->>'reason', E' \t\r\n\f' || chr(11) || U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\200B\2028\2029\202F\205F\3000\FEFF');
 actor text:=lower(args->>'staffEmail'); w date:=(args->>'week')::date;
 d date; k text; enable_ boolean; points numeric; rev bigint; leader_name text; result jsonb;
 today date:=(now() at time zone 'Etc/GMT+2')::date;
begin
 if not exists(select from nova_evidence_private.hub_staff where email=actor and status='active'
   and (role='master' or (role='r4' and alliances ? 'NvSP'))) then
  if action='hub-content-list' and args->>'report'='player-notes' then return '{}'::jsonb;end if;
  raise exception 'Access denied';
 end if;
 -- Profile history is all weeks for exactly one player. Never expose login IDs
 -- or mix leadership notes into the regular member or train history responses.
 if action='hub-content-list' and args->>'report'='player-notes' then
  k:=nullif(args->>'playerKey','');
  if k is null then raise exception 'Choose a player';end if;
  select coalesce(jsonb_agg(jsonb_build_object('date',details->>'date','protected',details->'protected',
   'leader',details->>'leader','score',details->'score','at',created_at) order by created_at desc,id desc),'[]')
  into result from nova_evidence_private.train_audit
  where operation='vs-day-protection' and details->>'playerKey'=k;
  return jsonb_build_object('playerKey',k,'notes',result);
 end if;
 if w is null or extract(isodow from w)<>1 then raise exception 'Choose a valid VS week';end if;
 if coalesce(args->>'metric','vs') not in ('vs','donations') then raise exception 'Unknown metric';end if;
 if action='hub-content-save' then
  d:=(args->>'date')::date; k:=nullif(args->>'playerKey','');
  if d is null or d not between w and least(case when donations then w else w+5 end,today) or k is null
   or jsonb_typeof(args->'protected') is distinct from 'boolean' then raise exception 'Choose a recorded score';end if;
  enable_:=(args->>'protected')::boolean;
  if enable_ and (jsonb_typeof(args->'reason') is distinct from 'string' or length(reason_) not between 1 and 200) then
   raise exception 'Enter a reason (1–200 characters)';
  end if;
  perform pg_advisory_xact_lock(case when donations then 161607 else 161606 end,w-date '2026-12-14');
  if donations then
   select revision into rev from nova_evidence_private.donation_excuses where week=w and player_key=k;
  else
   select revision into rev from nova_evidence_private.vs_train_protection where game_day=d and player_key=k;
  end if;
  if (args->>'revision')::bigint is distinct from coalesce(rev,0) then raise exception 'Reload to see the latest protection';end if;
  if enable_ and donations then
   select s.score into points from nova_evidence_private.published_scores s
    join nova_evidence_private.batches b on b.id=s.batch_id
    where s.player_key=k and s.metric='donations' and s.period_type='week' and s.period_start=w
     and s.alliance='NvSP' and s.server='1616'
     and (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1'))
    order by s.published_at desc,s.id desc limit 1;
   if points is null or points<0 or points>=35000 or points is distinct from (args->>'score')::numeric
    or nova_evidence_private.score_in_service(k,w,'donations',points) is not true then
    raise exception 'Reload Donations and choose an eligible score';
   end if;
  elsif enable_ then
   select s.score into points from nova_evidence_private.published_scores s
    join nova_evidence_private.batches b on b.id=s.batch_id
    where s.player_key=k and s.metric='vs' and s.period_type='day' and s.period_start=d
     and s.alliance='NvSP' and s.server='1616'
     and (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1'))
    order by s.published_at desc,s.id desc limit 1;
   -- A provisional rescue is valid only for today's own, still-unpublished
   -- score. Resolve one active roster UID here and use the same trusted
   -- snapshot as the VS screen. Never write a provisional score as a final.
   if args->'live'='true'::jsonb then
    if d<>today or points is not null then
     raise exception 'Reload VS and choose an eligible score';
    end if;
    select (nova_evidence_private.vs_sync_status(args)
            #>> array['scoutLive','day','scores',o.uid])::numeric into points
     from nova_evidence_private.owner_directory o
     join transfer_private.portal_records p on p.kind='players' and p.key=o.key
     where o.key=k and nova_evidence_private.is_current_nvsp(p.payload);
   end if;
   if points is null or points<0 or points is distinct from (args->>'score')::numeric
    or not nova_evidence_private.score_in_service(k,d,'vs',points)
    -- duel-limits-v1
 -- conserve-train-v1
    or not (points<coalesce((select (limits->mode->(d-w)->>'min')::numeric
      from nova_evidence_private.duel_week_strategy where week=w),7200000)
     or (w>=date '2026-12-14' and exists(select from nova_evidence_private.duel_week_strategy
       where week=w and mode in ('hold','conserve') and points>(limits->mode->(d-w)->>'max')::numeric))) then
    raise exception 'Reload VS and choose an eligible score';
   end if;
  elsif rev is null then raise exception 'No protection to remove';end if;
  if donations then
   insert into nova_evidence_private.donation_excuses as guard (player_key,week,protected,revision)
    values(k,w,enable_,coalesce(rev,0)+1)
    on conflict(week,player_key) do update set protected=excluded.protected,revision=excluded.revision
    where guard.protected<>excluded.protected;
  else
   insert into nova_evidence_private.vs_train_protection as guard values(k,d,enable_,coalesce(rev,0)+1)
   on conflict(game_day,player_key) do update set protected=excluded.protected,revision=excluded.revision
   where guard.protected<>excluded.protected;
  end if;
  if found then
   leader_name:=nova_evidence_private.avr_author(actor);
   if leader_name='Leadership' then leader_name:='#'||left(md5(actor),8);end if;
   -- Private note only. Keep free text out of train audit, scores and member reads.
   insert into nova_evidence_private.player_hr
    (player_key,category,title,details,event_date,status,author_name,author_email,updated_by)
    values(k,'Performance',
     (case when donations then 'Weekly donations' else 'VS' end) ||
     (case when enable_ then ' excused' else ' excuse removed' end),
     case when enable_ then reason_ else 'Leadership removed the excuse.' end,
     d,'Resolved',leader_name,actor,actor);
   if not donations then
   insert into nova_evidence_private.train_audit(week,author,operation,details)
    values(w,actor,'vs-day-protection',jsonb_build_object('playerKey',k,'date',d,'protected',enable_,
     'leader',leader_name,'score',points,'revision',coalesce(rev,0)+1)
     ||case when enable_ and args->'live'='true'::jsonb then '{"live":true}'::jsonb else '{}'::jsonb end);
   perform nova_evidence_private.sync_train_hold(w);
   end if;
  end if;
 elsif action<>'hub-content-list' then raise exception 'Unknown protection action';end if;
 if donations then
  select coalesce(jsonb_agg(jsonb_build_object('playerKey',player_key,'date',week,'protected',protected,'revision',revision)),'[]')
   into result from nova_evidence_private.donation_excuses where week=w;
  return jsonb_build_object('days',result,'today',today);
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('playerKey',player_key,'date',game_day,'protected',protected,'revision',revision)),'[]')
 into result from nova_evidence_private.vs_train_protection where game_day between w and w+5;
 return jsonb_build_object('days',result,'today',today,'hold',(
  select rotation_hold||jsonb_build_object('playerKey',player_key)
  from nova_evidence_private.player_hr where player_key=k and rotation_hold->>'week'=w::text
   and rotation_hold->>'active'='true'));
end $function$
;

commit;
