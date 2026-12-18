-- Recognize WaE2 membership on 1616 without extending officer or approval rights.
-- Keep the private RPCs, grants and existing per-account protections intact.
begin;
set local lock_timeout='5s';

-- Keep numeric tags distinct. In particular a WaE2 request must not be
-- routed to a WaE officer just because both tags start with WaE.
create or replace function nova_evidence_private.family_team(tag text)
returns text language sql immutable set search_path='' as $$
 select case lower(regexp_replace(tag,'[^A-Za-z0-9]','','g'))
  when 'nvsp' then 'NvSP' when 'novasapphire' then 'NvSP'
  when 'wae' then 'WaE' when 'waealliance' then 'WaE' when 'wae2' then 'WaE2'
  when 'bada' then 'BaDa' end
$$;

do $patch$
declare
 edit record;
 original text;
 claim_fn text:='nova_evidence_private.family_link_claim(nova_evidence_private.family_accounts,nova_evidence_private.family_config,jsonb)';
 service_fn text:='public.nova_family_service(text,jsonb)';
 cleanup_fn text:='nova_evidence_private.family_cleanup(jsonb)';
begin
 for edit in select * from (values
  -- Keep roster, contact search, and transfers in agreement.
  ('nova_evidence_private.family_players()',
   $m$'alliance' in ('NvSP','WaE','BaDa')$m$,
   $m$'alliance' in ('NvSP','WaE','BaDa','WaE2')$m$),
  ('nova_evidence_private.family_contact(text,jsonb,bigint)',
   $m$'alliance' in ('NvSP','WaE','BaDa')$m$,
   $m$'alliance' in ('NvSP','WaE','BaDa','WaE2')$m$),
  ('nova_evidence_private.family_departures()',
   $m$'nvsp','wae','bada','none'$m$,
   $m$'nvsp','wae','bada','wae2','none'$m$),

  -- A quit-to-Guest rule supersedes any active membership or manual grant.
  ('nova_evidence_private.family_quit_change(jsonb)',
   $m$'Member','WaE Alliance','BaDa','Nova Sapphire'$m$,
   $m$'Member','WaE Alliance','BaDa','WaE2','Nova Sapphire'$m$),
  (cleanup_fn,
   $m$'Guest','Member','WaE Alliance','BaDa','Nova Sapphire'$m$,
   $m$'Guest','Member','WaE Alliance','BaDa','WaE2','Nova Sapphire'$m$),
  (cleanup_fn,
   $m$coalesce(p->>'rank','') not in ('R4','R5')$m$,
   $m$(p->>'alliance'='WaE2' or coalesce(p->>'rank','') not in ('R4','R5'))$m$),
  ('nova_evidence_private.family_admin(jsonb)',
   $m$'Member','Nova Sapphire','WaE Alliance','BaDa','R4s'$m$,
   $m$'Member','Nova Sapphire','WaE Alliance','BaDa','WaE2','R4s'$m$),

  -- Recompute the combined roles from all linked players at claim time.
  -- WaE2 never enters the officer branch, even at R4/R5.
  (claim_fn,
   $m$ordinary text[]:=array['Member','Nova Sapphire','WaE Alliance','BaDa']$m$,
   $m$ordinary text[]:=array['Member','Nova Sapphire','WaE Alliance','BaDa','WaE2']$m$),
  (claim_fn,
   $m$when 'WaE' then 'WaE Alliance' else 'BaDa' end];$m$,
   $m$when 'WaE' then 'WaE Alliance' when 'WaE2' then 'WaE2' else 'BaDa' end];
  if team='WaE2' then continue;end if;$m$),

  -- Ordinary approved links can add or remove WaE2. Check the live roster
  -- and manual exceptions before accepting a new WaE2 grant.
  (service_fn,
   $m$and not a.nickname_only and coalesce(p->>'rank','') not in ('R4','R5')$m$,
   $m$and not a.nickname_only
        and (p->>'alliance'='WaE2' or coalesce(p->>'rank','') not in ('R4','R5'))
        and (not (args->'change'->'add' ? 'WaE2') or
          coalesce(a.manual->>'WaE2',case when p->>'alliance'='WaE2' then 'grant' else 'deny' end)='grant')
        and (p->>'alliance'<>'WaE2' or not exists(
          select from jsonb_array_elements_text(args->'change'->'add') g(name)
          where g.name not in ('Member','WaE2') and a.manual->>g.name is distinct from 'grant'))$m$),
  (service_fn,
   $m$'["Member","Nova Sapphire","WaE Alliance","BaDa"]'::jsonb$m$,
   $m$'["Member","Nova Sapphire","WaE Alliance","BaDa","WaE2"]'::jsonb$m$),
  (service_fn,
   $m$'["Member","Nova Sapphire","WaE Alliance","BaDa","Guest"]'::jsonb$m$,
   $m$'["Member","Nova Sapphire","WaE Alliance","BaDa","WaE2","Guest"]'::jsonb$m$)
 ) as updates(signature,needle,replacement) loop
  original:=pg_get_functiondef(edit.signature::regprocedure);
  if array_length(string_to_array(original,edit.needle),1) is distinct from 2 then
   raise exception 'Review WaE2 change to % before continuing',edit.signature;
  end if;
  execute replace(original,edit.needle,edit.replacement);
 end loop;
end $patch$;
commit;
