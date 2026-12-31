-- Scout observations remain private. Never copy a marker to portal payloads,
-- member responses, editable Passport fields or change history.
-- Rollback: stop the writer, restore the two prior dispatchers and remove
-- the two private functions. Keep the restricted evidence table.
begin;
set local lock_timeout='3s';
create table if not exists nova_evidence_private.profile_genders(
 server text not null check(server='1616'),
 uid text not null check(uid ~ '^[1-9][0-9]{5,19}$'),
 player_key text not null,
 gender smallint check(gender in (0,1,2)),
 observed_at timestamptz not null check(isfinite(observed_at)),
 primary key(server,uid)
);
alter table nova_evidence_private.profile_genders enable row level security;
revoke all on nova_evidence_private.profile_genders from public,anon,authenticated,service_role;

create or replace function nova_evidence_private.record_profile_gender(
 p_server text,p_uid text,p_gender integer,p_observed_at timestamptz
) returns text language plpgsql security definer set search_path='' as $record$
declare
 k text;
 g smallint:=case when p_gender in (0,1,2) then p_gender end;
 prior_ nova_evidence_private.profile_genders;
begin
 if (p_server='1616' and p_uid ~ '^[1-9][0-9]{5,19}$' and p_gender in (0,1,2,3)
     and isfinite(p_observed_at) and p_observed_at<=clock_timestamp()) is not true then return 'invalid';end if;
 begin
  select key into strict k from transfer_private.portal_records
   where kind='players' and payload->>'server'=p_server and payload->>'sourceUid'=p_uid
    and payload->>'deleted' is distinct from 'true' and payload->>'status' is distinct from 'deleted'
    and nullif(btrim(payload->>'mergedInto'),'') is null;
 exception when no_data_found or too_many_rows then return 'unmatched';end;
 -- Insert or lock just this identity. A repeated value still advances the
 -- watermark. Same-time priority is hidden (3), then unspecified (0), then a visible selection.
 insert into nova_evidence_private.profile_genders(server,uid,player_key,gender,observed_at)
 values(p_server,p_uid,k,g,p_observed_at) on conflict(server,uid) do nothing;
 if found then return 'updated';end if;
 select * into strict prior_ from nova_evidence_private.profile_genders
  where server=p_server and uid=p_uid for update;
 if prior_.observed_at>p_observed_at then return 'stale';end if;
 if prior_.observed_at=p_observed_at then
  if prior_.player_key=k and prior_.gender is not distinct from g then return 'unchanged';end if;
  if prior_.gender is null or g in (1,2) then return 'stale';end if;
 end if;
 update nova_evidence_private.profile_genders set player_key=k,gender=g,observed_at=p_observed_at
  where server=p_server and uid=p_uid;
 return case when prior_.player_key=k and prior_.gender is not distinct from g
  then 'unchanged' else 'updated' end;
end $record$;

-- Join only keys already returned by the authorized reader. One set-based
-- lookup per page. Both key and current server/UID must still agree.
create or replace function nova_evidence_private.profile_gender_rows(items jsonb,scope_ jsonb)
returns jsonb language sql stable security invoker set search_path='' as $rows$
 select coalesce(jsonb_agg(case when g.player_key is not null
   then r.item||jsonb_build_object('profileGender',g.gender)
   when jsonb_typeof(r.item)='object' then r.item-'profileGender' else r.item end order by r.ord),'[]'::jsonb)
 from jsonb_array_elements(items) with ordinality r(item,ord)
 left join transfer_private.portal_records p on p.kind='players' and p.key=r.item->>'key'
  and jsonb_typeof(r.item->'key')='string' and not(r.item ? 'error') and r.item->>'ok' is distinct from 'false'
  and p.payload->>'deleted' is distinct from 'true' and p.payload->>'status' is distinct from 'deleted'
  and nullif(btrim(p.payload->>'mergedInto'),'') is null
  and (not (r.item ? 'sourceUid') or r.item->>'sourceUid'=p.payload->>'sourceUid')
  and (not (r.item ? 'server') or r.item->>'server'=p.payload->>'server')
  and (scope_='true'::jsonb or scope_ ? nullif(p.payload->>'alliance',''))
 left join nova_evidence_private.profile_genders g on g.player_key=p.key
  and g.server=p.payload->>'server' and g.uid=p.payload->>'sourceUid'
$rows$;
revoke all on function nova_evidence_private.record_profile_gender(text,text,integer,timestamptz),
 nova_evidence_private.profile_gender_rows(jsonb,jsonb) from public,anon,authenticated,service_role;

-- Extend the existing post-authorization projections without changing grants,
-- filtering, pagination, profile edits, or the legacy array response shape.
do $migration$
declare
 s text:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
 b text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 a text:='-- directory_profile_flag_response_v1';
 f text:='return result;';
 pos integer:=length(b)-strpos(reverse(b),reverse(f))-length(f)+2;
begin
 if to_regclass('transfer_private.portal_player_uid') is null
    or exists(select from (values('anon'),('authenticated')) roles(r)
      where has_function_privilege(r,'public.nova_matching_store(text,jsonb)','execute')
         or has_function_privilege(r,'public.nova_bounty_store(text,jsonb)','execute'))
 then raise exception 'Verify private dispatchers and directory UID index';end if;
 if strpos(s,'-- profile_gender_directory_v1')>0 and strpos(b,'-- profile_gender_detail_v1')>0 then return;end if;
 if cardinality(string_to_array(s,a))<>2 or strpos(b,f)=0
    or substring(b from pos) !~ '^[[:space:]]*return result;[[:space:]]*end[[:space:]]*;?[[:space:]]*[$]'
    or (strpos(b,'-- full_profile_flag_response_v1')=0 and strpos(b,'photoHistoryOnly')=0)
    or strpos(s,'-- profile_gender_directory_v1')>0 or strpos(b,'-- profile_gender_detail_v1')>0
    or to_regprocedure('nova_evidence_private.clock_scope(text)') is null then
  raise exception 'Review changed leadership readers before adding profile gender';
 end if;
 execute replace(s,a,$add$
 -- profile_gender_directory_v1
 if action='player-search' then
  declare scope_ jsonb:=nova_evidence_private.clock_scope(args->>'staffEmail');
  begin
   if nullif(args->>'operation','') is not null then scope_:=null;end if;
   if jsonb_typeof(result)='object' and jsonb_typeof(result->'players')='array' then
     if args->>'directoryView' is distinct from 'true' or result ? 'error' or result->>'ok'='false' then scope_:=null;end if;
     result:=jsonb_set(result,'{players}',nova_evidence_private.profile_gender_rows(result->'players',scope_));
    elsif jsonb_typeof(result)='array' then
     result:=nova_evidence_private.profile_gender_rows(result,scope_);
   end if;
  end;
 end if;
 $add$||a);
 execute overlay(b placing $add$
 if action='profile' and jsonb_typeof(result)='object' then
  result:=result-'profileGender';
  if jsonb_typeof(result->'details')='object' then result:=result #- '{details,profileGender}';end if;
 end if;
 -- profile_gender_detail_v1
 if action='profile' and nullif(args->>'profileOperation','') is null
    and nullif(args->>'hrOperation','') is null and coalesce(args->>'photoHistoryOnly','false')='false'
    and jsonb_typeof(result)='object' and not(result ? 'error') and result->>'ok' is distinct from 'false'
    and jsonb_typeof(result->'key')='string' and result->>'key'=args->>'playerKey'
    and jsonb_typeof(result->'details')='object' then
  declare marker_ jsonb:=nova_evidence_private.profile_gender_rows(
    jsonb_build_array((result->'details')||jsonb_build_object('key',result->'key')),
    nova_evidence_private.clock_scope(args->>'staffEmail')) -> 0 -> 'profileGender';
  begin
   if marker_ is not null then
    result:=jsonb_set(jsonb_set(result,'{profileGender}',marker_),'{details,profileGender}',marker_);
   end if;
  end;
 end if;
 $add$ from pos for 0);
end $migration$;
commit;
