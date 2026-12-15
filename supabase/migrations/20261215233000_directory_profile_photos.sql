-- The paginated All Players route returns {players,totalCount}; older identity
-- enrichment only handled roster arrays. Enrich the authorized page by exact key.
begin;
do $migration$
declare definition text; marker text:='directory_avatar_response_v1'; needle text:='return result;';
begin
 definition:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
 if position(marker in definition)>0 then return;end if;
 if (length(definition)-length(replace(definition,needle,'')))/length(needle)<>1 then
  raise exception 'Matching response dispatcher changed; review directory photo migration';
 end if;
 definition:=replace(definition,needle,$response$
 -- directory_avatar_response_v1: authorization, filters and pagination have
 -- already run. Add only saved photos for keys present on the returned page.
 if action='player-search' and args->>'directoryView'='true'
  and jsonb_typeof(result)='object' and not(result ? 'error')
  and jsonb_typeof(result->'players')='array' then
  select jsonb_set(result,'{players}',coalesce(jsonb_agg(
   directory_row.item || jsonb_build_object('avatarUrl',nullif(stored_player.payload->>'avatarUrl',''))
   order by directory_row.ordinal),'[]'::jsonb)) into result
  from jsonb_array_elements(result->'players') with ordinality as directory_row(item,ordinal)
  left join transfer_private.portal_records stored_player
   on stored_player.kind='players' and stored_player.key=directory_row.item->>'key';
 end if;
 return result;
 $response$);
 -- Replacing the existing definition preserves its authorization chain,
 -- SECURITY DEFINER/search_path settings, signature and grants.
 execute definition;
end $migration$;
commit;
