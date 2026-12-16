-- Preserve the record key for unlinked profiles in the read-only directory.
-- Never manufacture a numeric player ID or change the saved record.
begin;
-- Strictly read-only projection. Saves always re-read the authoritative records.
create or replace function public.transfer_portal_contact_page(actor_email text, cursor_key text, expected_revision bigint)
returns json language plpgsql stable security definer set search_path = '' as $page$
declare authz jsonb; result json;
begin
 authz:=public.transfer_portal_profile_state(actor_email);
 if expected_revision is distinct from (authz->>'revision')::bigint then return '{"retry":true}'::json; end if;
 with page as materialized (
   select key,revision,payload from transfer_private.portal_records
   where kind='players' and key>coalesce(cursor_key,'') order by key limit 1000
 )
 select json_build_object('revision',authz->'revision','role',authz->'role',
   'next',case when count(*)=1000 then max(r.key) end,
   'records',coalesce(json_agg(json_build_object('key',r.key,'rev',r.revision,
      'value',(r.payload-array['fieldSources','lastDirectoryRefresh'])||
        case when r.payload->>'id' is null then jsonb_build_object('id',r.key) else '{}'::jsonb end,
      'alias',n.payload->'data'->r.key) order by r.key)
      filter(where r.payload->>'general'='true'),'[]'::json))
 into result from page r left join transfer_private.portal_records n on n.kind='derivedNames'
   and n.key=right('00'||r.key,2);
 return result;
end $page$;
revoke all on function public.transfer_portal_contact_page(text,text,bigint) from public,anon,authenticated;
grant execute on function public.transfer_portal_contact_page(text,text,bigint) to service_role;
commit;
