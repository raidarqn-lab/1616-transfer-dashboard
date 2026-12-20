-- Master is a Hub role. Never turn it into the accounts_manage owner flag.
-- All actor addresses below come from the existing verified service dispatchers.
create function nova_evidence_private.is_hub_master(actor text)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from nova_evidence_private.hub_staff h
    where h.email=actor and h.role='master' and h.status='active' and not h.access_suspended)
$$;

-- The immutable owner key is the same one pinned in hub_admin_owner_only.
-- Require both the configured owner and its current, active account privileges.
create function nova_evidence_private.is_raid_owner(actor text)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from nova_evidence_private.hub_staff h
    join transfer_private.portal_control c on c.singleton and lower(c.admin_email)=h.email
    where h.email=actor and h.accounts_manage and nova_evidence_private.is_hub_master(h.email)
      and sha256(convert_to(h.email,'UTF8'))=decode('e8378c0f560c7e06c366014a5e0e1c925a1c0831d79957ceca54627b92f4819c','hex'))
$$;

-- Only the two member intake operations use this check. Read and write access
-- for other Masters is limited to current, regular NvSP member logins.
create function nova_evidence_private.hub_login_allowed(
  actor text, subject_id uuid, subject_player text, subject_email text)
returns boolean language sql stable security invoker set search_path='' as $$
  select nova_evidence_private.is_raid_owner(actor) or (
    nova_evidence_private.is_hub_master(actor)
    and subject_player is not null and subject_email is null
    and exists(select from transfer_private.portal_records p
      where p.kind='players' and p.key=subject_player
        and nova_evidence_private.is_current_nvsp(p.payload)
        and upper(coalesce(p.payload->>'allianceRank','')) not in ('R4','R5'))
    and not exists(select from nova_evidence_private.manual_accounts m
      where (m.account_id=subject_id or m.player_key=subject_player)
        and (m.account_type is distinct from 'standard' or m.leader_email is not null))
    and not exists(select from nova_evidence_private.admin_identities i
      join nova_evidence_private.hub_staff h using(email) where i.player_key=subject_player)
    and not exists(select from nova_evidence_private.roster_leadership_access r
      where r.player_key=subject_player or r.account_id=subject_id
        or exists(select from nova_evidence_private.member_links l
          where l.player_key=subject_player and l.account_id=r.account_id))
  )
$$;
revoke all on function nova_evidence_private.is_hub_master(text),
  nova_evidence_private.is_raid_owner(text),
  nova_evidence_private.hub_login_allowed(text,uuid,text,text)
  from public, anon, authenticated, service_role;

-- Only edit the reviewed authorization clauses. Preserve the RPCs, their ACLs,
-- audit actors and revision checks. Discord and manual account RPCs are unchanged.
do $migration$
declare
  patch record;
  fn regprocedure;
  definition text;
  prior regprocedure;
begin
  for patch in select * from (values
    ('public.nova_hub_store(text,jsonb)','3bee2cac93998595aa8d764f875e883e',
     $old$jsonb_build_object('leadershipAdmin',exists$old$,
     $new$jsonb_build_object('raidOnly',nova_evidence_private.is_raid_owner(lower(args->>'staffEmail')),
      'leadershipAdmin',exists$new$),
    ('public.nova_hub_store(text,jsonb)','3bee2cac93998595aa8d764f875e883e',
     $old$if action='hub-content-list' and args->>'kind'='lw-field-legend' then$old$,
     $new$if args->>'kind'='raid-only' then
  if not nova_evidence_private.is_raid_owner(lower(args->>'staffEmail')) then
    raise exception 'Access denied' using errcode='42501';
  end if;
  -- Add private tool operations here, after rechecking the owner on every call.
  if action='hub-content-list' and args->>'operation'='index' then
    return '{"allowed":true,"tools":[]}'::jsonb;
  end if;
  raise exception 'Unsupported private operation' using errcode='42501';
 end if;
 if action='hub-content-list' and args->>'kind'='lw-field-legend' then$new$),
    ('public.nova_hub_store(text,jsonb)','3bee2cac93998595aa8d764f875e883e',
     $old$where h.email=lower(args->>'staffEmail') and h.status='active' and h.accounts_manage$old$,
     $new$where h.email=lower(args->>'staffEmail') and nova_evidence_private.is_hub_master(h.email)$new$),
    ('nova_evidence_private.leadership_permissions(text,jsonb)','350aed0ced7d3689c231a78e7332b0fe',
     $old$not (is_owner or me.leadership_admin)$old$,
     $new$not (is_owner or me.leadership_admin or nova_evidence_private.is_hub_master(actor))$new$),
    ('nova_evidence_private.member_intake_action(text,jsonb)','31f8a826afe93e1b443919e30b087cb6',
     $old$if not exists(select 1 from nova_evidence_private.hub_staff where email=actor and status='active' and role='master' and accounts_manage) then return '{"error":"access_denied"}';end if;$old$,
     $new$if not nova_evidence_private.is_hub_master(actor) then return '{"error":"access_denied"}';end if;$new$),
    ('nova_evidence_private.member_intake_action(text,jsonb)','31f8a826afe93e1b443919e30b087cb6',
     $old$from transfer_private.portal_records r left join nova_evidence_private.manual_accounts a1 on a1.player_key=r.key where r.kind='players' and nova_evidence_private.is_current_nvsp(r.payload);$old$,
     $new$from transfer_private.portal_records r left join nova_evidence_private.manual_accounts a1 on a1.player_key=r.key where r.kind='players' and nova_evidence_private.is_current_nvsp(r.payload)
     and nova_evidence_private.hub_login_allowed(actor,a1.account_id,r.key,null);$new$),
    ('nova_evidence_private.member_intake_action(text,jsonb)','31f8a826afe93e1b443919e30b087cb6',
     $old$select * into a from nova_evidence_private.manual_accounts where player_key=player for update;$old$,
     $new$select * into a from nova_evidence_private.manual_accounts where player_key=player for update;
  if not nova_evidence_private.hub_login_allowed(actor,a.account_id,player,a.leader_email) then
   return '{"error":"access_denied"}';
  end if;$new$)
  ) as changes(signature,digest,old_sql,new_sql) order by signature loop
    fn := patch.signature::regprocedure;
    if prior is distinct from fn then
      if prior is not null then execute definition; end if;
      if has_function_privilege('anon',fn,'execute') or has_function_privilege('authenticated',fn,'execute')
         or has_function_privilege('service_role',fn,'execute') <> (patch.signature like 'public.%')
         or not exists(select from pg_proc where oid=fn and md5(prosrc)=patch.digest)
      then raise exception 'Unexpected function or grants for %',fn; end if;
      definition := pg_get_functiondef(fn);
      prior := fn;
    end if;
    if cardinality(string_to_array(definition,patch.old_sql))<>2 then
      raise exception 'Unexpected authorization clause in %',fn;
    end if;
    definition := replace(definition,patch.old_sql,patch.new_sql);
  end loop;
  execute definition;
end
$migration$;
