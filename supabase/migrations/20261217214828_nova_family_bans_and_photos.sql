-- Only the private worker supplies the ban list. An absent/incomplete list
-- cannot clear known bans. A ban is identified by snowflake, never by name.
begin;
set local lock_timeout='5s';
alter table nova_evidence_private.family_config add column bans_at timestamptz,
 add column can_ban boolean not null default false;
alter table nova_evidence_private.family_accounts add column discord_avatar text;
create table nova_evidence_private.family_bans(
 id text primary key check(id ~ '^[0-9]{17,20}$'), username text not null, display text not null,
 player_keys text[] not null default '{}'
);
alter table nova_evidence_private.family_bans enable row level security;
revoke all on nova_evidence_private.family_bans from public,anon,authenticated;
alter table nova_evidence_private.family_jobs drop constraint family_jobs_command_check,
 add constraint family_jobs_command_check check(command in ('rescan','rename','clear_nick','apply','set_role','ban'));

create function nova_evidence_private.family_banned_player(k text) returns boolean
 language sql stable set search_path='' as $$
 select exists(select from nova_evidence_private.family_bans b where k=any(b.player_keys))
$$;

create function nova_evidence_private.family_ban_directory() returns jsonb
 language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'username',b.username,'display',b.display,
  'players',(select coalesce(jsonb_agg(jsonb_build_object('key',k,'name',p.payload->>'name')),'[]')
    from unnest(b.player_keys) k left join transfer_private.portal_records p on p.kind='players' and p.key=k))
  order by lower(b.username)),'[]') from nova_evidence_private.family_bans b
$$;

create function nova_evidence_private.family_capture_bans(args jsonb) returns void
 language plpgsql set search_path='' as $$
declare bans jsonb:=args->'bans'; started timestamptz:=(args->>'started')::timestamptz;
begin
 if started is null or exists(select from nova_evidence_private.family_config where singleton and bans_at>=started) then return;end if;
 if jsonb_typeof(bans) is distinct from 'array' or args->'bansComplete' is distinct from 'true'::jsonb then
  update nova_evidence_private.family_config set can_ban=false where singleton and can_ban;
  return;
 end if;
 if exists(select from jsonb_array_elements(bans) e where coalesce(e->>'id','')!~'^[0-9]{17,20}$'
    or nullif(e->>'username','') is null or nullif(e->>'display','') is null)
   or (select count(distinct e->>'id') from jsonb_array_elements(bans) e)<>jsonb_array_length(bans)
  then return;end if;
 -- Capture approved links before the normal Discord departure clears them.
 insert into nova_evidence_private.family_bans as b(id,username,display,player_keys)
 select e->>'id',e->>'username',e->>'display',array(
   select f.player_key from nova_evidence_private.family_accounts f where f.id=e->>'id' and f.state='approved'
   union select a.player_key from nova_evidence_private.family_alts a where a.discord_id=e->>'id')
 from jsonb_array_elements(bans) e
 on conflict(id) do update set username=excluded.username,display=excluded.display
  where (b.username,b.display) is distinct from (excluded.username,excluded.display);
 delete from nova_evidence_private.family_bans b where not exists(select from jsonb_array_elements(bans) e where e->>'id'=b.id);
 update nova_evidence_private.family_config set bans_at=started,can_ban=args->'canBan' is not distinct from 'true'::jsonb where singleton;
end $$;
revoke all on function nova_evidence_private.family_banned_player(text),
 nova_evidence_private.family_ban_directory(),nova_evidence_private.family_capture_bans(jsonb) from public,anon,authenticated;

do $patch$
declare adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 jobs text:=pg_get_functiondef('nova_evidence_private.family_job_service(text,jsonb)'::regprocedure);
 queue text:=pg_get_functiondef('nova_evidence_private.family_cleanup(jsonb)'::regprocedure);
 profile text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 scan_at text:=$m$update nova_evidence_private.family_accounts f set state='left',player_key=null,revision=revision+1$m$;
 cleanup_at text:=$m$if cmd in ('set_role','rename','clear_nick','apply','rescan','progress') then$m$;
 guard_at text:=$m$if cmd='nvsp_mode' then$m$;
 read_at text:=$m$'catalog',cfg.catalog,'departures'$m$;
 popup_at text:=$m$jsonb_agg(value-'handle'-'aliases')$m$;
 job_at text:=$m$if cmd='set_role' then$m$;
 auth_at text:=$m$(job.command='set_role' or a.player_key is null$m$;
 profile_at text:=$m$result:=result||nova_evidence_private.family_profile_accounts(lower(args->>'staffEmail'),result->>'key');$m$;
begin
 if array_length(string_to_array(svc,scan_at),1)<>2 or array_length(string_to_array(adm,cleanup_at),1)<>2
  or array_length(string_to_array(adm,guard_at),1)<>2 or array_length(string_to_array(adm,read_at),1)<>2
  or array_length(string_to_array(adm,popup_at),1)<>2 or array_length(string_to_array(queue,job_at),1)<>2
  or array_length(string_to_array(jobs,auth_at),1)<>2 or array_length(string_to_array(profile,profile_at),1)<>2
 then raise exception 'Review Nova Family and profile dispatchers';end if;
 -- Retain a CDN path only while marked Quit game. No public profile changes.
 execute replace(svc,scan_at,$m$perform nova_evidence_private.family_capture_bans(args);
  -- A confirmed ban overrides the short grace period for new arrivals.
  update nova_evidence_private.family_accounts f set state='left',player_key=null,revision=revision+1
   where f.state<>'left' and exists(select from nova_evidence_private.family_bans b where b.id=f.id)
    and not exists(select from jsonb_array_elements(batch) x where x->>'id'=f.id);
  update nova_evidence_private.family_accounts f set discord_avatar=x.member->>'avatar'
   from jsonb_array_elements(batch) x(member)
   where f.quit_game and f.id=x.member->>'id' and f.joined_at=(x.member->>'joined_at')::timestamptz
    and f.discord_avatar is distinct from x.member->>'avatar';
  update nova_evidence_private.family_accounts f set discord_avatar=null
   where discord_avatar is not null and (not quit_game or not exists(select from jsonb_array_elements(batch) x where x->>'id'=f.id));
  $m$||scan_at);
 adm:=replace(adm,cleanup_at,$m$if cmd in ('ban','set_role','rename','clear_nick','apply','rescan','progress') then$m$);
 adm:=replace(adm,read_at,$m$'bans',nova_evidence_private.family_ban_directory(),'bansAt',cfg.bans_at,'canBan',cfg.can_ban,$m$||read_at);
 adm:=replace(adm,popup_at,$m$jsonb_agg((value-'handle'-'aliases')||jsonb_build_object('discordBanned',nova_evidence_private.family_banned_player(value->>'key')))$m$);
 execute replace(adm,guard_at,$m$if cmd in ('approve','add_alt') and (nova_evidence_private.family_banned_player(body->>'player')
    or exists(select from nova_evidence_private.family_bans b where b.id=args->>'id')) then
    return '{"discordBanned":true}';end if;
 $m$||guard_at);
 -- Reuse the owner's expiring, single-use job ticket. The browser cannot
 -- supply a URL, arbitrary target, message deletion period or ban list.
 execute replace(queue,job_at,$m$if cmd='ban' then
   if not cfg.can_ban or cfg.bans_at is null or cfg.bans_at<now()-interval '5 minutes' or not a.reachable or a.protected
    or body->'change' is distinct from jsonb_build_object('id',a.id,'username',a.username,'confirmed',true)
    then return '{"invalid":true}';end if;
  elsif cmd='set_role' then$m$);
 execute replace(jobs,auth_at,$m$(job.command<>'ban' or (a.reachable and not a.protected and c.can_ban
     and job.details->'change'=jsonb_build_object('id',a.id,'username',a.username,'confirmed',true))) and
    (job.command in ('ban','set_role') or a.player_key is null$m$);
 -- A staff profile receives a boolean only. No Discord identity or ban reason.
 execute replace(profile,profile_at,profile_at||$m$
  if exists(select from nova_evidence_private.hub_staff h where h.email=lower(args->>'staffEmail') and h.status='active')
    and nova_evidence_private.family_banned_player(result->>'key') then
    result:=result||'{"discordBanned":true}'::jsonb;
  end if;$m$);
end $patch$;
commit;
