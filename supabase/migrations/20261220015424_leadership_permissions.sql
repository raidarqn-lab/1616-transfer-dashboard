-- A delegated access administrator never gets accounts_manage, a master role,
-- password management, or permission to appoint other administrators.
alter table nova_evidence_private.hub_staff
  add column leadership_admin boolean not null default false,
  add column access_suspended boolean not null default false;

-- The roster sync can remove eligibility and later restore it. A manual
-- revocation must survive that round trip, and Admin must never auto-restore.
create function nova_evidence_private.guard_leadership_status()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.access_suspended then new.status := 'revoked'; end if;
  if new.status <> 'active' then new.leadership_admin := false; end if;
  return new;
end $$;
revoke all on function nova_evidence_private.guard_leadership_status() from public,anon,authenticated,service_role;
create trigger guard_leadership_status before insert or update of status,leadership_admin,access_suspended
  on nova_evidence_private.hub_staff for each row execute function nova_evidence_private.guard_leadership_status();

-- Only the owner sees protected accounts and independent Transfer logins.
-- Use a snapshot token so a stale dialog cannot silently undo either grant.
create function nova_evidence_private.leadership_directory(owner_email text, is_owner boolean)
returns table(login text, entry jsonb)
language sql stable security invoker set search_path='' as $$
  with directory as (
    select coalesce(h.email,t.key) as email, h.email is not null as linked,
      coalesce(h.role,'r4') as role, coalesce(h.status,'revoked') as status,
      coalesce(h.alliances,'["NvSP"]'::jsonb) as alliances, h.bounties,h.events,h.announcements,
      h.accounts_manage, h.leadership_admin, h.updated_at, t.revision,t.payload,
      coalesce(nova_evidence_private.admin_name(h.email),'Leadership') as display_name
    from nova_evidence_private.hub_staff h
    full join (select key,payload,revision from transfer_private.portal_records
               where kind='access' and payload->>'role' in ('lead','support')) t on t.key=h.email
    where is_owner or (h.role in ('r4','alliance_admin') and h.email<>owner_email
                       and not h.accounts_manage and not h.leadership_admin)
  )
  select email, jsonb_build_object(
    'email',email,'displayName',case when linked then display_name else coalesce(nullif(payload->>'name',''),'Leadership') end,
    'role',role,'alliances',alliances,'status',status,'bounties',coalesce(bounties,false),
    'events',coalesce(events,false),'announcements',coalesce(announcements,false),
    'accountsManage',coalesce(accounts_manage,false),'leadershipAdmin',coalesce(leadership_admin,false),
    'transferAccess',email=owner_email or coalesce(payload->>'status'='active',false),
    'transferOnly',not linked,
    'accessVersion',md5(jsonb_build_array(email,role,status,alliances,bounties,events,announcements,
      accounts_manage,leadership_admin,extract(epoch from updated_at),revision,payload->>'role',payload->>'status')::text)
  ) from directory
$$;
revoke all on function nova_evidence_private.leadership_directory(text,boolean) from public,anon,authenticated,service_role;

create function nova_evidence_private.leadership_permissions(action text,args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  actor text := lower(args->>'staffEmail');
  target text := lower(trim(coalesce(args->>'email','')));
  owner_email text;
  is_owner boolean;
  me nova_evidence_private.hub_staff;
  current_entry jsonb;
  desired_role text;
  hub_on boolean;
  admin_on boolean;
  transfer_on boolean;
  transfer_before boolean;
  result jsonb;
begin
  if action='hub-staff-list' then
    select lower(admin_email) into owner_email from transfer_private.portal_control where singleton;
    select * into me from nova_evidence_private.hub_staff where email=actor;
  else
    -- Same lock order as the Transfer Portal. Recheck both the administrator
    -- and the target inside the write transaction.
    select lower(admin_email) into owner_email from transfer_private.portal_control where singleton for update;
    select * into me from nova_evidence_private.hub_staff where email=actor for update;
    perform 1 from nova_evidence_private.hub_staff where email=target for update;
    perform 1 from transfer_private.portal_records where kind='access' and key=target for update;
  end if;
  is_owner := coalesce(actor=owner_email and me.role='master' and me.accounts_manage,false);
  if owner_email is null or me.status is distinct from 'active' or not (is_owner or me.leadership_admin) then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if action='hub-staff-list' then
    select coalesce(jsonb_agg(entry order by lower(entry->>'displayName'),login),'[]') into result
      from nova_evidence_private.leadership_directory(owner_email,is_owner);
    return jsonb_build_object('staff',result);
  end if;
  if target=owner_email or target=actor or length(target)>254
     or target !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or coalesce((args->>'accountsManage')::boolean,false) then
    raise exception 'Protected account' using errcode='42501';
  end if;
  select entry into current_entry from nova_evidence_private.leadership_directory(owner_email,true) where login=target;
  if not is_owner and (current_entry is null or (current_entry->>'transferOnly')::boolean
      or current_entry->>'role' not in ('r4','alliance_admin')
      or (current_entry->>'accountsManage')::boolean or (current_entry->>'leadershipAdmin')::boolean
      or coalesce((args->>'leadershipAdmin')::boolean,false)) then
    raise exception 'Protected account' using errcode='42501';
  end if;
  -- Older pages assumed any HTTP success meant the change was saved.
  if not (args ? 'expectedVersion') then raise exception 'Reload the portal before saving'; end if;
  if (current_entry->>'accessVersion') is distinct from (args->>'expectedVersion') then
    return '{"ok":false,"conflict":true}'::jsonb;
  end if;
  transfer_before := coalesce((current_entry->>'transferAccess')::boolean,false);
  if action='hub-staff-save' then
    desired_role := args->>'role';
    hub_on := (args->>'hubAccess')::boolean;
    admin_on := (args->>'leadershipAdmin')::boolean;
    transfer_on := (args->>'transferAccess')::boolean;
    if hub_on is null or admin_on is null or transfer_on is null or desired_role is null
       or (admin_on and not hub_on) or (current_entry is null and not hub_on and not transfer_on)
       or (case when current_entry->>'role'='master' then desired_role<>'master'
                else desired_role not in ('r4','alliance_admin') end) then
      raise exception 'Invalid permissions';
    end if;
    if jsonb_typeof(args->'alliances') is distinct from 'array' or jsonb_array_length(args->'alliances') not between 1 and 20
       or exists(select 1 from jsonb_array_elements(args->'alliances') a
                 where jsonb_typeof(a)<>'string' or length(trim(a#>>'{}')) not between 1 and 32) then
      raise exception 'Invalid alliances';
    end if;
  elsif action in ('hub-staff-revoke','hub-staff-restore') and current_entry is not null then
    hub_on := action='hub-staff-restore';
    transfer_on := transfer_before and not coalesce((args->>'revokeTransfer')::boolean,false);
    admin_on := false;
    desired_role := current_entry->>'role';
    args := current_entry || jsonb_build_object('hubAccess',hub_on,'transferAccess',transfer_on,'leadershipAdmin',false);
  else
    raise exception 'Invalid action';
  end if;
  if target like '%@members.join1616.invalid' and (transfer_on or current_entry is null
      or (hub_on and not exists(select 1 from nova_evidence_private.roster_leadership_access r
          where r.email=target and r.eligible and nova_evidence_private.roster_leader_eligible(r.account_id)))) then
    raise exception 'Ineligible roster login';
  end if;
  if hub_on or (current_entry is not null and not (current_entry->>'transferOnly')::boolean) then
    insert into nova_evidence_private.hub_staff as h
      (email,role,alliances,bounties,events,announcements,accounts_manage,status,updated_by,leadership_admin,access_suspended)
    values(target,desired_role,args->'alliances',coalesce((args->>'bounties')::boolean,false),
      coalesce((args->>'events')::boolean,false),coalesce((args->>'announcements')::boolean,false),
      false,case when hub_on then 'active' else 'revoked' end,actor,admin_on,not hub_on)
    on conflict(email) do update set role=excluded.role,alliances=excluded.alliances,bounties=excluded.bounties,
      events=excluded.events,announcements=excluded.announcements,status=excluded.status,
      updated_by=actor,updated_at=clock_timestamp(),leadership_admin=admin_on,access_suspended=not hub_on
    where current_entry is not null and not (current_entry->>'transferOnly')::boolean;
    if not found then raise exception 'Account changed'; end if;
  end if;
  if transfer_on<>transfer_before then
    if transfer_on then
      insert into transfer_private.portal_records as t(kind,key,payload)
      values('access',target,'{"name":"Leadership","role":"lead","status":"active"}')
      on conflict(kind,key) do update set payload=t.payload||'{"status":"active"}'::jsonb,revision=t.revision+1
        where t.payload->>'role' in ('support','lead');
    else
      update transfer_private.portal_records set payload=payload||'{"status":"disabled"}'::jsonb,revision=revision+1
        where kind='access' and key=target;
    end if;
    if not found then raise exception 'Transfer access changed'; end if;
    update transfer_private.portal_control set revision=revision+1 where singleton;
  end if;
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
    values(actor,action,target,jsonb_build_object('previous',current_entry,'role',desired_role,'alliances',args->'alliances',
      'bounties',args->'bounties','events',args->'events','announcements',args->'announcements',
      'hubAccess',hub_on,'transferAccess',transfer_on,'leadershipAdmin',admin_on));
  return '{"ok":true}'::jsonb;
end $$;
revoke all on function nova_evidence_private.leadership_permissions(text,jsonb) from public,anon,authenticated,service_role;

-- Keep the existing service-only boundary. The Edge Function supplies the
-- verified staffEmail, never the request body's identity.
do $migration$
declare
  dispatcher regprocedure := 'public.nova_hub_store(text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(dispatcher);
  anchor text := $anchor$ if action='hub-content-list' and args->>'kind'='nvsp-alliance-tech' then$anchor$;
  addition text := $route$ if action in ('hub-staff-list','hub-staff-save','hub-staff-revoke','hub-staff-restore') then
  return nova_evidence_private.leadership_permissions(action,args);
 end if;
 if action='hub-access' then
  return nova_evidence_private.hub_before_custom_recurrence(action,args) ||
    jsonb_build_object('leadershipAdmin',exists(select 1 from nova_evidence_private.hub_staff h
      where h.email=lower(args->>'staffEmail') and h.status='active' and h.leadership_admin));
 end if;
$route$;
begin
  if has_function_privilege('anon',dispatcher,'execute') or has_function_privilege('authenticated',dispatcher,'execute')
     or not has_function_privilege('service_role',dispatcher,'execute')
     or not exists(select 1 from pg_proc where oid=dispatcher and prosecdef and md5(prosrc)='946bb4b85d660b70382540d66ebc9115')
     or cardinality(string_to_array(definition,anchor))<>2 then
    raise exception 'Unexpected Hub dispatcher or privileges';
  end if;
  execute replace(definition,anchor,addition||anchor);
end
$migration$;
