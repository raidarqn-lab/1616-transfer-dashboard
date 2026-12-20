-- Only the existing service-only Hub dispatcher can read this admin reference.
-- The reference itself is supplied separately and never ships with the site.
create table nova_evidence_private.lw_field_legend (
  singleton boolean primary key default true check (singleton),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and payload ?& array['fields','meta','codes','sources','suggestions']
    and jsonb_typeof(payload->'fields') = 'array'
    and jsonb_typeof(payload->'codes') = 'array'
  ),
  updated_at timestamptz not null default now()
);
alter table nova_evidence_private.lw_field_legend enable row level security;
revoke all on table nova_evidence_private.lw_field_legend from public, anon, authenticated, service_role;

do $migration$
declare
  dispatcher regprocedure := 'public.nova_hub_store(text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(dispatcher);
  anchor text := $anchor$ if action='hub-content-list' and args->>'kind'='vs-sync-status' then$anchor$;
  addition text := $route$ if action='hub-content-list' and args->>'kind'='lw-field-legend' then
  if not exists (
    select 1 from nova_evidence_private.hub_staff h
    where h.email=lower(args->>'staffEmail') and h.status='active' and h.accounts_manage
  ) then
    raise exception 'Access denied' using errcode='42501';
  end if;
  return (select payload from nova_evidence_private.lw_field_legend where singleton);
 end if;
$route$;
begin
  if has_function_privilege('anon', dispatcher, 'execute')
     or has_function_privilege('authenticated', dispatcher, 'execute')
     or not has_function_privilege('service_role', dispatcher, 'execute')
     or not exists (select 1 from pg_proc where oid=dispatcher and prosecdef
                    and md5(prosrc)='78cd11ecaa4bedee762dd8b394ef7efb')
     or cardinality(string_to_array(definition,anchor)) <> 2 then
    raise exception 'Unexpected Hub dispatcher or privileges';
  end if;
  execute replace(definition, anchor, addition || anchor);
end
$migration$;
