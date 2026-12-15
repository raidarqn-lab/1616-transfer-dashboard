-- Expose only the approved raw in-game profile flag on already-authorized
-- directory rows and plain full-profile reads. Provenance remains private.
begin;
do $migration$
declare definition text; marker text:='directory_profile_flag_response_v1'; needle text:='return result;';
begin
 definition:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
 if position(marker in definition)>0 then return;end if;
 if position('directory_avatar_response_v1' in definition)=0
  or (length(definition)-length(replace(definition,needle,'')))/length(needle)<>1 then
  raise exception 'Matching response dispatcher changed; review profile flag projection';
 end if;
 definition:=replace(definition,needle,$response$
 -- directory_profile_flag_response_v1: the existing reader has already checked
 -- access and returned its filtered page. No additional records are selected.
 if action='player-search' and args->>'directoryView'='true'
  and jsonb_typeof(result)='object' and not(result ? 'error')
  and result->>'ok' is distinct from 'false'
  and jsonb_typeof(result->'players')='array' then
  select jsonb_set(result,'{players}',coalesce(jsonb_agg(
   case when jsonb_typeof(directory_row.item)='object'
     and jsonb_typeof(directory_row.item->'key')='string'
    then directory_row.item || jsonb_build_object('profileFlag',
     case when jsonb_typeof(stored_player.payload->'profileFlag')='string'
      then stored_player.payload->'profileFlag' else 'null'::jsonb end)
    else directory_row.item end order by directory_row.ordinal),'[]'::jsonb)) into result
  from jsonb_array_elements(result->'players') with ordinality as directory_row(item,ordinal)
  left join transfer_private.portal_records stored_player
   on stored_player.kind='players' and stored_player.key=directory_row.item->>'key';
 end if;
 return result;
 $response$);
 execute definition;
end $migration$;

do $migration$
declare definition text; marker text:='full_profile_flag_response_v1';
 needle text:='return nova_evidence_private.bounty_before_management(action,args);';
begin
 definition:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 if position(marker in definition)>0 then return;end if;
 if position('declare result jsonb;' in definition)=0
  or (length(definition)-length(replace(definition,needle,'')))/length(needle)<>1 then
  raise exception 'Full profile dispatcher changed; review profile flag projection';
 end if;
 definition:=replace(definition,needle,$response$
 result:=nova_evidence_private.bounty_before_management(action,args);
 -- full_profile_flag_response_v1: preserve all existing authentication and
 -- mutation paths. Enrich only the exact key already returned by a plain read.
 if action='profile' and nullif(args->>'profileOperation','') is null
  and nullif(args->>'hrOperation','') is null
  and nullif(args->>'playerKey','') is not null
  and jsonb_typeof(result)='object' and not(result ? 'error')
  and result->>'ok' is distinct from 'false'
  and jsonb_typeof(result->'key')='string' and result->>'key'=args->>'playerKey'
  and jsonb_typeof(result->'details')='object' then
  result:=result || coalesce((
   select jsonb_build_object('profileFlag',flag.value,
    'details',result->'details'||jsonb_build_object('profileFlag',flag.value))
   from transfer_private.portal_records stored_player
   cross join lateral (select case when jsonb_typeof(stored_player.payload->'profileFlag')='string'
    then stored_player.payload->'profileFlag' else 'null'::jsonb end as value) flag
   where stored_player.kind='players' and stored_player.key=result->>'key'
  ),'{}'::jsonb);
 end if;
 return result;
 $response$);
 -- CREATE OR REPLACE retains function identity, owner, grants, SECURITY DEFINER,
 -- search_path and the existing early-return operations from the live definition.
 execute definition;
end $migration$;
commit;
