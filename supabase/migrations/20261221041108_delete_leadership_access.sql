-- Permanent access removal is owner-only. A player is the same group shown
-- in the directory, including revoked entries. Unlinked logins stand alone.
create function nova_evidence_private.delete_leadership_access(args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  actor text := lower(args->>'staffEmail');
  target text := lower(trim(args->>'email'));
  owner_email text;
  player text;
  expected jsonb := args->'expectedAccess';
  snapshot jsonb;
  affected text[];
  previous jsonb;
  conflict constant jsonb := '{"ok":false,"conflict":true}';
begin
  select lower(admin_email) into owner_email from transfer_private.portal_control where singleton for update;
  perform 1 from nova_evidence_private.hub_staff where email=actor and email=owner_email
    and role='master' and accounts_manage and status='active' and not access_suspended for update;
  if not found or target=owner_email then raise exception 'Access denied' using errcode='42501'; end if;
  if args->'confirmed' is distinct from 'true'::jsonb or jsonb_typeof(expected) is distinct from 'object'
     or target is null or not (expected ? target) or args->>'expectedVersion' is null then
    raise exception 'Confirm leadership access deletion';
  end if;

  -- Serialize with claims, roster changes and other permission editors.
  select entry->>'playerKey' into player from nova_evidence_private.leadership_login_directory(owner_email,true)
    where login=target;
  if not found then return conflict; end if;
  if player is not null then
    perform pg_advisory_xact_lock(hashtextextended('roster-leadership:'||player,0));
    perform 1 from nova_evidence_private.leader_invitations where player_key=player for update;
  end if;
  perform 1 from nova_evidence_private.hub_staff where expected ? email order by email for update;
  perform 1 from transfer_private.portal_records where kind='access' and expected ? key order by key for update;
  perform 1 from nova_evidence_private.admin_identities where expected ? email order by email for update;
  perform 1 from nova_evidence_private.verified_leader_logins
    where player_key=player or expected ? primary_email or expected ? roster_email or expected ? google_alias for update;

  -- Derive the entire set on the server. Never use client-supplied keys as
  -- deletion targets. Refuse stale tabs, partial lists and reassigned logins.
  select array_agg(login order by login),
    jsonb_object_agg(login,jsonb_build_object('version',entry->>'accessVersion','playerKey',entry->>'playerKey',
      'primaryLogin',entry->>'primaryLogin','username',entry->>'username','linkedUsername',entry#>>'{linkedPassword,username}')),
    jsonb_agg(entry - 'linkedPassword' - 'username' order by login)
    into affected,snapshot,previous
    from nova_evidence_private.leadership_login_directory(owner_email,true)
    where (player is null and login=target) or entry->>'playerKey'=player;
  if snapshot is distinct from expected or snapshot->target->>'version' is distinct from args->>'expectedVersion'
     or snapshot->target->>'playerKey' is distinct from player then return conflict; end if;
  if owner_email=any(affected)
    or exists(select 1 from nova_evidence_private.hub_staff where email=any(affected) and accounts_manage)
    or exists(select 1 from nova_evidence_private.admin_identities where email=owner_email and player_key=player)
    or exists(select 1 from nova_evidence_private.verified_leader_logins v
      where (v.player_key=player or v.primary_email=any(affected) or v.roster_email=any(affected) or v.google_alias=any(affected))
      and (v.player_key is distinct from player or not (v.primary_email=any(affected) and v.roster_email=any(affected)
        and (v.google_alias is null or v.google_alias=any(affected))) or target in (v.google_alias,v.roster_email) and target<>v.primary_email))
    then raise exception 'Protected account' using errcode='42501'; end if;

  update nova_evidence_private.leader_invitations set revoked_at=clock_timestamp()
    where player_key=player and claimed_at is null and revoked_at is null and expires_at>now();
  delete from nova_evidence_private.verified_leader_logins where player_key=player;
  delete from transfer_private.portal_records where kind='access' and key=any(affected) and payload->>'role' in ('lead','support');
  if found then update transfer_private.portal_control set revision=revision+1 where singleton; end if;
  -- Keep the roster mapping so sync cannot recreate the initial grant. Keep
  -- account credentials, historical attribution, player profiles and audit.
  delete from nova_evidence_private.hub_staff where email=any(affected);
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
    values(actor,'hub-staff-delete',target,jsonb_build_object('playerKey',player,'previous',previous));
  return '{"ok":true}'::jsonb;
end $$;
revoke all on function nova_evidence_private.delete_leadership_access(jsonb) from public,anon,authenticated,service_role;

-- Keep the existing service-only RPC and its verified staff identity.
do $migration$
declare
  dispatcher regprocedure := 'public.nova_hub_store(text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(dispatcher);
  anchor text := $anchor$ if action in ('hub-staff-list','hub-staff-save','hub-staff-revoke','hub-staff-restore') then$anchor$;
  addition text := $route$ if action='hub-staff-delete' then
  return nova_evidence_private.delete_leadership_access(args);
 end if;
$route$;
begin
  if has_function_privilege('anon',dispatcher,'execute') or has_function_privilege('authenticated',dispatcher,'execute')
     or not has_function_privilege('service_role',dispatcher,'execute')
     or not exists(select 1 from pg_proc where oid=dispatcher and prosecdef)
     or cardinality(string_to_array(definition,anchor))<>2 then raise exception 'Check Hub dispatcher and privileges'; end if;
  execute replace(definition,anchor,addition||anchor);
end
$migration$;
