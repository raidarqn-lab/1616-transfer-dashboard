begin;
create table if not exists nova_evidence_private.member_username_history(
 id bigint generated always as identity primary key,account_id uuid not null,player_key text not null,previous_username text not null,username text not null,changed_at timestamptz not null default now()
);
alter table nova_evidence_private.member_username_history enable row level security;
revoke all on nova_evidence_private.member_username_history from public,anon,authenticated;

alter table nova_evidence_private.manual_accounts add column if not exists temporary_password boolean not null default false;
create table if not exists nova_evidence_private.member_intake_history(
 id bigint generated always as identity primary key, player_key text not null,
 revision bigint not null, saved_at timestamptz not null default clock_timestamp(),
 actor text not null, data jsonb not null, unique(player_key,revision)
);
alter table nova_evidence_private.member_intake_history enable row level security;
revoke all on nova_evidence_private.member_intake_history from public,anon,authenticated;
create index if not exists member_intake_history_player on nova_evidence_private.member_intake_history(player_key,saved_at);
create or replace function nova_evidence_private.is_current_nvsp(p jsonb) returns boolean language sql immutable set search_path='' as $$
 select coalesce(p->>'server'='1616' and regexp_replace(lower(coalesce(p->>'alliance','')),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire') and coalesce(p->>'deleted','false')<>'true' and coalesce(p->>'status','')<>'deleted' and nullif(p->>'mergedInto','') is null,false)
$$;
revoke all on function nova_evidence_private.is_current_nvsp(jsonb) from public,anon,authenticated;
-- Render recurring local availability as dated server-time windows (UTC-2).
-- Keep the IANA zone, rather than a fixed offset, so future DST changes apply.
create or replace function nova_evidence_private.member_server_hours(planning jsonb, reference timestamptz default now()) returns jsonb language sql stable set search_path='' as $$
 with dates as (
 select (reference at time zone (planning->>'timezone'))::date+n as day
 from generate_series(0,6) n where planning ? 'timezone'
 ), local_windows as (
 select day,coalesce(w->>'certainty','legacy') certainty,(day+(w->>'start')::time) as local_start,
 (day+(case when w->>'end'<w->>'start' then 1 else 0 end)+(w->>'end')::time) as local_end
 from dates cross join lateral (
 select jsonb_build_object('start',to_char(time '00:00'+(n-1)*interval '2 hours','HH24:MI'),'end',to_char(time '00:00'+n*interval '2 hours','HH24:MI'),'certainty',case when v='1'::jsonb then 'usually' else 'sometimes' end) w
 from jsonb_array_elements(coalesce(planning->'blocks','[]')) d cross join lateral jsonb_array_elements(d->'slots') with ordinality slot(v,n)
 where (d->>'day')::int=extract(isodow from day) and d->>'status'='blocks' and v in ('1'::jsonb,'2'::jsonb)
 union all
 select jsonb_build_object('start',w->>0,'end',w->>1) w
 from jsonb_array_elements(coalesce(planning->'week','[]')) d cross join lateral jsonb_array_elements(d->'windows') w
 where not(planning ? 'blocks') and (d->>'day')::int=extract(isodow from day) and d->>'status'='available'
 union all
 select w from jsonb_array_elements(coalesce(planning->'hours','[]')) w
 where not(planning ? 'blocks') and not(planning ? 'week') and (w->>'days'='daily' or (w->>'days'='weekdays' and extract(isodow from day)<=5) or (w->>'days'='weekends' and extract(isodow from day)>=6))
 ) schedule
 ), instants as (
 select *,local_start at time zone (planning->>'timezone') as starts,local_end at time zone (planning->>'timezone') as ends from local_windows
 ) select coalesce(jsonb_agg(jsonb_build_object(
 'start',to_char(greatest(starts at time zone 'Etc/GMT+2',server_day),'YYYY-MM-DD HH24:MI'),
 'end',to_char(least(ends at time zone 'Etc/GMT+2',server_day+interval '1 day'),'YYYY-MM-DD HH24:MI'),
 'certainty',certainty,'clockChange',ends<=starts or (starts at time zone (planning->>'timezone'))<>local_start or (ends at time zone (planning->>'timezone'))<>local_end
 ) order by starts,server_day),'[]') from instants cross join lateral generate_series(date_trunc('day',starts at time zone 'Etc/GMT+2'),date_trunc('day',greatest(starts,ends) at time zone 'Etc/GMT+2'),interval '1 day') server_day where ends<=starts or least(ends at time zone 'Etc/GMT+2',server_day+interval '1 day')>greatest(starts at time zone 'Etc/GMT+2',server_day)
$$;
revoke all on function nova_evidence_private.member_server_hours(jsonb,timestamptz) from public,anon,authenticated;
create or replace function nova_evidence_private.member_intake_action(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text:=lower(args->>'staffEmail'); identity jsonb; player text; p jsonb; a nova_evidence_private.manual_accounts;
 d jsonb; old jsonb; squads jsonb; s jsonb; i integer; rev bigint; expected bigint; result jsonb; account uuid; uname text; base text; suffix integer:=0;
 planning jsonb; item jsonb; blocks jsonb; weekly jsonb; day_record jsonb; time_window jsonb;
 c transfer_private.portal_control; events jsonb; stamp timestamptz:=clock_timestamp(); token text:=args->>'token';
begin
 if action like 'hub-login-%' then
  if not exists(select 1 from nova_evidence_private.hub_staff where email=actor and status='active' and role='master' and accounts_manage) then return '{"error":"access_denied"}';end if;
  if action='hub-login-roster' then
   select coalesce(jsonb_agg(jsonb_build_object('playerKey',r.key,'playerName',r.payload->>'name','username',a1.username,'id',a1.account_id,'version',a1.version,'state',case when a1.account_id is null then 'needs_setup' when a1.active then 'active' else 'disabled' end,'leadership',a1.leader_email is not null,'temporary',a1.temporary_password,'submittedAt',r.payload#>'{memberIntake,updatedAt}') order by lower(r.payload->>'name')),'[]') into result
   from transfer_private.portal_records r left join nova_evidence_private.manual_accounts a1 on a1.player_key=r.key where r.kind='players' and nova_evidence_private.is_current_nvsp(r.payload);
   return jsonb_build_object('accounts',result);
  end if;
  if action<>'hub-login-invite' then return '{"error":"invalid_action"}';end if;
  player:=args->>'playerKey';
  perform pg_advisory_xact_lock(hashtext('member-invite:'||player));
  select payload into p from transfer_private.portal_records where kind='players' and key=player for share;
  if not nova_evidence_private.is_current_nvsp(p) then return '{"error":"not_member"}';end if;
  select * into a from nova_evidence_private.manual_accounts where player_key=player for update;
  if a.account_id is not null and (coalesce(args->>'reset','false')<>'true' or (args->>'version')::bigint is distinct from a.version) then return '{"error":"account_changed"}';end if;
  if a.account_id is null and args->>'version' is not null then return '{"error":"account_changed"}';end if;
  if coalesce(args->>'hash','') !~ '^[a-f0-9]{64}$' or coalesce(args->>'salt','') !~ '^[a-f0-9]{64}$' then raise exception 'Invalid hash';end if;
  uname:=case when args ? 'username' then lower(trim(args->>'username')) else a.username end;
  if args ? 'username' and (uname is null or uname !~ '^[a-z0-9_]{3,32}$') then return '{"error":"invalid_username"}';end if;
  if uname is null then
   base:=left(regexp_replace(lower(p->>'name'),'[^a-z0-9_]','','g'),22);
   if length(base)<3 then base:='nvsp_'||left(md5(player),10);end if;
   uname:=base;
   while exists(select 1 from nova_evidence_private.manual_accounts where username=uname) loop suffix:=suffix+1;uname:=base||'_'||suffix;end loop;
  end if;
  begin
   if a.account_id is null then
    select account_id into account from nova_evidence_private.member_links where player_key=player and active limit 1;
    account:=coalesce(account,gen_random_uuid());
    insert into nova_evidence_private.manual_accounts(account_id,player_key,username,password_hash,password_salt,updated_by,temporary_password)
     values(account,player,uname,args->>'hash',args->>'salt',actor,true);
   else
    account:=a.account_id;
    update nova_evidence_private.manual_accounts set username=uname,password_hash=args->>'hash',password_salt=args->>'salt',version=version+1,active=true,temporary_password=true,updated_by=actor,updated_at=stamp where account_id=account;
    if uname is distinct from a.username then
     insert into nova_evidence_private.member_username_history(account_id,player_key,previous_username,username,changed_at) values(account,player,a.username,uname,stamp);
    end if;
   end if;
  exception when unique_violation then return '{"error":"username_taken"}';end;
  insert into nova_evidence_private.member_links(account_id,player_key,active,historical_until) values(account,player,true,stamp)
   on conflict(account_id) do update set active=true where nova_evidence_private.member_links.player_key=excluded.player_key;
  delete from nova_evidence_private.manual_sessions where account_id=account;
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail) values(actor,action,account::text,jsonb_build_object('playerKey',player,'username',uname));
  return jsonb_build_object('ok',true,'id',account,'username',uname,'playerName',p->>'name');
 end if;
 if action='hub-squad-history' then
  if not exists(select 1 from nova_evidence_private.hub_staff where email=actor and status='active' and (role='master' or alliances ? 'NvSP')) then return '{"error":"access_denied"}';end if;
  player:=args->>'playerKey';
 else
  if token ~ '^lm_[a-f0-9]{64}$' then
   identity:=public.nova_member_handoff('session',jsonb_build_object('token',token));
   select player_key into player from nova_evidence_private.admin_identities where email=identity->>'leaderEmail';
  elsif token ~ '^[a-f0-9]{64}$' then
   identity:=public.nova_manual_accounts('session',jsonb_build_object('token',token))->'user';
   player:=identity->>'playerRef';
   select * into a from nova_evidence_private.manual_accounts where account_id=(identity->>'id')::uuid;
  end if;
  if player is null then return '{"error":"invalid_session"}';end if;
 end if;
 -- The server determines the player; a member cannot submit another player's ID.
 select payload into p from transfer_private.portal_records where kind='players' and key=player;
 if p is null or (action<>'hub-squad-history' and not nova_evidence_private.is_current_nvsp(p)) then return '{"error":"not_member"}';end if;
 if action in ('member-absence-list','member-absence-save','member-absence-cancel') then return nova_evidence_private.member_self_absences(action,args,player,p->>'name',coalesce('member:'||a.account_id::text,'leader:'||(identity->>'leaderEmail')));end if;
 if action in ('member-intake-get','hub-squad-history') then
  select coalesce(jsonb_agg(jsonb_build_object('revision',h.revision,'savedAt',h.saved_at,'data',h.data) order by h.revision),'[]') into result from nova_evidence_private.member_intake_history h where h.player_key=player;
  return jsonb_build_object('playerName',p->>'name','preferredLanguage',p->>'preferredLanguage','current',p->'memberIntake','prefill',p->'memberIntakePrefill','history',result,'temporaryPassword',coalesce(a.temporary_password,false),'canChangePassword',a.account_id is not null,'username',a.username,'serverHours',nova_evidence_private.member_server_hours(p#>'{memberIntake,planning}'),'altMatches',(select coalesce(jsonb_agg(jsonb_build_object('reported',alt,'match',(select case when count(*)=1 then jsonb_build_object('key',min(r.key),'name',min(r.payload->>'name'),'server',min(r.payload->>'server'),'alliance',min(r.payload->>'alliance')) else null end from transfer_private.portal_records r where r.kind='players' and r.payload->>'sourceUid'=nullif(alt->>'playerId','') and coalesce(r.payload->>'deleted','false')<>'true' and coalesce(r.payload->>'status','')<>'deleted' and nullif(r.payload->>'mergedInto','') is null))),'[]') from jsonb_array_elements(coalesce(p#>'{memberIntake,planning,alts}','[]')) alt),'usernameHistory',(select coalesce(jsonb_agg(jsonb_build_object('previousUsername',h.previous_username,'username',h.username,'changedAt',h.changed_at) order by h.changed_at desc),'[]') from nova_evidence_private.member_username_history h where h.player_key=player));
 elsif action='member-password-begin' then
  if a.account_id is null then return '{"error":"password_unavailable"}';end if;
  -- Reuse the normal login rate limiter; the username comes from this session.
  return public.nova_manual_accounts('login-begin',jsonb_build_object('username',a.username,'ip',args->>'ip'));
 elsif action='member-username-change' then
  if a.account_id is null or a.version is distinct from (args->>'version')::bigint or a.account_id::text is distinct from args->>'accountId' then return '{"error":"account_changed"}';end if;
  uname:=lower(trim(args->>'username'));
  if uname is null or uname !~ '^[a-z0-9_]{3,32}$' then return '{"error":"invalid_username"}';end if;
  if uname=a.username then return jsonb_build_object('ok',true,'unchanged',true,'username',uname);end if;
  begin
   update nova_evidence_private.manual_accounts set username=uname,version=version+1,updated_by='member:'||a.account_id,updated_at=stamp where account_id=a.account_id and version=a.version;
   if not found then return '{"error":"account_changed"}';end if;
  exception when unique_violation then return '{"error":"username_taken"}';end;
  insert into nova_evidence_private.member_username_history(account_id,player_key,previous_username,username,changed_at) values(a.account_id,player,a.username,uname,stamp);
  delete from nova_evidence_private.manual_sessions where account_id=a.account_id;
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail) values('member:'||a.account_id,action,a.account_id::text,jsonb_build_object('previousUsername',a.username,'username',uname));
  return jsonb_build_object('ok',true,'username',uname);
 elsif action='member-password-change' then
  if a.account_id is null or a.version is distinct from (args->>'version')::bigint or a.account_id::text is distinct from args->>'accountId' then return '{"error":"account_changed"}';end if;
  if coalesce(args->>'hash','') !~ '^[a-f0-9]{64}$' or coalesce(args->>'salt','') !~ '^[a-f0-9]{64}$' then raise exception 'Invalid hash';end if;
  update nova_evidence_private.manual_accounts set password_hash=args->>'hash',password_salt=args->>'salt',version=version+1,temporary_password=false,updated_by='member:'||a.account_id,updated_at=stamp where account_id=a.account_id and version=a.version;
  if not found then return '{"error":"account_changed"}';end if;
  delete from nova_evidence_private.manual_sessions where account_id=a.account_id;
  insert into nova_evidence_private.hub_audit(actor_email,action,subject) values('member:'||a.account_id,action,a.account_id::text);
  return '{"ok":true}';
 elsif action<>'member-intake-save' then return '{"error":"invalid_action"}';end if;
 d:=args->'data';squads:=d->'squads';
 if d ? 'preferredLanguage' and coalesce(d->>'preferredLanguage','') not in ('en','ar','fr','de','es','pt','ko','vi','id','zh-CN','zh-TW') then return '{"error":"invalid_details"}';end if;
 if jsonb_typeof(d) is distinct from 'object' or jsonb_typeof(squads) is distinct from 'array' or jsonb_array_length(squads)<>4
  or jsonb_typeof(d->'totalHeroPower') is distinct from 'number' or (d->>'totalHeroPower') !~ '^[0-9]{1,12}$' or (d->>'totalHeroPower')::numeric<=0 or jsonb_typeof(d->'winWinUnlocked') is distinct from 'boolean' or coalesce(d->>'profession','') not in ('Engineer','War Leader') or jsonb_typeof(d->'coupons') is distinct from 'number' or (d->>'coupons') !~ '^[0-9]{1,9}$' then return '{"error":"invalid_details"}';end if;
 for i in 0..3 loop
  s:=squads->i;
  if i=3 and s='null'::jsonb then continue;end if;
  if jsonb_typeof(s) is distinct from 'object' or coalesce(s->>'type','') not in ('Tank','Aircraft','Missile','Mixed')
   or jsonb_typeof(s->'power') is distinct from 'number' or (s->>'power') !~ '^[0-9]{1,12}$' or (s->>'power')::numeric<=0 then return '{"error":"invalid_details"}';end if;
 end loop;
 planning:=coalesce(d->'planning',p#>'{memberIntake,planning}','{}'::jsonb);
 if not (d ? 'planning') then planning:=coalesce(p#>'{memberIntake,planning}','{}'::jsonb);
 else
  if jsonb_typeof(planning) is distinct from 'object' or jsonb_typeof(planning->'isMainAccount') is distinct from 'boolean' or jsonb_typeof(planning->'hasAlts') is distinct from 'boolean' or jsonb_typeof(planning->'alts') is distinct from 'array' or jsonb_array_length(planning->'alts')>5 or jsonb_typeof(planning->'hours') is distinct from 'array' or jsonb_array_length(planning->'hours')>2 or not exists(select 1 from pg_timezone_names where name=planning->>'timezone') or coalesce(planning->>'hasGifts','') not in ('yes','no','unknown') or coalesce(planning->>'willing','') not in ('yes','no') or coalesce(planning->>'giftCount','') !~ '^[0-9]{1,6}$' then return '{"error":"invalid_details"}';end if;
  for item in select value from jsonb_array_elements(planning->'alts') loop
   if jsonb_typeof(item) is distinct from 'object' or length(trim(coalesce(item->>'name','')))=0 or length(item->>'name')>100 or coalesce(item->>'server','') !~ '^[1-9][0-9]{0,5}$' or coalesce(item->>'playerId','') !~ '^([0-9]{1,30})?$' then return '{"error":"invalid_details"}';end if;
  end loop;
  if (planning->>'hasAlts')::boolean and jsonb_array_length(planning->'alts')=0 then return '{"error":"invalid_details"}';end if;
  for item in select value from jsonb_array_elements(planning->'hours') loop
   if coalesce(item->>'days','') not in ('daily','weekdays','weekends') or coalesce(item->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(item->>'end','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or item->>'start'=item->>'end' then return '{"error":"invalid_details"}';end if;
  end loop;
  blocks:=coalesce(planning->'blocks',p#>'{memberIntake,planning,blocks}');
  if blocks is not null then
   if jsonb_typeof(blocks) is distinct from 'array' then return '{"error":"invalid_details"}';end if;
   if jsonb_array_length(blocks)<>7 then return '{"error":"invalid_details"}';end if;
   for day_record in select value from jsonb_array_elements(blocks) loop
    if coalesce(day_record->>'day','') !~ '^[1-7]$' or coalesce(day_record->>'status','') not in ('unknown','blocks','variable','unavailable') or jsonb_typeof(day_record->'slots') is distinct from 'array' then return '{"error":"invalid_details"}';end if;
    if jsonb_array_length(day_record->'slots')<>12 then return '{"error":"invalid_details"}';end if;
    if exists(select 1 from jsonb_array_elements(day_record->'slots') v where v not in ('0'::jsonb,'1'::jsonb,'2'::jsonb) or (day_record->>'status'<>'blocks' and v<>'0'::jsonb)) then return '{"error":"invalid_details"}';end if;
   end loop;
   if (select count(distinct value->>'day') from jsonb_array_elements(blocks))<>7 then return '{"error":"invalid_details"}';end if;
   select jsonb_agg(jsonb_build_object('day',(value->>'day')::int,'status',value->>'status','slots',value->'slots') order by (value->>'day')::int) into blocks from jsonb_array_elements(blocks);
  end if;
  weekly:=coalesce(planning->'week',p#>'{memberIntake,planning,week}');
  if weekly is not null then
   if jsonb_typeof(weekly) is distinct from 'array' then return '{"error":"invalid_details"}';end if;
   if jsonb_array_length(weekly)<>7 then return '{"error":"invalid_details"}';end if;
   for day_record in select value from jsonb_array_elements(weekly) loop
    if coalesce(day_record->>'day','') !~ '^[1-7]$' or coalesce(day_record->>'status','') not in ('unknown','available','variable','unavailable') or jsonb_typeof(day_record->'windows') is distinct from 'array' then return '{"error":"invalid_details"}';end if;
    if jsonb_array_length(day_record->'windows')>4 or (day_record->>'status'='available' and jsonb_array_length(day_record->'windows')=0) or (day_record->>'status'<>'available' and jsonb_array_length(day_record->'windows')<>0) then return '{"error":"invalid_details"}';end if;
    for time_window in select value from jsonb_array_elements(day_record->'windows') loop
     if jsonb_typeof(time_window) is distinct from 'array' then return '{"error":"invalid_details"}';end if;
     if jsonb_array_length(time_window)<>2 or coalesce(time_window->>0,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(time_window->>1,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or time_window->>0=time_window->>1 then return '{"error":"invalid_details"}';end if;
    end loop;
   end loop;
   if (select count(distinct value->>'day') from jsonb_array_elements(weekly))<>7 then return '{"error":"invalid_details"}';end if;
   -- Compare all intervals on a weekly minute axis, including Sunday into Monday.
   if exists(with windows as (
    select row_number() over() id,((d->>'day')::int-1)*1440+extract(epoch from (w->>0)::time)/60 a,
    ((d->>'day')::int-1)*1440+extract(epoch from (w->>1)::time)/60+case when w->>1<w->>0 then 1440 else 0 end b
    from jsonb_array_elements(weekly) d cross join lateral jsonb_array_elements(d->'windows') w
   ) select 1 from windows x cross join windows y cross join (values(-10080),(0),(10080)) offsets(n) where x.id<y.id and greatest(x.a,y.a+n)<least(x.b,y.b+n)) then return '{"error":"overlapping_hours"}';end if;
   select jsonb_agg(jsonb_build_object('day',(value->>'day')::int,'status',value->>'status','windows',(select coalesce(jsonb_agg(w order by w->>0),'[]') from jsonb_array_elements(value->'windows') w)) order by (value->>'day')::int) into weekly from jsonb_array_elements(weekly);
  end if;
  planning:=jsonb_build_object('isMainAccount',planning->'isMainAccount','hasAlts',planning->'hasAlts','alts',case when (planning->>'hasAlts')::boolean then (select coalesce(jsonb_agg(jsonb_build_object('name',trim(value->>'name'),'server',value->>'server','playerId',value->>'playerId')),'[]') from jsonb_array_elements(planning->'alts')) else '[]'::jsonb end,'timezone',planning->>'timezone','hours',(select coalesce(jsonb_agg(jsonb_build_object('days',value->>'days','start',value->>'start','end',value->>'end')),'[]') from jsonb_array_elements(planning->'hours')),'hasGifts',planning->>'hasGifts','willing',planning->>'willing'='yes' and planning->>'hasGifts'='yes','giftCount',case when planning->>'willing'='yes' and planning->>'hasGifts'='yes' then (planning->>'giftCount')::int else 0 end,'updatedAt',stamp);
  if blocks is not null then planning:=planning||jsonb_build_object('blocks',blocks);end if;
  if weekly is not null then planning:=planning||jsonb_build_object('week',weekly);end if;
  if planning-'updatedAt'=coalesce(p#>'{memberIntake,planning}','{}')-'updatedAt' then planning:=p#>'{memberIntake,planning}';end if;
 end if;
 d:=jsonb_build_object('squads',(select jsonb_agg(case when value='null' then 'null'::jsonb else jsonb_build_object('type',value->'type','power',value->'power') end order by n) from jsonb_array_elements(squads) with ordinality e(value,n)),'coupons',d->'coupons','preferredLanguage',coalesce(d->>'preferredLanguage',p#>>'{memberIntake,preferredLanguage}',p->>'preferredLanguage'),'profession',d->'profession','totalHeroPower',d->'totalHeroPower','winWinUnlocked',case when d->>'profession'='Engineer' then d->'winWinUnlocked' else 'false'::jsonb end);
 d:=d||jsonb_build_object('planning',planning);
 select * into strict c from transfer_private.portal_control where singleton for update;
 select payload into p from transfer_private.portal_records where kind='players' and key=player for update;
 if not nova_evidence_private.is_current_nvsp(p) then return '{"error":"not_member"}';end if;
 old:=p->'memberIntake';rev:=coalesce((old->>'revision')::bigint,0);expected:=(args->>'revision')::bigint;
 if expected is distinct from rev then return '{"error":"record_changed"}';end if;
 if old-'revision'-'updatedAt'=d then return jsonb_build_object('ok',true,'unchanged',true,'current',old);end if;
 d:=d||jsonb_build_object('revision',rev+1,'updatedAt',stamp);
 insert into nova_evidence_private.member_intake_history(player_key,revision,actor,data) values(player,rev+1,coalesce('member:'||a.account_id::text,'leader:'||(identity->>'leaderEmail')),d);
 p:=p||jsonb_build_object('memberIntake',d);
 if d->>'preferredLanguage' is not null then p:=p||jsonb_build_object('preferredLanguage',d->'preferredLanguage');end if;
 update transfer_private.portal_records set payload=p,revision=c.revision+1 where kind='players' and key=player;
 events:=jsonb_build_array(jsonb_build_object('kind','players','key',player,'value',p||jsonb_build_object('_rev',c.revision+1)));
 update transfer_private.portal_control set revision=c.revision+1 where singleton;
 insert into transfer_private.portal_transactions(id,actor,events,revision) values('member-intake-'||gen_random_uuid(),coalesce('member:'||a.account_id::text,'leader:'||(identity->>'leaderEmail')),events,c.revision+1);
 return jsonb_build_object('ok',true,'current',d);
end $$;
revoke all on function nova_evidence_private.member_intake_action(text,jsonb) from public,anon,authenticated;
do $$declare definition text; injection text:=E'begin\n if action in (''hub-login-roster'',''hub-login-invite'',''hub-squad-history'',''member-intake-get'',''member-intake-save'',''member-password-begin'',''member-password-change'',''member-username-change'',''member-absence-list'',''member-absence-save'',''member-absence-cancel'') then return nova_evidence_private.member_intake_action(action,args);end if;';begin
 definition:=pg_get_functiondef('public.nova_manual_accounts(text,jsonb)'::regprocedure);
 if position('member_intake_action' in definition)>0 and position('member-username-change' in definition)=0 then execute replace(definition,'''member-password-change''','''member-password-change'',''member-username-change''');elsif position('member_intake_action' in definition)=0 then execute regexp_replace(definition,'\mbegin\M',injection,'i');end if;
end $$;
do $$declare definition text;begin definition:=pg_get_functiondef('public.nova_manual_accounts(text,jsonb)'::regprocedure);if position('member-absence-list' in definition)=0 then execute replace(definition,'''member-username-change''','''member-username-change'',''member-absence-list'',''member-absence-save'',''member-absence-cancel''');end if;end $$;
create or replace function nova_evidence_private.member_exit_revoke() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.kind='players' and nova_evidence_private.is_current_nvsp(old.payload) and (TG_OP='DELETE' or not nova_evidence_private.is_current_nvsp(new.payload)) then
  update nova_evidence_private.member_links set active=false where player_key=old.key and active;
  update nova_evidence_private.manual_accounts set active=case when leader_email is null then false else active end,version=version+1,updated_at=now() where player_key=old.key;
  delete from nova_evidence_private.manual_sessions where account_id in(select account_id from nova_evidence_private.manual_accounts where player_key=old.key);
 end if;
 return null;
end $$;
revoke all on function nova_evidence_private.member_exit_revoke() from public,anon,authenticated;
drop trigger if exists member_exit_revoke on transfer_private.portal_records;
create trigger member_exit_revoke after update or delete on transfer_private.portal_records for each row execute function nova_evidence_private.member_exit_revoke();
commit;
