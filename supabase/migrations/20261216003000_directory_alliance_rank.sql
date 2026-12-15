-- Imported game ranks are display evidence. allianceRank remains the trusted
-- value for editing, roster leadership access, R3+ and all member operations.
begin;
create or replace function nova_evidence_private.directory_alliance_rank(payload jsonb)
returns text language plpgsql immutable set search_path='' as $rank$
declare trusted text; evidence jsonb; rank_ text; tag text; encoded text:=''; bytes bytea;
 server_ text; i integer; byte_ integer; retrieved timestamptz;
begin
 trusted:=case when jsonb_typeof(payload->'allianceRank')='string' and payload->>'allianceRank' ~ '^R[1-5]$' then payload->>'allianceRank' end;
 rank_:=payload->>'sourceAllianceRank';evidence:=payload#>'{fieldSources,sourceAllianceRank}';
 if (jsonb_typeof(payload->'sourceAllianceRank') is distinct from 'string' or rank_ !~ '^R[1-5]$'
  or jsonb_typeof(evidence) is distinct from 'object'
  or jsonb_typeof(evidence->'value') is distinct from 'string' or evidence->>'value' is distinct from rank_
  or evidence->>'source' is distinct from 'LWToolkit / LWServers alliance roster'
  or jsonb_typeof(evidence->'uid') is distinct from 'string' or evidence->>'uid' !~ '^[0-9]{1,30}$'
  or evidence->>'uid' is distinct from payload->>'sourceUid'
  or evidence->>'server' !~ '^[1-9][0-9]{0,5}$' or evidence->>'server' is distinct from payload->>'server'
  or jsonb_typeof(evidence->'alliance') is distinct from 'string'
  or length(btrim(evidence->>'alliance')) not between 1 and 100
  or upper(btrim(evidence->>'alliance')) is distinct from upper(btrim(payload->>'alliance'))
  or jsonb_typeof(evidence->'responseSha256') is distinct from 'string' or evidence->>'responseSha256' !~ '^[0-9a-f]{64}$'
  or jsonb_typeof(evidence->'sourceUrl') is distinct from 'string'
  or jsonb_typeof(evidence->'retrievedAt') is distinct from 'string'
  or evidence->>'retrievedAt' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]+)?Z$'
  or jsonb_typeof(evidence->'observedAt') is distinct from 'null') is not false then return trusted;end if;
 -- Retrieval time is evidence of a fetch, never a claimed in-game rank date.
 begin retrieved:=(evidence->>'retrievedAt')::timestamptz;
 exception when invalid_datetime_format or datetime_field_overflow then return trusted;end;
 tag:=evidence->>'alliance';server_:=evidence->>'server';bytes:=convert_to(tag,'UTF8');
 -- encodeURIComponent-compatible path segment; exact source endpoint context.
 for i in 0..length(bytes)-1 loop
  byte_:=get_byte(bytes,i);
  encoded:=encoded||case when byte_<128 and strpos('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.!~*''()',chr(byte_))>0 then chr(byte_) else '%'||upper(lpad(to_hex(byte_),2,'0')) end;
 end loop;
 if evidence->>'sourceUrl' is distinct from 'https://lws-pro-api.aktiardocuments.workers.dev/world/warzone/'||server_||'/alliance/'||encoded||'/roster' then return trusted;end if;
 return rank_;
end $rank$;
revoke all on function nova_evidence_private.directory_alliance_rank(jsonb) from public,anon,authenticated;

do $migration$
declare definition text; marker text:='directory_alliance_rank_v1';
 selected text:='select p.key,p.payload,coalesce(f.value,';
 filtered text:='nova_evidence_private.directory_filter_match(p.payload||coalesce(f.value,''{"hardSave":false,"anticipatedExit":false}''::jsonb),filter_node)';
 projected text:='''allianceRank'',payload->>''allianceRank'',''alliance'',';
 ordered text:='select * from matched order by';
 validated text:='filter_node:=coalesce(args->''filter'',''{"mode":"all","children":[]}''::jsonb);';
 needle text;
begin
 definition:=pg_get_functiondef('nova_evidence_private.nova_matching_store_before_bonus(text,jsonb)'::regprocedure);
 if position(marker in definition)>0 then return;end if;
 if position('profile_flag_sort_v1' in definition)=0
  or position('if not nova_evidence_private.hub_reviewer(lower(args->>''staffEmail''))' in definition)=0 then
  raise exception 'Directory query changed; review imported rank display';
 end if;
 foreach needle in array array[selected,filtered,projected,ordered,validated] loop
  if (length(definition)-length(replace(definition,needle,'')))/length(needle)<>1 then raise exception 'Directory query changed; review imported rank display';end if;
 end loop;
 definition:=replace(definition,selected,'select p.key,p.payload,nova_evidence_private.directory_alliance_rank(p.payload) as directory_rank,coalesce(f.value,');
 -- Keep saved filter field names, but change only this directory-view input.
 -- The original payload, generic filter helper and member routes are unchanged.
 definition:=replace(definition,filtered,'nova_evidence_private.directory_filter_match(p.payload||coalesce(f.value,''{"hardSave":false,"anticipatedExit":false}''::jsonb)||jsonb_build_object(''allianceRank'',nova_evidence_private.directory_alliance_rank(p.payload)),filter_node)');
 definition:=replace(definition,projected,'''allianceRank'',payload->>''allianceRank'',''directoryAllianceRank'',directory_rank,''alliance'',');
 definition:=replace(definition,validated,$validation$
 if args->>'sort'='allianceRank' and coalesce(args->>'direction','asc') not in ('asc','desc') then raise exception 'Invalid directory rank sort';end if;
 filter_node:=coalesce(args->'filter','{"mode":"all","children":[]}'::jsonb);
 $validation$);
 definition:=replace(definition,ordered,$sort$
 -- directory_alliance_rank_v1: effective rank filters/count/sort precede paging.
 select * from matched order by
  case when args->>'sort'='allianceRank' then directory_rank is null end,
  case when args->>'sort'='allianceRank' and coalesce(args->>'direction','asc')='asc' then right(directory_rank,1)::integer end asc,
  case when args->>'sort'='allianceRank' and args->>'direction'='desc' then right(directory_rank,1)::integer end desc,
 $sort$);
 execute definition;
end $migration$;

do $migration$
declare definition text; prefix text; tail text; marker text:='full_profile_directory_rank_v1';
 anchor text:='-- full_profile_flag_response_v1'; needle text:='return result;'; at_ integer;
begin
 definition:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 if position(marker in definition)>0 then return;end if;
 at_:=strpos(definition,anchor);
 if at_=0 then raise exception 'Full profile dispatcher changed; review imported rank display';end if;
 prefix:=left(definition,at_-1);tail:=substr(definition,at_);
 if (length(tail)-length(replace(tail,needle,'')))/length(needle)<>1 then raise exception 'Full profile dispatcher changed; review imported rank display';end if;
 tail:=replace(tail,needle,$response$
 -- full_profile_directory_rank_v1: top-level display field only. The trusted
 -- details.allianceRank, editing operations and access projection stay intact.
 if action='profile' and nullif(args->>'profileOperation','') is null
  and nullif(args->>'hrOperation','') is null
  and nullif(args->>'playerKey','') is not null
  and jsonb_typeof(result)='object' and not(result ? 'error')
  and result->>'ok' is distinct from 'false'
  and jsonb_typeof(result->'key')='string' and result->>'key'=args->>'playerKey'
  and jsonb_typeof(result->'details')='object' then
  result:=result||jsonb_build_object('directoryAllianceRank',(
   select nova_evidence_private.directory_alliance_rank(p.payload)
   from transfer_private.portal_records p where p.kind='players' and p.key=result->>'key'
  ));
 end if;
 return result;
 $response$);
 execute prefix||tail;
end $migration$;
commit;
