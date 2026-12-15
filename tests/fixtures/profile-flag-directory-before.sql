-- Inspected pre-migration function shapes; no production records or credentials.
CREATE OR REPLACE FUNCTION nova_evidence_private.directory_filter_match(data jsonb, node jsonb, depth integer DEFAULT 0)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare child jsonb; field text; op text; a text; b text; numeric_field boolean; x numeric; y numeric; matched boolean;
begin
 if node is null then return true;end if;
 if depth>3 or jsonb_typeof(node)<>'object' then raise exception 'Invalid filter';end if;
 if node ? 'children' then
  if jsonb_typeof(node->'children')<>'array' or jsonb_array_length(node->'children')>20 or coalesce(node->>'mode','') not in ('all','any') then raise exception 'Invalid filter group';end if;
  if jsonb_array_length(node->'children')=0 then return true;end if;
  matched:=node->>'mode'='all';
  for child in select value from jsonb_array_elements(node->'children') loop
   if node->>'mode'='all' then matched:=nova_evidence_private.directory_filter_match(data,child,depth+1) and matched;
   else matched:=nova_evidence_private.directory_filter_match(data,child,depth+1) or matched;end if;
  end loop;return matched;
 end if;
 field:=node->>'field';op:=node->>'op';
 if field is null or field not in ('name','allianceRank','alliance','server','power','kills','profession','hardSave','anticipatedExit') or op is null or op not in ('eq','ne','contains','notcontains','gt','gte','lt','lte','empty','notempty') then raise exception 'Invalid filter condition';end if;
 a:=nullif(data->>field,'');b:=coalesce(node->>'value','');
 if op='empty' then return a is null;elsif op='notempty' then return a is not null;end if;
 if a is null then return false;end if;
 numeric_field:=field in ('power','kills','profession');
 if numeric_field then
  if a !~ '^-?[0-9]+([.][0-9]+)?$' then return false;end if;
  if b !~ '^-?[0-9]+([.][0-9]+)?$' then raise exception 'Invalid numeric filter';end if;
  x:=a::numeric;y:=b::numeric;
  return case op when 'eq' then x=y when 'ne' then x<>y when 'gt' then x>y when 'gte' then x>=y when 'lt' then x<y when 'lte' then x<=y else false end;
 end if;
 a:=lower(a);b:=lower(b);
 return case op when 'eq' then a=b when 'ne' then a<>b when 'contains' then strpos(a,b)>0 when 'notcontains' then strpos(a,b)=0 else false end;
end $function$
;
CREATE OR REPLACE FUNCTION nova_evidence_private.nova_matching_store_before_bonus(action text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb; q text:=lower(trim(coalesce(args->>'query',''))); page_number integer; page_size integer; filter_node jsonb;
begin
 if not nova_evidence_private.hub_reviewer(lower(args->>'staffEmail')) then raise exception 'Access denied';end if;
 if action='player-search' and args->>'directoryView'='true' then
  page_number:=greatest(0,least(100000,coalesce((args->>'page')::integer,0)));page_size:=coalesce((args->>'pageSize')::integer,25);
  if page_size not in (25,50,100) or length(q)>100 then raise exception 'Invalid directory request';end if;
  filter_node:=coalesce(args->'filter','{"mode":"all","children":[]}'::jsonb);
  if length(filter_node::text)>12000 then raise exception 'Filter too large';end if;
  perform nova_evidence_private.directory_filter_match('{}'::jsonb,filter_node);
  with flags as materialized (
   select m.player_key,jsonb_build_object('hardSave',bool_or(i.kind='hard_save'),'hardSaveLabel',string_agg(i.name,' · ') filter(where i.kind='hard_save'),'anticipatedExit',bool_or(i.kind='server_exit'),'exitLabel',string_agg(i.name,' · ') filter(where i.kind='server_exit')) as value
   from nova_evidence_private.player_initiatives i join nova_evidence_private.player_initiative_members m on m.initiative_id=i.id
   where m.active and i.enabled and (i.start_date is null or i.start_date<=(now() at time zone 'UTC')::date) and (i.end_date is null or i.end_date>=(now() at time zone 'UTC')::date) group by m.player_key
  ), matched as materialized (
   select p.key,p.payload,coalesce(f.value,'{"hardSave":false,"anticipatedExit":false}'::jsonb) as flags
   from transfer_private.portal_records p left join flags f on f.player_key=p.key
   where p.kind='players' and coalesce(p.payload->>'deleted','false')<>'true'
   and (q='' or strpos(lower(coalesce(p.payload->>'name','')),q)>0 or strpos(lower(coalesce(p.payload->>'translatedName','')),q)>0 or strpos(lower(coalesce(p.payload->>'alliance','')),q)>0 or strpos(lower(coalesce(p.payload->>'server','')),q)>0 or strpos(lower(coalesce(p.payload->'aliases','[]')::text),q)>0 or strpos(lower(coalesce(p.payload->'previousGameNames','[]')::text),q)>0)
   and nova_evidence_private.directory_filter_match(p.payload||coalesce(f.value,'{"hardSave":false,"anticipatedExit":false}'::jsonb),filter_node)
  ), paged as (
   select * from matched order by case when args->>'sort'='server' then payload->>'server' when args->>'sort'='alliance' then payload->>'alliance' end,lower(payload->>'name'),key limit page_size offset page_number*page_size
  ) select jsonb_build_object('totalCount',(select count(*) from matched),'players',coalesce((select jsonb_agg(jsonb_build_object('key',key,'name',payload->>'name','allianceRank',payload->>'allianceRank','alliance',payload->>'alliance','server',payload->>'server','power',payload->>'power','kills',payload->>'kills','profession',payload->>'profession')||flags) from paged),'[]'::jsonb)) into result;
  return result;
 end if;
 result:=nova_evidence_private.nova_matching_store_before_initiatives(action,args);
 if action='player-search' then select coalesce(jsonb_agg(item||nova_evidence_private.player_plan_flags(item->>'key') order by ord),'[]'::jsonb) into result from jsonb_array_elements(result) with ordinality x(item,ord);end if;
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.nova_matching_store(action text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb; chunk jsonb; total integer; size integer; page integer;
begin
 if (action='player-search' and args->>'operation' in ('avr-policy','avr-preview'))
 or (action='save-review' and args->>'operation' in ('avr-propose','avr-approve','avr-reject')) then
  return nova_evidence_private.avr_settings(args);
 end if;
 if action='player-search' and args->>'operation'='roster-avr' then
  return nova_evidence_private.roster_avr(args->>'staffEmail');
 elsif action='player-search' and args->>'operation'='meteorite' then
  return nova_evidence_private.meteorite_read(args);
 elsif (action='player-search' and args->>'operation'='avr-history')
    or (action='save-review' and args->>'operation' in ('avr-add','avr-undo')) then
  return nova_evidence_private.avr_ledger(args);
 end if;
 result:=nova_evidence_private.matching_before_passport_summary(action,args);
 -- Keep the previous route's authorization and result filtering before enrichment.
 if action='player-search' and args->>'passportSummaries'='true'
  and args->>'alliance'='NvSP' and args->>'server'='1616'
  and jsonb_typeof(result)='array'
  and exists(select 1 from nova_evidence_private.hub_staff
   where email=lower(args->>'staffEmail') and status='active' and (role='master' or alliances ? 'NvSP')) then
  -- Opt-in bounded batching reuses the authorized reader and its exact projection.
  -- Old clients, other alliances, directory searches and VS history keep pagination.
  if args->>'rosterBatch'='true' and args->>'browse'='true'
   and coalesce(args->>'query','')='' and coalesce(args->>'page','0')='0'
   and coalesce(args->>'duelView','false')='false'
   and coalesce(args->>'directoryView','false')='false'
   and jsonb_array_length(result)>0 then
   size:=jsonb_array_length(result);
   total:=case when result->0->>'totalCount' ~ '^[0-9]{1,4}$' then (result->0->>'totalCount')::integer else null end;
   if total between size+1 and 150 then
    for page in 1..((total+size-1)/size-1) loop
     chunk:=nova_evidence_private.matching_before_passport_summary(action,args || jsonb_build_object('page',page));
     if jsonb_typeof(chunk) is distinct from 'array' or jsonb_array_length(chunk)=0 then
      raise exception 'The NvSP roster changed while loading. Refresh to retry.';
     end if;
     result:=result || chunk;
    end loop;
    if jsonb_array_length(result)<>total
     or (select count(distinct item->>'key') from jsonb_array_elements(result) item)<>total
     or exists(select 1 from jsonb_array_elements(result) item where item->>'totalCount' is distinct from total::text) then
     raise exception 'The NvSP roster changed while loading. Refresh to retry.';
    end if;
   end if;
  end if;
  select coalesce(jsonb_agg(item || case when nova_evidence_private.is_current_nvsp(p.payload)
   then jsonb_build_object('passportSummary',jsonb_build_object('version',1,
    'current',case when jsonb_typeof(p.payload->'memberIntake')='object' then jsonb_build_object(
     'squads',p.payload#>'{memberIntake,squads}',
     'profession',p.payload#>'{memberIntake,profession}',
     'coupons',p.payload#>'{memberIntake,coupons}',
     'updatedAt',p.payload#>'{memberIntake,updatedAt}',
     'planning',jsonb_build_object('hasGifts',p.payload#>'{memberIntake,planning,hasGifts}',
       'willing',p.payload#>'{memberIntake,planning,willing}',
       'giftCount',p.payload#>'{memberIntake,planning,giftCount}')) else null end,
    'prefill',case when p.payload#>'{memberIntakePrefill,coupons}' is not null
      then jsonb_build_object('coupons',p.payload#>'{memberIntakePrefill,coupons}') else null end))
   else '{}'::jsonb end order by ordinal),'[]'::jsonb) into result
  from jsonb_array_elements(result) with ordinality entry(item,ordinal)
  left join transfer_private.portal_records p on p.kind='players' and p.key=item->>'key';
 end if;
 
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
 
 
end $function$
;