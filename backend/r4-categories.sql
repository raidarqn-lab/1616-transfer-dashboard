begin;
do $migration$
declare definition text;needle text:='clean_item:=''{}'';';
begin
 definition:=pg_get_functiondef('nova_evidence_private.r4_responsibilities_store(text,jsonb)'::regprocedure);
 if position('r4_explicit_category_v1' in definition)>0 then return;end if;
 if position(needle in definition)=0 then raise exception 'Responsibility validation changed; review migration';end if;
 definition:=replace(definition,needle,needle || $validation$
  -- r4_explicit_category_v1: optional for older clients and existing boards.
  if item ? 'category' then
   if jsonb_typeof(item->'category') is distinct from 'string' or length(item->>'category')>120 then return jsonb_build_object('error','Use a category name up to 120 characters.');end if;
   clean_item:=clean_item||jsonb_build_object('category',trim(item->>'category'));
  end if;
 $validation$);
 execute definition;
end $migration$;
commit;
