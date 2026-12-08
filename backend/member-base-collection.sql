-- Optional Passport base collection. No existing member data is rewritten.
begin;
create or replace function nova_evidence_private.normalize_base_collection(value jsonb, previous jsonb, stamp timestamptz) returns jsonb
language plpgsql immutable set search_path='' as $$
declare result jsonb; item jsonb;
begin
 if jsonb_typeof(value) is distinct from 'object' or coalesce(value->>'turkey','') not in ('yes','no','unknown')
  or jsonb_typeof(value->'owned') is distinct from 'array' or jsonb_typeof(value->'other') is distinct from 'string'
  or jsonb_typeof(value->'otherReported') is distinct from 'boolean' then return null;end if;
 if jsonb_array_length(value->'owned')>200 or length(value->>'other')>300 then return null;end if;
 for item in select v from jsonb_array_elements(value->'owned') v loop
  if jsonb_typeof(item) is distinct from 'string' or (item#>>'{}') !~ '^[0-9]{1,8}$' or item='"10011"'::jsonb then return null;end if;
 end loop;
 if not (value->>'otherReported')::boolean and (jsonb_array_length(value->'owned')>0 or length(trim(value->>'other'))>0) then return null;end if;
 result:=jsonb_build_object('turkey',value->>'turkey','owned',(select coalesce(jsonb_agg(id order by id),'[]') from (select distinct v#>>'{}' id from jsonb_array_elements(value->'owned') v) q),'other',trim(value->>'other'),'otherReported',value->'otherReported');
 if result=previous-'updatedAt' then return previous;end if;
 return result||jsonb_build_object('updatedAt',stamp);
end $$;
revoke all on function nova_evidence_private.normalize_base_collection(jsonb,jsonb,timestamptz) from public,anon,authenticated;
do $patch$
declare definition text; marker text:='-- passport-base-collection-v1'; start_at text; end_at text;
begin
 definition:=pg_get_functiondef('nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure);
 if position(marker in definition)>0 then return;end if;
 start_at:=E' d:=jsonb_build_object(''squads''';
 end_at:=E' d:=d||jsonb_build_object(''planning'',planning);';
 if (length(definition)-length(replace(definition,start_at,'')))/length(start_at)<>1
  or (length(definition)-length(replace(definition,end_at,'')))/length(end_at)<>1
  or position('declare actor text' in definition)=0
  or position('''playerName'',p->>''name'',''preferredLanguage''' in definition)=0 then
  raise exception 'Base collection migration: unexpected intake definition; no changes applied';
 end if;
 definition:=replace(definition,'declare actor text','declare base_collection jsonb; actor text');
 definition:=replace(definition,'''playerName'',p->>''name'',''preferredLanguage''','''baseCollectionSupported'',true,''playerName'',p->>''name'',''preferredLanguage''');
 definition:=replace(definition,start_at,E' -- passport-base-collection-v1\n base_collection:=p#>''{memberIntake,baseCollection}'';\n if d ? ''baseCollection'' then\n  base_collection:=nova_evidence_private.normalize_base_collection(d->''baseCollection'',base_collection,stamp);\n  if base_collection is null then return ''{"error":"invalid_details"}'';end if;\n end if;\n'||start_at);
 definition:=replace(definition,end_at,end_at||E'\n if base_collection is not null then d:=d||jsonb_build_object(''baseCollection'',base_collection);end if;');
 execute definition;
end $patch$;
commit;
