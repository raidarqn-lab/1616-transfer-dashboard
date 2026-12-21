-- Enrich only the authorized list. Keep the per-login mutation, audit and
-- optimistic locking contract independent of roster names and passwords.
create function nova_evidence_private.leadership_login_directory(owner_email text, is_owner boolean)
returns table(login text, entry jsonb)
language sql stable security invoker set search_path='' as $$
  select d.login, d.entry || jsonb_build_object(
    'playerKey',p.key,'playerName',p.payload->>'name',
    'rosterAlliance',p.payload->>'alliance',
    'rosterRank',case when p.payload->>'allianceRank' ~ '^R[1-5]$' then p.payload->>'allianceRank' end,
    'r3Plus',coalesce(p.payload->>'allianceRank'='R3' and designation.enabled,false)
  ) || case when is_owner and m.account_id is not null then jsonb_build_object(
    'username',m.username,
    'passwordLogin',coalesce(nova_evidence_private.manual_identity(m.account_id)->>'leaderEmail'=d.login,false)
  ) else '{}'::jsonb end
  from nova_evidence_private.leadership_directory(owner_email,is_owner) d
  left join nova_evidence_private.admin_identities i on i.email=d.login and not (d.entry->>'transferOnly')::boolean
  left join transfer_private.portal_records p on p.kind='players' and p.key=i.player_key
    and coalesce(p.payload->>'status','')<>'deleted' and coalesce(p.payload->>'deleted','false')<>'true'
    and nullif(p.payload->>'mergedInto','') is null
  left join nova_evidence_private.r3_plus designation on designation.player_key=p.key
  left join nova_evidence_private.manual_accounts m on is_owner and m.account_type='standard'
    and m.player_key=p.key and nova_evidence_private.is_current_nvsp(p.payload)
    and (m.leader_email is null or exists(select 1 from nova_evidence_private.admin_identities a
      where a.email=m.leader_email and a.player_key=p.key))
$$;
revoke all on function nova_evidence_private.leadership_login_directory(text,boolean)
  from public,anon,authenticated,service_role;

do $migration$
declare
  fn regprocedure := 'nova_evidence_private.leadership_permissions(text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(fn);
  anchor text := 'from nova_evidence_private.leadership_directory(owner_email,is_owner);';
begin
  if cardinality(string_to_array(definition,anchor))<>2 then
    raise exception 'Unexpected leadership list query';
  end if;
  execute replace(definition,anchor,'from nova_evidence_private.leadership_login_directory(owner_email,is_owner);');
end
$migration$;
