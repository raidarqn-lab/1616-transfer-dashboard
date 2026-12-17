-- Search the entire nondeleted Hub directory on demand. Return only identity
-- fields. The three current rosters remain the authority for role assignment.
begin;
create function nova_evidence_private.family_contact(k text,p jsonb,v bigint) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('key',k,'version',v::text,'name',p->>'name','uid',coalesce(nullif(p->>'sourceUid',''),p->>'id'),
 'server',p->>'server','alliance',p->>'alliance','rank',p->>'allianceRank','contactOnly',
 not coalesce(p->>'server'='1616' and p->>'alliance' in ('NvSP','WaE','BaDa'),false))
 where coalesce(p->>'deleted','false')<>'true' and coalesce(p->>'status','')<>'deleted'
 and nullif(trim(p->>'mergedInto'),'') is null and nullif(trim(p->>'name'),'') is not null
$$;
create function nova_evidence_private.family_external_links() returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(c.person) filter(where c.person->'contactOnly'='true'::jsonb),'[]'::jsonb)
 from nova_evidence_private.family_accounts a join transfer_private.portal_records p on p.key=a.player_key and p.kind='players'
 cross join lateral (select nova_evidence_private.family_contact(p.key,p.payload,p.revision) person) c
 where a.state='approved' and a.owner_link
$$;
create function nova_evidence_private.family_search(q text,pg int) returns jsonb
language sql stable set search_path='' as $$
 with input as (select lower(trim(left(coalesce(q,''),120))) term),
 hits as (
  select p.key,p.revision,p.payload,case when lower(p.payload->>'name')=term or p.key=term or p.payload->>'sourceUid'=term then 0
    when starts_with(lower(p.payload->>'name'),term) then 1 else 2 end priority
  from transfer_private.portal_records p cross join input
  where p.kind='players' and coalesce(p.payload->>'deleted','false')<>'true' and coalesce(p.payload->>'status','')<>'deleted'
   and nullif(trim(p.payload->>'mergedInto'),'') is null and nullif(trim(p.payload->>'name'),'') is not null
   and (term='' or strpos(lower(concat_ws(' ',p.payload->>'name',p.payload->>'nickname',p.payload->>'translatedName',
     p.payload->>'previousName',p.payload->>'aliases',p.payload->>'previousGameNames',p.payload->>'sourceUid',
     p.payload->>'id',p.key,p.payload->>'server',p.payload->>'alliance')),term)>0)
 ), page as materialized (
  select * from hits order by priority,lower(payload->>'name'),key limit 41 offset greatest(0,least(pg,9999))*40
 ), results as (
  select nova_evidence_private.family_contact(key,payload,revision) person,priority,key from page
  order by priority,lower(payload->>'name'),key limit 40
 )
 select jsonb_build_object('allowed',true,'more',(select count(*)>40 from page),
  'contacts',coalesce(jsonb_agg(person order by priority,lower(person->>'name'),key),'[]'::jsonb)) from results
$$;
revoke all on function nova_evidence_private.family_contact(text,jsonb,bigint),nova_evidence_private.family_external_links(),
 nova_evidence_private.family_search(text,int) from public,anon,authenticated;

do $patch$
declare
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 queue text:=pg_get_functiondef('nova_evidence_private.family_cleanup(jsonb)'::regprocedure);
 check_cmd text:=$m$if cmd='check' then$m$;
 entry_marker text:=$m$select value into entry from jsonb_array_elements(nova_evidence_private.family_players()) where value->>'key'=k;$m$;
 meta text:=$m$'departures',nova_evidence_private.family_departures()$m$;
 joined text:=$m$nova_evidence_private.family_players()||nova_evidence_private.family_departures()$m$;
 claim text:=$m$not exists(select from jsonb_array_elements(nova_evidence_private.family_players()) p$m$;
 rank_marker text:=$m$not a.protected and not a.nickname_only and coalesce(p->>'rank','')$m$;
 expanded text:=$m$nova_evidence_private.family_players()||nova_evidence_private.family_external_links()||nova_evidence_private.family_departures()$m$;
begin
 if array_length(string_to_array(adm,check_cmd),1)<>2 or array_length(string_to_array(adm,entry_marker),1)<>2
  or array_length(string_to_array(adm,meta),1)<>2 or array_length(string_to_array(svc,joined),1)<>2
  or array_length(string_to_array(queue,joined),1)<>2 or array_length(string_to_array(svc,claim),1)<>2
  or array_length(string_to_array(svc,rank_marker),1)<>2 then raise exception 'Check contact search dispatch';end if;
 adm:=replace(adm,check_cmd,$m$if cmd='contacts' then
  if not owner_access or args->>'report' is distinct from 'discord-admin' then return '{"allowed":false}';end if;
  return nova_evidence_private.family_search(body->>'query',coalesce((body->>'page')::int,0));
 end if;
 $m$||check_cmd);
 adm:=replace(adm,entry_marker,entry_marker||$m$
   if body->'contactOnly'='true'::jsonb then
    if not owner_access or popup or not cfg.approved_only then return '{"allowed":false}';end if;
    if entry is not null then return '{"conflict":true}';end if;
    select nova_evidence_private.family_contact(r.key,r.payload,r.revision) into entry
     from transfer_private.portal_records r where r.kind='players' and r.key=k;
    if entry->'contactOnly' is distinct from 'true'::jsonb or body->'saveLanguage'='true'::jsonb then return '{"invalid":true}';end if;
   end if;$m$);
 execute replace(adm,meta,meta||$m$,'linkedContacts',nova_evidence_private.family_external_links()$m$);
 -- The direct role action also serves unlinked members. Active roster
 -- membership roles use the persistent override controls after linking.
 if strpos(queue,$m$(a.protected or r->'managed'='false'::jsonb)$m$)=0 then raise exception 'Check direct role gate';end if;
 queue:=replace(queue,$m$(a.protected or r->'managed'='false'::jsonb)$m$,$m$(a.state<>'approved' or a.protected or r->'managed'='false'::jsonb
       or not exists(select from jsonb_array_elements(nova_evidence_private.family_players()) p
         where p->>'key'=a.player_key and coalesce(p->>'rank','') not in ('R4','R5')))$m$);
 execute replace(queue,joined,expanded);
 svc:=replace(svc,joined,expanded);
 svc:=replace(svc,claim,$m$not exists(select from jsonb_array_elements(nova_evidence_private.family_players()||nova_evidence_private.family_external_links()) p$m$);
 execute replace(svc,rank_marker,$m$p->'contactOnly' is distinct from 'true'::jsonb and $m$||rank_marker);
end $patch$;
commit;
