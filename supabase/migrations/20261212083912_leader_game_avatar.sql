-- Extend only the verified portal response. Keep the function's existing
-- authentication, upload validation, member responses and grants intact.
do $migration$
declare
 fn regprocedure := 'public.nova_website_avatar(text,jsonb)'::regprocedure;
 definition text := pg_get_functiondef(fn);
 previous text := $old$return coalesce(result,'{"image":null}'::jsonb);$old$;
 replacement text := $new$
 result := coalesce(result,'{"image":null}'::jsonb);
 if args->>'staffEmail' is not null then
  -- player is the authenticated leader's linked key, never a client-supplied player.
  result := result || jsonb_build_object('gameImage',(
   select p.payload->>'avatarUrl'
   from transfer_private.portal_records p
   where p.kind='players' and p.key=player
    and coalesce(p.payload->>'deleted','false')<>'true'
    and coalesce(p.payload->>'status','')<>'deleted'
    and nullif(p.payload->>'mergedInto','') is null
    and length(p.payload->>'avatarUrl')<=2048
    and p.payload->>'avatarUrl' ~ '^https://lastwar-cdn[.]akamaized[.]net/[A-Za-z0-9/_?.=&%+-]+$'
  ));
 end if;
 return result;$new$;
begin
 if (select md5(prosrc) from pg_proc where oid=fn) is distinct from '29fc75ab6f5a53f71bc7313e1c817a98'
    or strpos(definition,previous)=0 then
  raise exception 'Avatar function changed. Review its current identity checks before applying.';
 end if;
 if has_function_privilege('anon',fn,'execute') or has_function_privilege('authenticated',fn,'execute')
    or not has_function_privilege('service_role',fn,'execute') then
  raise exception 'Unexpected avatar RPC permissions';
 end if;
 execute replace(definition,previous,replacement);
end $migration$;
