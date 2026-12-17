-- Restricted server mode. Activation and the recurring job are separate
-- operational decisions. New installations still start with automation off.
begin;
alter table nova_evidence_private.family_config add column approved_only boolean not null default false;
do $patch$
declare
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 capability text:=$m$writable=coalesce((args->>'writable')::boolean,false)$m$;
 batch text:=$m$'ok',true,'settings',cfg.settings,'revision',cfg.revision,'players'$m$;
 guard text:=$m$if args->>'kind'='welcome' then$m$;
 meta text:=$m$'writable',cfg.writable$m$;
 switches text:=$m$if cmd='settings' then$m$;
begin
 if array_length(string_to_array(svc,capability),1)<>2 or array_length(string_to_array(svc,batch),1)<>2
  or array_length(string_to_array(svc,guard),1)<>2 or array_length(string_to_array(adm,meta),1)<>2
  or array_length(string_to_array(adm,switches),1)<>2 then raise exception 'Review Nova Family dispatchers';end if;
 svc:=replace(svc,capability,$m$writable=case when cfg.approved_only then args->'approvedCapable' is not distinct from 'true'::jsonb
  else coalesce((args->>'writable')::boolean,false) end$m$);
 svc:=replace(svc,batch,$m$'approvedOnly',cfg.approved_only,$m$||batch);
 -- A claim is checked after the scan against the current link, revision and
 -- roster. Guest may be removed when a player is verified, never auto-granted.
 svc:=replace(svc,guard,$m$if cfg.approved_only then
   if not cfg.writable or args->>'kind' is distinct from 'sync' or a.state<>'approved' or a.player_key is null
    or args->>'player' is distinct from a.player_key or cfg.settings->'sync' is distinct from 'true'::jsonb
    or not exists(select from jsonb_array_elements(nova_evidence_private.family_players()) p
      where p->>'key'=a.player_key and p->>'version'=args->>'version' and coalesce(p->>'rank','') not in ('R4','R5')
       and (args->'change'->>'nick' is null or (a.rename and cfg.settings->'nicknames'='true'::jsonb
        and args->'change'->>'nick'=btrim(p->>'name'))))
    or jsonb_typeof(args->'change'->'add') is distinct from 'array' or jsonb_typeof(args->'change'->'remove') is distinct from 'array'
    or not (args->'change'->'add' <@ '["Member","Nova Sapphire","WaE Alliance","BaDa"]'::jsonb)
    or not (args->'change'->'remove' <@ '["Member","Nova Sapphire","WaE Alliance","BaDa","Guest"]'::jsonb)
    or exists(select from nova_evidence_private.family_jobs where subject=a.id and expires>now() and outcome is null)
    then return '{"ok":false}';end if;
  end if;
  $m$||guard);
 execute svc;
 adm:=replace(adm,meta,$m$'approvedOnly',cfg.approved_only,$m$||meta);
 execute replace(adm,switches,switches||$m$
  if cfg.approved_only and (body->'guest'='true'::jsonb or body->'welcome'='true'::jsonb)
   then return '{"invalid":true}';end if;$m$);
end $patch$;
commit;
