-- Enrich the existing authorized roster response with saved identity fields.
-- Preserve the existing dispatch, access checks, grants, and all other actions.
begin;
do $migration$
declare definition text; old_return text := 'return nova_evidence_private.matching_before_alliance_lookup(action,args);';
begin
  select pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure) into definition;
  if position('nvsp_directory_identity_v1' in definition)>0 then return; end if;
  if position(old_return in definition)=0 then raise exception 'Unexpected matching dispatcher; review before updating'; end if;
  definition := replace(definition, old_return, $replacement$
  result := nova_evidence_private.matching_before_alliance_lookup(action,args);
  -- nvsp_directory_identity_v1: only the already-authorized roster array.
  if action='player-search' and jsonb_typeof(result)='array' then
    select coalesce(jsonb_agg(item || jsonb_strip_nulls(jsonb_build_object(
      'avatarUrl',p.payload->>'avatarUrl',
      'hqLevel',p.payload->'hqLevel',
      'translatedName',p.payload->>'translatedName',
      'aliases',p.payload->'aliases'
    )) order by ordinal),'[]'::jsonb) into result
    from jsonb_array_elements(result) with ordinality as entry(item,ordinal)
    left join transfer_private.portal_records p on p.kind='players' and p.key=item->>'key';
  end if;
  return result;
  $replacement$);
  execute definition;
end $migration$;
do $migration$
declare definition text; needle text := '''aliases'',p.payload->''aliases''';
begin
 definition:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
 if position('nvsp_directory_past_names_v2' in definition)>0 then return;end if;
 if position(needle in definition)=0 then raise exception 'Roster identity layout changed; review migration';end if;
 definition:=replace(definition,needle,needle || $fields$,
      -- nvsp_directory_past_names_v2
      'nickname',p.payload->>'nickname',
      'previousName',p.payload->>'previousName',
      'previousGameNames',p.payload->'previousGameNames'
 $fields$);
 execute definition;
end $migration$;
commit;
