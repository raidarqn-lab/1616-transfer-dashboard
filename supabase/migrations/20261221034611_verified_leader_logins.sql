-- Only a reviewed, explicit binding can share permissions. Never discover
-- equivalent accounts from names, prior usernames, or a mutable player link.
create table nova_evidence_private.verified_leader_logins (
  player_key text primary key,
  member_id uuid not null unique references nova_evidence_private.manual_accounts(account_id),
  roster_email text not null unique references nova_evidence_private.hub_staff(email),
  primary_email text not null unique references nova_evidence_private.hub_staff(email),
  google_alias text unique references nova_evidence_private.hub_staff(email),
  tool_id uuid unique references nova_evidence_private.manual_accounts(account_id),
  tool_type text check(tool_type in ('applicant_messenger','leadership_report')),
  check ((tool_id is null)=(tool_type is null)),
  check (member_id is distinct from tool_id),
  check (google_alias is null or google_alias not in (primary_email,roster_email))
);
alter table nova_evidence_private.verified_leader_logins enable row level security;
revoke all on nova_evidence_private.verified_leader_logins from public,anon,authenticated,service_role;

-- Re-evaluate active grants, roster eligibility and both player links on each
-- request. Neither delegated admins nor a new account reusing a name can bind.
create function nova_evidence_private.current_leader_login(v nova_evidence_private.verified_leader_logins)
returns text language sql stable security invoker set search_path='' as $$
  select h.email from nova_evidence_private.hub_staff h
    join nova_evidence_private.admin_identities i on i.email=h.email and i.player_key=v.player_key
    join nova_evidence_private.roster_leadership_access r on r.email=v.roster_email
      and r.account_id=v.member_id and r.player_key=v.player_key and r.eligible
    join nova_evidence_private.hub_staff s on s.email=r.email and s.status='active' and not s.access_suspended
    join nova_evidence_private.admin_identities a on a.email=r.email and a.player_key=v.player_key
    join nova_evidence_private.manual_accounts m on m.account_id=r.account_id and m.player_key=v.player_key
      and m.account_type='standard' and m.active and m.leader_email is null
    where h.email=v.primary_email and h.status='active' and not h.access_suspended
      and nova_evidence_private.roster_leader_eligible(m.account_id)
$$;

alter function nova_evidence_private.manual_identity(uuid) rename to manual_identity_before_verified_logins;
create function nova_evidence_private.manual_identity(account uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
  result jsonb := nova_evidence_private.manual_identity_before_verified_logins(account);
  v nova_evidence_private.verified_leader_logins;
  principal text;
begin
  if result is null then return null; end if;
  select * into v from nova_evidence_private.verified_leader_logins where member_id=account or tool_id=account;
  if not found then return result; end if;
  principal:=nova_evidence_private.current_leader_login(v);
  if account=v.member_id then
    if result->>'leaderEmail' is distinct from v.roster_email or result->>'playerRef' is distinct from v.player_key then
      principal:=null;
    end if;
  elsif result->>'role' is distinct from v.tool_type then
    return result - 'leaderEmail';
  end if;
  if principal is null then return (result-'leaderEmail')||'{"rosterLeadership":false}'::jsonb; end if;
  if v.tool_id is not null and exists(select 1 from nova_evidence_private.manual_accounts t
    where t.account_id=v.tool_id and t.account_type=v.tool_type and t.active) then
    result:=result||jsonb_build_object('role',v.tool_type);
  end if;
  return result||jsonb_build_object('leaderEmail',principal,'rosterLeadership',true);
end $$;

-- Called by the existing service dispatcher after Google verification only.
create function nova_evidence_private.verified_google_login(verified_email text) returns text
language sql stable security invoker set search_path='' as $$
  select case when v.google_alias is null then verified_email
    when h.status='active' and not h.access_suspended and i.player_key=v.player_key
      then nova_evidence_private.current_leader_login(v) end
  from (select lower(verified_email) as email) e
  left join nova_evidence_private.verified_leader_logins v on v.google_alias=e.email
  left join nova_evidence_private.hub_staff h on h.email=v.google_alias
  left join nova_evidence_private.admin_identities i on i.email=h.email
$$;

-- Password-only reset of one confirmed, active tool credential. Preserve type,
-- username, display name, Hub grants and every other credential and session.
create function nova_evidence_private.reset_linked_login(args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  actor text:=lower(args->>'staffEmail');
  a nova_evidence_private.manual_accounts;
begin
  if not nova_evidence_private.is_raid_owner(actor) then return '{"error":"access_denied"}'; end if;
  select m.* into a from nova_evidence_private.manual_accounts m
    join nova_evidence_private.verified_leader_logins v on m.account_id=v.tool_id and m.account_type=v.tool_type
    where m.account_id=(args->>'accountId')::uuid and v.player_key=args->>'playerKey' and m.active
      and m.username=args->>'username' and m.version=(args->>'version')::bigint
      and nova_evidence_private.current_leader_login(v) is not null for update of m;
  if not found then return '{"error":"account_changed"}'; end if;
  if coalesce(args->>'hash','') !~ '^[a-f0-9]{64}$' or coalesce(args->>'salt','') !~ '^[a-f0-9]{64}$'
    then raise exception 'Invalid password format'; end if;
  update nova_evidence_private.manual_accounts set password_hash=args->>'hash',password_salt=args->>'salt',
    version=version+1,updated_by=actor,updated_at=clock_timestamp() where account_id=a.account_id;
  delete from nova_evidence_private.manual_sessions where account_id=a.account_id;
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail) values(actor,'hub-login-linked-reset',
    a.account_id::text,jsonb_build_object('username',a.username,'playerKey',args->>'playerKey','accountType',a.account_type));
  return jsonb_build_object('ok',true,'id',a.account_id,'username',a.username,'playerName',a.display_name);
end $$;
revoke all on function nova_evidence_private.manual_identity(uuid),
  nova_evidence_private.manual_identity_before_verified_logins(uuid),
  nova_evidence_private.current_leader_login(nova_evidence_private.verified_leader_logins),
  nova_evidence_private.verified_google_login(text),nova_evidence_private.reset_linked_login(jsonb)
  from public,anon,authenticated,service_role;

create or replace function nova_evidence_private.leadership_login_directory(owner_email text, is_owner boolean)
returns table(login text, entry jsonb)
language sql stable security invoker set search_path='' as $$
  select d.login, d.entry || jsonb_build_object(
    'playerKey',p.key,'playerName',p.payload->>'name',
    'rosterAlliance',p.payload->>'alliance',
    'rosterRank',case when p.payload->>'allianceRank' ~ '^R[1-5]$' then p.payload->>'allianceRank' end,
    'r3Plus',coalesce(p.payload->>'allianceRank'='R3' and designation.enabled,false)
  ) || case when is_owner and v.player_key is not null then jsonb_build_object(
    'primaryLogin',v.primary_email,
    'linkedPassword',case when t.account_id is not null then jsonb_build_object(
      'id',t.account_id,'username',t.username,'version',t.version,'active',t.active,
      'accountType',t.account_type,'playerKey',v.player_key,'playerName',p.payload->>'name') end
  ) else '{}'::jsonb end || case when is_owner and m.account_id is not null then jsonb_build_object(
    'username',m.username,
    'passwordLogin',coalesce(nova_evidence_private.manual_identity(m.account_id)->>'leaderEmail'=d.login,false)
  ) else '{}'::jsonb end
  from nova_evidence_private.leadership_directory(owner_email,is_owner) d
  left join nova_evidence_private.admin_identities i on i.email=d.login and not (d.entry->>'transferOnly')::boolean
  left join transfer_private.portal_records p on p.kind='players' and p.key=i.player_key
    and coalesce(p.payload->>'status','')<>'deleted' and coalesce(p.payload->>'deleted','false')<>'true'
    and nullif(p.payload->>'mergedInto','') is null
  left join nova_evidence_private.verified_leader_logins v on p.key=v.player_key
    and d.login in (v.primary_email,v.roster_email,v.google_alias)
  left join nova_evidence_private.manual_accounts t on is_owner and t.account_id=v.tool_id and t.account_type=v.tool_type
  left join nova_evidence_private.r3_plus designation on designation.player_key=p.key
  left join nova_evidence_private.manual_accounts m on is_owner and m.account_type='standard'
    and m.player_key=p.key and nova_evidence_private.is_current_nvsp(p.payload)
    and (m.leader_email is null or exists(select 1 from nova_evidence_private.admin_identities a
      where a.email=m.leader_email and a.player_key=p.key))
  where is_owner or v.player_key is null or d.login=v.primary_email
$$;

do $patch$
declare
  fn regprocedure := 'public.nova_manual_accounts(text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(fn);
  marker text := ' if action=''applicant-messenger-list'' then';
  addition text := $route$ if action='verified-google-login' then
    return jsonb_build_object('email',nova_evidence_private.verified_google_login(args->>'verifiedEmail'));
  end if;
  if action='hub-login-linked-reset' then return nova_evidence_private.reset_linked_login(args); end if;
$route$;
begin
  if has_function_privilege('anon',fn,'execute') or has_function_privilege('authenticated',fn,'execute')
    or not has_function_privilege('service_role',fn,'execute') or cardinality(string_to_array(definition,marker))<>2
    or not exists(select 1 from pg_proc where oid=fn and prosecdef) then raise exception 'Check manual RPC grants and dispatcher'; end if;
  execute replace(definition,marker,addition||marker);
end $patch$;

-- Linked aliases must not give delegated editors a second way to modify
-- protected grants. Only the primary permission record is editable.
do $protect$
declare
  definition text:=pg_get_functiondef('nova_evidence_private.leadership_permissions(text,jsonb)'::regprocedure);
  marker text:='  if target=owner_email or target=actor';
  addition text:=$check$  if exists(select 1 from nova_evidence_private.verified_leader_logins v
    where target in (v.roster_email,v.google_alias) and target<>v.primary_email) then
    raise exception 'Protected account' using errcode='42501';
  end if;
$check$;
begin
  if cardinality(string_to_array(definition,marker))<>2 then raise exception 'Check permission guard'; end if;
  execute replace(definition,marker,addition||marker);
end $protect$;
