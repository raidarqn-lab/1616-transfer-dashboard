-- Only the service dispatcher accepts identity from a verified session.
-- Nothing is copied into shared roster, score, or train publications.
begin;
set local lock_timeout='3s';
create table if not exists nova_evidence_private.eligibility (
 id uuid primary key default gen_random_uuid(),
 player_key text not null, source_uid text, automatic boolean not null default false,
 version integer not null default 1,
 category text not null check(category in ('canyon','desert','rotation','awards')),
 award text check(award in ('top-vs','all')),
 reason text not null check(reason in ('no-show','repeated-withdrawal','late-withdrawal','missed-signup','vs-strategy','vs-over','vs-under','donations-under','performance','attendance','leadership')),
 incident_on date, eligible_on date not null,
 starts_on date check(starts_on<eligible_on),
 queue_position integer check(queue_position between 1 and 999),
 note text check(length(note)<=500),
 recorded_by text not null, recorded_at timestamptz not null default clock_timestamp(),
 revoked_at timestamptz,
 review_status text check(review_status in ('pending','upheld','revoked')),
 review_message text check(length(review_message)<=500), requested_at timestamptz, resolved_at timestamptz, resolved_by text,
 check((category='awards')=(award is not null)),
 check(category='rotation' or queue_position is null)
);
create index if not exists eligibility_member on nova_evidence_private.eligibility(player_key,eligible_on desc);
create index if not exists eligibility_inbox on nova_evidence_private.eligibility(requested_at) where review_status='pending';
create table if not exists nova_evidence_private.eligibility_audit (
 decision uuid not null, version integer not null, actor text not null, operation text not null,
 recorded_at timestamptz not null default clock_timestamp(), snapshot jsonb not null,
 primary key(decision,version)
);
alter table nova_evidence_private.eligibility enable row level security;
alter table nova_evidence_private.eligibility_audit enable row level security;
revoke all on nova_evidence_private.eligibility,nova_evidence_private.eligibility_audit from public,anon,authenticated,service_role;

-- The same roster gate as AVR, including alliance admins with a current
-- Sapphire R4/R5 identity. A staff role or an alliance name alone is insufficient.
create or replace function nova_evidence_private.eligibility_leader(actor text)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from nova_evidence_private.hub_staff h
  join nova_evidence_private.admin_identities i using(email)
  join transfer_private.portal_records p on p.kind='players' and p.key=i.player_key
  where h.email=lower(actor) and h.status='active'
   and (h.role='master' or (h.role in ('r4','alliance_admin') and h.alliances @> '["NvSP"]'::jsonb))
   and nova_evidence_private.is_current_nvsp(p.payload) and p.payload->>'allianceRank' in ('R4','R5'))
$$;

-- Read the same day-based rules as stormSchedule/bansFor in hub-overview-data.
-- A missing or ambiguous UID, unresolved schedule, or event-count suspension
-- cannot establish an exact date. Never use names to bridge those gaps.
create or replace function nova_evidence_private.eligibility_storms(k text,today date)
returns setof nova_evidence_private.eligibility language plpgsql stable security invoker set search_path='' as $$
declare
 uid text; events jsonb; rules jsonb; player jsonb; e record; game text; why text;
 days integer; warning_days integer; warned_until date; active jsonb:='{}'; identity_hash text;
 d nova_evidence_private.eligibility;
begin
 select nullif(p.payload->>'sourceUid','') into uid from transfer_private.portal_records p
 where p.kind='players' and p.key=k and nova_evidence_private.is_current_nvsp(p.payload)
  and not exists(select from transfer_private.portal_records q where q.kind='players' and q.key<>k
    and q.payload->>'sourceUid'=p.payload->>'sourceUid' and coalesce(q.payload->>'deleted','false')<>'true'
    and coalesce(q.payload->>'status','')<>'deleted' and nullif(q.payload->>'mergedInto','') is null);
 if uid is null then return;end if;
 select w.players->uid,w.events,coalesce(w.settings->'fairness','{}') into player,events,rules
 from nova_evidence_private.pvp_workspace w where w.alliance='NvSP';
 if jsonb_typeof(player) is distinct from 'object' or player->>'demo'='true' or player->>'inAlliance'='false'
  or coalesce(rules->>'banUnit','0')<>'0' or coalesce(rules->>'banScope','0') not in ('0','1')
  or coalesce(rules->>'warnEscalate','1') not in ('0','1')
  or coalesce(rules->>'banDays','14')!~'^[0-9]{1,4}$'
  or coalesce(rules->>'warnDays','60')!~'^[0-9]{1,4}$' then return;end if;
 days:=coalesce((rules->>'banDays')::integer,14);
 warning_days:=coalesce((rules->>'warnDays')::integer,60);
 for e in
  with candidates as materialized (
   select id,j,j->>'mode' mode,(j->>'date')::date dt,coalesce(j->'teamIds','["A","B"]') teams
   from jsonb_each(events) item(id,j) where j->>'mode' in ('canyon','desert')
    and coalesce(j->>'excluded','false')='false' and j->>'date'<today::text
    and j->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  ), slots as (
   select id,count(*) over(partition by mode,dt,team,j->'times'->>team) copies
   from candidates cross join lateral jsonb_array_elements_text(teams) t(team)
  )
  select * from candidates c where j->>'status' in ('done','results')
    and jsonb_typeof(j->'times')='object' and jsonb_typeof(j->'registrations')='object'
    and jsonb_typeof(j->'teams')='object' and jsonb_array_length(teams)>0
    and not exists(select from slots s where s.id=c.id and s.copies>1)
    and (j->'noShows' ? uid or j#>>array['absences',uid,'kind']='withdrew')
   order by dt,id
 loop
  if e.j->'noShows' ? uid then why:='no-show';
  elsif exists(select from jsonb_array_elements_text(e.teams) t(team)
    where e.j#>array['teams',team,'start'] ? uid or e.j#>array['teams',team,'sub'] ? uid) then
   if coalesce(rules->>'warnEscalate','1')='1' and warned_until>e.dt then
    why:='repeated-withdrawal'; warned_until:=null;
   else warned_until:=e.dt+warning_days;continue;end if;
  else continue;end if;
  if e.dt+days<=today then continue;end if;
  foreach game in array array['canyon','desert'] loop
   if rules->>'banScope'='1' and e.mode<>game then continue;end if;
   -- Stable opaque reference, not an authorization token. Recheck origin,
   -- current player identity and scope on every review or leadership action.
   identity_hash:=md5(jsonb_build_array('storm',k,uid,game,e.id,e.dt,e.dt+days,why)::text);
   d.id:=overlay(overlay(identity_hash placing '4' from 13 for 1) placing 'a' from 17 for 1)::uuid;
   d.version:=1; d.player_key:=k; d.source_uid:=uid; d.automatic:=true;
   d.category:=game; d.incident_on:=e.dt; d.eligible_on:=e.dt+days;
   d.recorded_by:='Storm planner'; d.reason:=why;
   active:=jsonb_set(active,array[game],to_jsonb(d));
  end loop;
 end loop;
 return query select r.* from jsonb_each(active) x
  cross join lateral jsonb_populate_record(null::nova_evidence_private.eligibility,x.value) r;
exception when datetime_field_overflow or invalid_datetime_format or invalid_parameter_value then return;
end $$;

-- A later migration supplies the train projection. Keep a replay of this
-- migration from replacing an already-installed implementation.
do $install$
begin
 if to_regprocedure('nova_evidence_private.eligibility_trains(text,date)') is null then
  execute $stub$create function nova_evidence_private.eligibility_trains(k text,today date)
   returns setof nova_evidence_private.eligibility language sql stable security invoker set search_path='' as
   'select * from nova_evidence_private.eligibility where false'$stub$;
 end if;
end $install$;

create or replace function nova_evidence_private.eligibility_derived(k text,today date)
returns setof nova_evidence_private.eligibility language sql stable security invoker set search_path='' as $$
 select * from nova_evidence_private.eligibility_storms(k,today)
 union all select * from nova_evidence_private.eligibility_trains(k,today)
$$;
revoke all on function nova_evidence_private.eligibility_leader(text),
 nova_evidence_private.eligibility_storms(text,date),nova_evidence_private.eligibility_trains(text,date),
 nova_evidence_private.eligibility_derived(text,date) from public,anon,authenticated,service_role;

-- The member projection is an allowlist. Private notes, attribution, review
-- text, roster keys, scores and evidence never enter this object.
create or replace function nova_evidence_private.eligibility_view(d nova_evidence_private.eligibility)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',d.id,'version',d.version,'category',d.category,'award',d.award,
  'incidentOn',case when d.category in ('canyon','desert') and d.reason not in ('vs-strategy','vs-over','vs-under','performance','donations-under') then d.incident_on end,'eligibleOn',nullif(d.eligible_on,'infinity'::date),
  'reviewStatus',d.review_status)
$$;

create or replace function nova_evidence_private.eligibility_action(route text,args jsonb,member_key text,member_actor text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 member boolean:=route in ('member-eligibility-list','member-eligibility-review');
 op text:=case when member then substr(route,8) else args->>'operation' end;
 inbox boolean:=op in ('eligibility-queue','eligibility-resolve');
 actor text:=lower(args->>'staffEmail'); k text;
 today date:=(clock_timestamp() at time zone 'Etc/GMT+2')::date;
 d nova_evidence_private.eligibility; items jsonb; uid text;
 sources nova_evidence_private.eligibility[];
 cat text:=args->>'category'; subtype text:=nullif(args->>'award','');
 why text:=args->>'reason'; until_day date; incident date; pos integer;
 denied constant jsonb:='{"allowed":false}'; invalid constant jsonb:='{"error":"invalid_eligibility"}';
 stale constant jsonb:='{"conflict":true}';
begin
 if member then
  k:=member_key;actor:=member_actor;
  if actor is null or k is null then return denied;end if;
  if actor like 'member:%' then
   if not exists(select from nova_evidence_private.member_links where account_id=substr(actor,8)::uuid
     and player_key=k and active) then return denied;end if;
  elsif actor not like 'leader:%' or not exists(select from nova_evidence_private.admin_identities
    where email=substr(actor,8) and player_key=k) then return denied;
  end if;
 else
  if nova_evidence_private.eligibility_leader(actor) is not true then return denied;end if;
  k:=args->>'playerKey';
 end if;
 if op<>'eligibility-queue' then
  select nullif(payload->>'sourceUid','') into uid from transfer_private.portal_records where kind='players' and key=k
    and nova_evidence_private.is_current_nvsp(payload);
  if not found then return denied;end if;
 end if;
 if op not in ('eligibility-list','eligibility-queue') then
  -- Serialize only this player's decisions, including concurrent new entries.
  perform pg_advisory_xact_lock(hashtextextended('eligibility:'||k,0));
  perform from transfer_private.portal_records where kind='players' and key=k
   and nova_evidence_private.is_current_nvsp(payload)
   and nullif(payload->>'sourceUid','') is not distinct from uid for share;
  if not found then return denied;end if;
  if member and actor like 'member:%' then
   perform from nova_evidence_private.member_links where account_id=substr(actor,8)::uuid
    and player_key=k and active for share;
   if not found then return denied;end if;
  elsif member then
   perform from nova_evidence_private.admin_identities where email=substr(actor,8) and player_key=k for share;
   if not found then return denied;end if;
  elsif nova_evidence_private.eligibility_leader(actor) is not true then return denied;
  end if;
  today:=(clock_timestamp() at time zone 'Etc/GMT+2')::date;
  if not inbox then sources:=array(select nova_evidence_private.eligibility_derived(k,today));end if;
  if op<>'eligibility-save' or nullif(args->>'id','') is not null then
   select * into d from nova_evidence_private.eligibility where id=(args->>'id')::uuid and player_key=k
    and source_uid is not distinct from uid for update;
   if not found and op in ('eligibility-review','eligibility-revoke') then
    select * into d from unnest(sources) item where item.player_key=k and item.source_uid is not distinct from uid and item.id=(args->>'id')::uuid;
   end if;
   if d.id is null or d.revoked_at is not null or d.version::text is distinct from args->>'version'
    or (d.eligible_on<=today and not inbox) then return stale;end if;
   if d.automatic then
    if op='eligibility-save' or (not inbox and not exists(select from unnest(sources) item where item.id=d.id)) then return stale;end if;
    if op='eligibility-review' and (length(args->>'message')>500 or jsonb_typeof(args->'message') not in ('string','null')) then return invalid;end if;
    if d.version=1 then
     d.recorded_at:=clock_timestamp();
     insert into nova_evidence_private.eligibility select d.*;
    end if;
   end if;
  elsif coalesce(args->>'version','0')<>'0' then return stale;
  end if;
  if op='eligibility-review' then
   if d.review_status is not null then return stale;end if;
   if length(args->>'message')>500 or jsonb_typeof(args->'message') not in ('string','null') then return invalid;end if;
   update nova_evidence_private.eligibility set version=version+1,review_status='pending',
    review_message=nullif(btrim(args->>'message'),''),requested_at=clock_timestamp()
    where id=d.id returning * into d;
  elsif op='eligibility-save' then
   if d.review_status='pending' then return stale;end if;
   if coalesce(args->>'eligibleOn','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or nullif(args->>'incidentOn','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or nullif(args->>'position','')!~'^[1-9][0-9]{0,2}$'
    or length(args->>'note')>500 or jsonb_typeof(args->'note') not in ('string','null')
    or cat is null or why is null then return invalid;end if;
   until_day:=(args->>'eligibleOn')::date;incident:=nullif(args->>'incidentOn','')::date;
   pos:=nullif(args->>'position','')::integer;
   if until_day<=today or incident>today then return invalid;end if;
   if exists(select from nova_evidence_private.eligibility e where e.player_key=k and e.source_uid is not distinct from uid and not e.automatic and e.category=cat
    and e.eligible_on>today and e.revoked_at is null and e.id is distinct from d.id
    and e.award is not distinct from subtype) then return stale;end if;
   if exists(select from unnest(sources) item where item.category=cat and item.award is not distinct from subtype
     and not exists(select from nova_evidence_private.eligibility x where x.id=item.id and x.revoked_at is not null))
    then return stale;end if;
   if d.id is null then
    insert into nova_evidence_private.eligibility(player_key,source_uid,category,award,reason,eligible_on,incident_on,queue_position,note,recorded_by)
     values(k,uid,cat,subtype,why,until_day,incident,pos,args->>'note',nova_evidence_private.avr_author(actor)) returning * into d;
   else
    update nova_evidence_private.eligibility set version=version+1,category=cat,award=subtype,reason=why,
     eligible_on=until_day,incident_on=incident,queue_position=pos,note=args->>'note',
     recorded_by=nova_evidence_private.avr_author(actor),recorded_at=clock_timestamp(),
     review_status=null,resolved_at=null,resolved_by=null,requested_at=null,review_message=null where id=d.id returning * into d;
   end if;
  elsif op in ('eligibility-resolve','eligibility-revoke') then
   if inbox and d.review_status is distinct from 'pending' then return stale;end if;
   if inbox and coalesce(args->>'outcome','') not in ('uphold','revoke') then return invalid;end if;
   update nova_evidence_private.eligibility set version=version+1,
    resolved_at=clock_timestamp(),resolved_by=nova_evidence_private.avr_author(actor),
    revoked_at=case when not inbox or args->>'outcome'='revoke' then clock_timestamp() end,
    review_status=case when review_status is null then null when inbox and args->>'outcome'='uphold' then 'upheld' else 'revoked' end
    where id=d.id returning * into d;
  else return denied;end if;
  insert into nova_evidence_private.eligibility_audit(decision,version,actor,operation,snapshot)
   values(d.id,d.version,actor,op,to_jsonb(d));
 end if;
 if op='eligibility-queue' and args->'countOnly'='true'::jsonb then
  return (select jsonb_build_object('allowed',true,'count',count(*),
     'names',coalesce((array_agg(p.payload->>'name' order by e.requested_at,e.recorded_at desc,e.id)
      filter(where nullif(p.payload->>'name','') is not null))[1:2],array[]::text[]))
    from nova_evidence_private.eligibility e join transfer_private.portal_records p
     on p.kind='players' and p.key=e.player_key and nova_evidence_private.is_current_nvsp(p.payload)
    where e.review_status='pending' and e.source_uid is not distinct from nullif(p.payload->>'sourceUid',''));
 end if;
 if inbox then
  -- Only hydrate pending automatic cases when a leader opens the queue.
  -- Counts never calculate a schedule, and repeated requests for the same
  -- player share a single projection within the statement.
  sources:=array(select live from (
   select distinct e.player_key from nova_evidence_private.eligibility e
   join transfer_private.portal_records p on p.kind='players' and p.key=e.player_key
    and nova_evidence_private.is_current_nvsp(p.payload)
    and e.source_uid is not distinct from nullif(p.payload->>'sourceUid','')
   where e.review_status='pending' and e.automatic
  ) pending cross join lateral nova_evidence_private.eligibility_derived(pending.player_key,today) live);
 elsif sources is null then sources:=array(select nova_evidence_private.eligibility_derived(k,today));end if;
 -- Reads have no side effects. Persist a derived record only for review or
 -- revocation and retire the projection if the underlying incident changes.
 with visible as (
  select e as decision from nova_evidence_private.eligibility e
   where (inbox and e.review_status='pending')
    or (not inbox and e.player_key=k and e.source_uid is not distinct from uid)
  union all
  select item from unnest(sources) item where not inbox and item.player_key=k and item.source_uid is not distinct from uid and not exists(select from nova_evidence_private.eligibility x where x.id=item.id)
 ), records as (
  select decision,(decision).*,(decision).revoked_at is null and (decision).eligible_on>today
   and (not (decision).automatic or live.id is not null) active,
   coalesce(live.reason,(decision).reason) current_reason,
   case when (decision).automatic then live.queue_position else (decision).queue_position end current_position,
   case when (decision).automatic then coalesce(live.starts_on,(decision).starts_on) else (decision).starts_on end effective_start
   from visible left join unnest(sources) live on live.id=(decision).id
    and live.player_key=(decision).player_key and live.source_uid is not distinct from (decision).source_uid
 )
 select coalesce(jsonb_agg(nova_evidence_private.eligibility_view(e.decision)||jsonb_build_object(
   'position',e.current_position,'startsOn',e.effective_start,
   'reason',case when e.current_reason in ('vs-over','vs-under') then 'vs-strategy' else e.current_reason end)||
   case when member then '{}'::jsonb else jsonb_build_object(
    'reason',e.current_reason,'incidentOn',e.incident_on,'playerKey',e.player_key,'name',p.payload->>'name','note',e.note,'recordedBy',e.recorded_by,
    'recordedAt',case when not e.automatic then e.recorded_at end,'automatic',e.automatic,
    'active',e.active and coalesce(e.effective_start<=today,true),
    'upcoming',e.active and coalesce(e.effective_start>today,false),
    'resolvedAt',e.resolved_at,'resolvedBy',e.resolved_by,'revokedAt',e.revoked_at,
    'reviewMessage',e.review_message,'requestedAt',e.requested_at) end
    order by case when inbox then e.requested_at end,e.recorded_at desc,e.id),'[]') into items
   from records e join transfer_private.portal_records p
    on p.kind='players' and p.key=e.player_key and nova_evidence_private.is_current_nvsp(p.payload)
     and e.source_uid is not distinct from nullif(p.payload->>'sourceUid','')
   where not member or e.active;
 return jsonb_build_object('allowed',true,'today',today,'entries',items);
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format or check_violation then return invalid;
end $$;
revoke all on function nova_evidence_private.eligibility_view(nova_evidence_private.eligibility),
 nova_evidence_private.eligibility_action(text,jsonb,text,text) from public,anon,authenticated,service_role;

do $route$
declare src text:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
 needle text:=$m$if action='player-search' and args->>'operation'='roster-avr' then$m$;
begin
 if has_function_privilege('anon','public.nova_matching_store(text,jsonb)','execute')
  or has_function_privilege('authenticated','public.nova_matching_store(text,jsonb)','execute')
  or not has_function_privilege('service_role','public.nova_matching_store(text,jsonb)','execute')
 then raise exception 'Check matching service grants';end if;
 if strpos(src,'nova_evidence_private.eligibility_action(action,args,null,null)')>0 then return;end if;
 if cardinality(string_to_array(src,needle))<>2 then raise exception 'Check matching dispatcher';end if;
 execute replace(src,needle,$m$if (action='player-search' and args->>'operation' in ('eligibility-list','eligibility-queue'))
  or (action='save-review' and args->>'operation' in ('eligibility-save','eligibility-revoke','eligibility-resolve')) then
  return nova_evidence_private.eligibility_action(action,args,null,null);
 end if;
 $m$||needle);
end $route$;

-- Use the existing token and leader handoff validation. No identity values
-- from args are passed to the authorization branch of a member operation.
do $member$
declare
 intake text:=pg_get_functiondef('nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure);
 router text:=pg_get_functiondef('public.nova_manual_accounts(text,jsonb)'::regprocedure);
 marker text:=$m$if action in ('member-absence-list','member-absence-save','member-absence-cancel') then return nova_evidence_private.member_self_absences$m$;
begin
 if has_function_privilege('anon','public.nova_manual_accounts(text,jsonb)','execute')
  or has_function_privilege('authenticated','public.nova_manual_accounts(text,jsonb)','execute')
  or not has_function_privilege('service_role','public.nova_manual_accounts(text,jsonb)','execute')
 then raise exception 'Check account service grants';end if;
 if strpos(intake,'member-eligibility-list')=0 then
  if cardinality(string_to_array(intake,marker))<>2 then raise exception 'Check member identity gate';end if;
  execute replace(intake,marker,$m$if action in ('member-eligibility-list','member-eligibility-review') then
   return nova_evidence_private.eligibility_action(action,args,player,
    coalesce('member:'||a.account_id::text,'leader:'||(identity->>'leaderEmail')));
  end if;
  $m$||marker);
 end if;
 if strpos(router,'member-eligibility-list')=0 then
  if cardinality(string_to_array(router,'''member-absence-list'''))<>2 then raise exception 'Check member routes';end if;
  execute replace(router,'''member-absence-list''','''member-eligibility-list'',''member-eligibility-review'',''member-absence-list''');
 end if;
end $member$;
commit;
