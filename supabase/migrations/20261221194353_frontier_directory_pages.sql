-- The same authenticated read, record projection and key order as the original
-- directory. A cursor may include one additional boundary for a bounded pair
-- of reads. Older clients can keep passing the entire string back unchanged.
set local lock_timeout='2s';
create or replace function public.transfer_portal_contact_page(actor_email text, cursor_key text, expected_revision bigint)
returns json language plpgsql stable security definer set search_path = '' as $page$
declare
 authz jsonb;
 page_size constant integer := 4000;
 after_key text := coalesce(cursor_key,'');
 edges text[];
 next_cursor text;
 names jsonb;
 result json;
begin
 authz:=public.transfer_portal_profile_state(actor_email);
 if expected_revision is distinct from (authz->>'revision')::bigint then return '{"retry":true}'::json; end if;

 -- Reserve the paired format for short numeric boundaries. Other keys
 -- (including manual profiles) still work as ordinary sequential cursors.
 if after_key ~ '^fd2:\["[0-9]{1,32}", ?"[0-9]{1,32}"\]$' then
   after_key:=substring(after_key from 5)::jsonb->>0;
 end if;
 -- Read only indexed keys for lookahead. One extra key distinguishes an
 -- exact multiple of the page size from a page with more records to follow.
 edges:=array(select key from transfer_private.portal_records
              where kind='players' and key>after_key order by key
              offset (page_size-1) limit (page_size+2));
 if cardinality(edges)>1 then
   next_cursor:=edges[1];
   if cardinality(edges)>page_size+1 and edges[1] ~ '^[0-9]{1,32}$'
      and edges[page_size+1] ~ '^[0-9]{1,32}$' then
     next_cursor:='fd2:'||json_build_array(edges[1],edges[page_size+1])::text;
   end if;
 end if;

 -- Unpack each of the two-character alias buckets once per request. Keep
 -- the ordered row stream intact without sorting or spooling player JSON.
 select jsonb_object_agg(key,payload->'data') into names
 from transfer_private.portal_records where kind='derivedNames' and length(key)=2;
 select json_build_object('revision',authz->'revision','role',authz->'role',
   'next',next_cursor,
   'records',coalesce(json_agg(json_build_object('key',r.key,'rev',r.revision,
      'value',(r.payload-array['fieldSources','lastDirectoryRefresh'])||
        case when r.payload->>'id' is null then jsonb_build_object('id',r.key) else '{}'::jsonb end,
      'alias',names #> array[right('00'||r.key,2),r.key]))
      filter(where r.payload->>'general'='true'),'[]'::json))
 into result from (
   select key,revision,payload from transfer_private.portal_records
   where kind='players' and key>after_key order by key limit page_size
 ) r;
 return result;
end $page$;
revoke all on function public.transfer_portal_contact_page(text,text,bigint) from public,anon,authenticated;
grant execute on function public.transfer_portal_contact_page(text,text,bigint) to service_role;
