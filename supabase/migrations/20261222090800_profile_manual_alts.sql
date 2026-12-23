-- Manual game accounts share the Desk graph, with no Discord or access writes.
begin;
set local lock_timeout='3s';
create function nova_evidence_private.profile_alt_controls(actor text)
returns jsonb language sql stable set search_path='' as $$
 select case when exists(select from nova_evidence_private.family_config c
  join nova_evidence_private.hub_staff h on h.email=c.owner_email
  where c.singleton and h.email=actor and h.role='master' and h.status='active' and h.accounts_manage)
 then jsonb_build_object('canManageAlts',true,'altRevision',coalesce((
  select revision from transfer_private.portal_records where kind='shared' and key='accountLinks'),0))
 else '{}'::jsonb end
$$;

create function nova_evidence_private.profile_link_alt(args jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail'); subject text:=args->>'playerKey';
 candidate text:=args->>'altKey'; primary_key text:=args->>'mainKey'; secondary_key text;
 rev bigint; shared jsonb; links jsonb; members text[]; saved jsonb;
begin
 if args->'confirmed' is distinct from 'true'::jsonb or not exists(
  select from nova_evidence_private.family_config c join nova_evidence_private.hub_staff h on h.email=c.owner_email
  where c.singleton and h.email=actor and h.role='master' and h.status='active' and h.accounts_manage
  for share of c,h) then return '{"allowed":false}';end if;
 select revision into strict rev from transfer_private.portal_control where singleton for update;
 if args->'altRevision' is distinct from (nova_evidence_private.profile_alt_controls(actor)->'altRevision')
  or primary_key is null or subject=candidate
  or (select count(*) from transfer_private.portal_records r where r.kind='players'
    and (r.key=subject and r.revision::text=args->>'expectedRevision'
     or r.key=candidate and r.payload->>'name'=args->>'altName'
      and coalesce(r.payload->>'server','')=coalesce(args->>'altServer',''))
    and nova_evidence_private.family_contact(r.key,r.payload,r.revision) is not null)<>2
 then return '{"conflict":true}';end if;
 select payload into shared from transfer_private.portal_records where kind='shared' and key='accountLinks';
 if not found then shared:='{"data":[]}';end if;
 links:=shared->'data';
 if jsonb_typeof(links) is distinct from 'array' then return '{"conflict":true}';end if;
 members:=nova_evidence_private.profile_alt_group(links,subject);
 -- Never merge groups, duplicate a link or replace an established main.
 if cardinality(nova_evidence_private.profile_alt_group(links,candidate))<>1
  or (cardinality(members)=1 and primary_key not in (subject,candidate))
  or (cardinality(members)>1 and (not primary_key=any(members)
   or exists(select from jsonb_array_elements(links) l where l->>'type'='alt'
     and l->>'a'=any(members) and l->>'mainId' is distinct from primary_key)
   or not exists(select from transfer_private.portal_records r where r.kind='players' and r.key=primary_key
     and nova_evidence_private.family_contact(r.key,r.payload,r.revision) is not null)))
 then return '{"conflict":true}';end if;
 secondary_key:=case when primary_key=candidate then subject else candidate end;
 links:=links||jsonb_build_array(jsonb_build_object('type','alt','a',primary_key,'b',secondary_key,
  'mainId',primary_key,'date','','note','','createdAt',now(),'createdBy','Alliance Hub','source','hub-profile'));
 saved:=public.transfer_portal_commit(actor,rev,'profile-alt-'||gen_random_uuid(),
  jsonb_build_array(jsonb_build_object('kind','shared','key','accountLinks','value',shared||jsonb_build_object('data',links))));
 if (saved->>'revision')::bigint is distinct from rev+1 then raise exception 'Profile link not saved';end if;
 return '{"saved":true}'::jsonb||nova_evidence_private.profile_alt_controls(actor)
  ||nova_evidence_private.family_profile_accounts(actor,subject);
end $$;
revoke all on function nova_evidence_private.profile_alt_controls(text),nova_evidence_private.profile_link_alt(jsonb)
 from public,anon,authenticated,service_role;

do $route$
declare src text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 needle text:=$m$if action='profile' and args->>'profileOperation'='player-tags' then$m$;
 summary text:=$m$result:=result||nova_evidence_private.family_profile_accounts(lower(args->>'staffEmail'),result->>'key');$m$;
begin
 if array_length(string_to_array(src,needle),1)<>2 or array_length(string_to_array(src,summary),1)<>2
  or has_function_privilege('anon','public.nova_bounty_store(text,jsonb)','execute')
  or has_function_privilege('authenticated','public.nova_bounty_store(text,jsonb)','execute')
 then raise exception 'Check private profile dispatch';end if;
 src:=replace(src,summary,summary||$m$
  result:=result||nova_evidence_private.profile_alt_controls(lower(args->>'staffEmail'));
  if result->'sharedPassport'='true'::jsonb and result->'canEditPassportFields'='true'::jsonb then
   result:=result||coalesce((select jsonb_build_object('passportAccounts',jsonb_build_object(
    'isMainAccount',r.payload#>'{memberIntake,planning,isMainAccount}',
    'hasAlts',r.payload#>'{memberIntake,planning,hasAlts}',
    'alts',case when r.payload#>'{memberIntake,planning,hasAlts}'='true'::jsonb then
     (select jsonb_agg(jsonb_build_object('name',a->>'name','server',a->>'server'))
      from jsonb_array_elements(r.payload#>'{memberIntake,planning,alts}') a) end))
    from transfer_private.portal_records r where r.kind='players' and r.key=result->>'key'
     and r.revision::text=result->>'revision'),'{}'::jsonb);
  end if;$m$);
 execute replace(src,needle,$m$if action='profile' and args->>'profileOperation'='link-alt' then
  return nova_evidence_private.profile_link_alt(args);
 end if;
 $m$||needle);
end $route$;
commit;
