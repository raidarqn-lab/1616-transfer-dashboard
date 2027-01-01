-- Run after master_member_preview and the member site's Passport dashboard migrations.
-- Only the existing service-role matching endpoint supplies the verified actor.
begin;
set local lock_timeout='3s';
create or replace function nova_evidence_private.master_passport(route text,args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail'); k text:=args->>'playerKey';
 op text:=args->>'operation'; req text:=args->>'request'; params jsonb:=coalesce(args->'params','{}');
 denied constant jsonb:='{"allowed":false}'; account uuid; p jsonb; uid text;
 v jsonb; result jsonb; perf jsonb; expanded boolean;
 today date:=(statement_timestamp() at time zone 'Etc/GMT+2')::date;
begin
 if ((route='player-search' and op='master-passport-read' and req in
  ('open','check','member-intake-get','member-eligibility-list','member-trains','member-content',
   'member-leaderboards','member-win-win-get','member-absence-list'))
  or (route='save-review' and op='member-preview-save')) is not true
  or jsonb_typeof(args->'playerKey') is distinct from 'string' or nullif(k,'') is null
  or jsonb_typeof(params) is distinct from 'object'
  or not exists(select from nova_evidence_private.hub_staff where email=actor and role='master'
    and status='active' and not access_suspended)
  or nova_evidence_private.eligibility_leader(actor) is not true then return denied;end if;
 if route='save-review' then
  perform from transfer_private.portal_control where singleton for update;
  select payload into p from transfer_private.portal_records where kind='players' and key=k for update;
 else
  select payload into p from transfer_private.portal_records where kind='players' and key=k for share;
 end if;
 perform from nova_evidence_private.hub_staff where email=actor and role='master'
   and status='active' and not access_suspended for share;
 if not found or nova_evidence_private.is_current_nvsp(p) is not true
  or nova_evidence_private.eligibility_leader(actor) is not true then return denied;end if;
 select a.account_id into account from nova_evidence_private.manual_accounts a
  join nova_evidence_private.member_links l using(account_id)
  where a.player_key=k and l.player_key=k and l.active and a.active and a.account_type='standard'
   and not exists(select from nova_evidence_private.member_links x
     where x.player_key=k and x.active and x.account_id<>a.account_id) for share of a,l;
 if account is null then return denied;end if;
 if route='save-review' then return nova_evidence_private.master_member_preview(route,args);end if;
 -- No session creation, credentials, client-supplied account or arbitrary RPC forwarding.
 if req='open' then
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
   values(actor,'master-passport-open',k,'{}');
 end if;
 if req in ('open','check') then
  return jsonb_build_object('allowed',true,'playerName',p->>'name','playerRef',k);
 elsif req in ('member-intake-get','member-eligibility-list') then
  v:=nova_evidence_private.master_member_preview('player-search',jsonb_build_object(
   'staffEmail',actor,'playerKey',k,'operation','eligibility-preview'));
  if v->>'allowed' is distinct from 'true' then return denied;end if;
  if req='member-eligibility-list' then return v-array['current','playerKey','preferredLanguage','canEdit'];end if;
  select coalesce(jsonb_agg(jsonb_build_object('revision',h.revision,'savedAt',h.saved_at,
   'data',coalesce((select jsonb_object_agg(key,value) from jsonb_each(h.data)
    where key in ('coupons','profession','totalHeroPower','professionLevel','kills','hqLevel','winWinUnlocked')),'{}'::jsonb)
    ||jsonb_build_object('squads',(select jsonb_agg(case when jsonb_typeof(s)='object'
       then jsonb_build_object('type',s->'type','power',s->'power') else 'null'::jsonb end order by i)
       from jsonb_array_elements(case when jsonb_typeof(h.data->'squads')='array' then h.data->'squads' else '[]' end)
        with ordinality a(s,i)))) order by h.revision),'[]') into result
   from nova_evidence_private.member_intake_history h where h.player_key=k;
  return jsonb_build_object('playerName',p->>'name','preferredLanguage',v->'preferredLanguage',
   'current',v->'current','canEdit',v->'canEdit','canChangePassword',false,
   'sharedStatsSupported',true,'history',result);
 elsif req='member-absence-list' then
  v:=nova_evidence_private.member_self_absences(req,'{}',k,p->>'name',actor);
  return jsonb_build_object('records',(select coalesce(jsonb_agg((r-array['notes','recorderKey','recorderName'])
    ||'{"canEdit":false}'::jsonb),'[]') from jsonb_array_elements(v->'records') r));
 elsif req='member-win-win-get' then
  select jsonb_build_object('matches',coalesce(jsonb_agg(jsonb_build_object(
   'engineer',e.payload->>'name','leader',w.payload->>'name','mine',k in(q.engineer_key,q.war_leader_key))
   order by q.id),'[]'),'canChoose',false,'candidates','[]'::jsonb,
   'pair',(jsonb_agg(jsonb_build_object('buddyName',case when k=q.engineer_key then w.payload else e.payload end->>'name',
    'role',case when k=q.engineer_key then 'Engineer' else 'War Leader' end,'pairedAt',q.created_at))
    filter(where k in(q.engineer_key,q.war_leader_key)))->0) into result
   from nova_evidence_private.win_win_pairs q
   join transfer_private.portal_records e on e.kind='players' and e.key=q.engineer_key
   join transfer_private.portal_records w on w.kind='players' and w.key=q.war_leader_key
   where q.ended_at is null and nova_evidence_private.is_current_nvsp(e.payload)
    and nova_evidence_private.is_current_nvsp(w.payload);
  return result;
 elsif req='member-trains' then
  -- Portrait URLs require a separate signing service. Do not return storage paths.
  if params ? 'portraitWeek' then return jsonb_build_object('week',params->>'portraitWeek','rows','[]'::jsonb);end if;
  return public.nova_train_store('member-trains',jsonb_build_object('accountId',account));
 elsif req='member-content' then
  if params->>'kind'='nvsp-announcements' then
   return public.nova_hub_store('member-content',jsonb_build_object('accountId',account,
    'kind','nvsp-announcements','pinned',params->'pinned'='true'::jsonb,
    'label',params->>'label','before',params->>'before'));
  end if;
  return public.nova_hub_store('member-content',jsonb_build_object('accountId',account));
 elsif req='member-leaderboards' then
  if (params->>'view' in ('passport-home','passport-events')) is not true then return denied;end if;
  expanded:=params->>'view'='passport-events';
  uid:=nullif(p->>'sourceUid','');
  if exists(select from transfer_private.portal_records r where r.kind='players' and r.key<>k
    and r.payload->>'sourceUid'=uid and coalesce(r.payload->>'deleted','false')<>'true'
    and coalesce(r.payload->>'status','')<>'deleted' and nullif(r.payload->>'mergedInto','') is null)
   then uid:=null;end if;
  -- Compose member-safe sections directly. Never invoke the signed-in player's
  -- private progress, Hold, daily records, reminders or legacy score feeds.
  perf:=jsonb_build_object('today',today,
   'profile',nova_evidence_private.passport_dashboard_profile(k,uid),
   'weeks',nova_evidence_private.passport_dashboard_weeks(k,today,expanded),
   'storms',nova_evidence_private.passport_dashboard_storms(uid,date_trunc('week',today::timestamp)::date,expanded),
   'trains',nova_evidence_private.passport_my_trains(k,uid,today,expanded));
  if expanded then
   perf:=perf||nova_evidence_private.passport_dashboard_trains(k,uid,today)
    ||jsonb_build_object('meteoriteStandings',nova_evidence_private.passport_dashboard_meteorite(k,today),
      'reports',nova_evidence_private.passport_event_boards(k,uid,today)
        ||nova_evidence_private.passport_signups(uid)||nova_evidence_private.passport_scoreboards(k,today));
   return jsonb_build_object('performance',perf);
  end if;
  v:=nova_evidence_private.passport_briefing(today,account,null);
  -- Keep the projection safe if the underlying briefing ever serves legacy rows.
  result:=jsonb_build_object('week',v->'week','performance',perf,
    'storms',v->'storms','meteorite',v->'meteorite','meteoriteRounds',v->'meteoriteRounds',
    'meteoriteStandings',v->'meteoriteStandings');
  result:=result||(select jsonb_object_agg(metric,(
    select coalesce(jsonb_agg(jsonb_build_object('name',r->'name','score',r->'score') order by i),'[]')
     from jsonb_array_elements(case when jsonb_typeof(v->metric)='array' then v->metric else '[]' end)
     with ordinality a(r,i))) from unnest(array['vs','donations']) metric);
  return jsonb_build_object('home',result);
 end if;
 return denied;
end $$;
revoke all on function nova_evidence_private.master_passport(text,jsonb) from public,anon,authenticated,service_role;

do $route$
declare target regprocedure:='public.nova_matching_store(text,jsonb)'::regprocedure;
 src text:=pg_get_functiondef(target);
 marker text:=$a$if args->>'operation' in ('eligibility-preview','member-preview-save') then$a$;
begin
 if has_function_privilege('anon',target,'execute') or has_function_privilege('authenticated',target,'execute')
  or not has_function_privilege('service_role',target,'execute') then raise exception 'Check matching service grants';end if;
 if strpos(src,'nova_evidence_private.master_passport(')>0 then return;end if;
 if cardinality(string_to_array(src,marker))<>2 then raise exception 'Check master preview dispatcher';end if;
 execute replace(src,marker,$a$if args->>'operation' in ('master-passport-read','member-preview-save') then
  return nova_evidence_private.master_passport(action,args);
 end if;
 $a$||marker);
end $route$;
commit;
