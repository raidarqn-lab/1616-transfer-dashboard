-- Keep the legend private. Only its read route changes, using the verified Hub identity.
do $migration$
declare
  dispatcher regprocedure := 'public.nova_hub_store(text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(dispatcher);
  route text := $route$if action='hub-content-list' and args->>'kind'='lw-field-legend' then
  if not exists (
    select 1 from nova_evidence_private.hub_staff h
    where h.email=lower(args->>'staffEmail') and $route$;
  prior text := route || 'nova_evidence_private.is_hub_master(h.email)';
  replacement text := route || $access$h.status='active' and not h.access_suspended
      and h.role in ('master','alliance_admin','r4')$access$;
begin
  if has_function_privilege('anon', dispatcher, 'execute')
     or has_function_privilege('authenticated', dispatcher, 'execute')
     or not has_function_privilege('service_role', dispatcher, 'execute')
     or not exists (select 1 from pg_proc where oid=dispatcher and prosecdef)
     or cardinality(string_to_array(definition,prior)) <> 2 then
    raise exception 'Unexpected Hub legend route or privileges';
  end if;
  execute replace(definition,prior,replacement);
end
$migration$;
