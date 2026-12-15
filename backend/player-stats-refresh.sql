-- Exact-UID/source-owned statistic refresh. Every preview executes then rolls back.
begin;
set local lock_timeout='5s';
set local statement_timeout='55s';
-- Match encodeURIComponent exactly; auth alliance tags are URL path components.
create or replace function pg_temp.stats_uri_component(value text) returns text language sql immutable strict as $$
 select coalesce(string_agg(case when b between 48 and 57 or b between 65 and 90 or b between 97 and 122 or b in (45,95,46,33,126,42,39,40,41) then chr(b) else '%'||upper(lpad(to_hex(b),2,'0')) end,'' order by i),'')
 from (select i,get_byte(convert_to(value,'UTF8'),i) b from generate_series(0,octet_length(convert_to(value,'UTF8'))-1) i) x
$$;
-- Access tables must exist in production; missing schema is a failed preview.
create or replace function pg_temp.stats_access_state() returns jsonb language plpgsql as $$
declare name text;state jsonb:='{}';value jsonb;begin
 foreach name in array array['hub_staff','manual_accounts','roster_leadership_access','r3_plus','admin_identities'] loop
  execute format($query$select jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(h,'' order by h),''))) from (select md5(to_jsonb(t)::text) h from nova_evidence_private.%I t)x$query$,name) into value;
  state:=state||jsonb_build_object(name,value);
 end loop;
 select jsonb_build_object('count',count(*),'hash',md5(coalesce(string_agg(jsonb_build_array(account_id,nova_evidence_private.roster_leader_eligible(account_id))::text,',' order by account_id),''))) into value from nova_evidence_private.manual_accounts;
 return state||jsonb_build_object('eligibility',value);
end$$;
create temporary table stats_input(doc jsonb) on commit drop;
insert into stats_input values (/*INPUT*/);
create temporary table stats_scope(key text primary key,fields text[]) on commit drop;
insert into stats_scope select x->>'key',array(select jsonb_object_keys(x->'patch')) from stats_input,jsonb_array_elements(doc->'changes') x;
create temporary table stats_result(result jsonb) on commit drop;
create temporary table stats_expected(key text primary key,payload jsonb) on commit drop;
create temporary table stats_active_uids(uid text primary key,records bigint) on commit drop;
do $stats$
declare d jsonb:=(select doc from stats_input); x jsonb; p jsonb; q jsonb; e jsonb; previous jsonb; saved jsonb; f text; v jsonb;
 c transfer_private.portal_control; r transfer_private.portal_records; pending jsonb:='[]';n int:=0;chunks int:=0;
 tx text:='player-stats-'||left(d->>'digest',24)||'-'||(d->>'start')||'-'||jsonb_array_length(d->'changes');
 protected_before text;protected_after text;applications_before text;applications_after text;passports_before text;passports_after text;access_before jsonb;access_after jsonb;
begin
 select * into strict c from transfer_private.portal_control where singleton for update;
 if exists(select from transfer_private.portal_transactions where id=tx||'-0') then
  insert into stats_result values(jsonb_build_object('alreadyApplied',true,'start',d->'start'));return;
 end if;
 access_before:=pg_temp.stats_access_state();
 insert into stats_active_uids select payload->>'sourceUid',count(*) from transfer_private.portal_records
  where kind='players' and payload->>'sourceUid' is not null and coalesce(payload->>'deleted','false')<>'true'
   and coalesce(payload->>'status','')<>'deleted' and nullif(payload->>'mergedInto','') is null group by payload->>'sourceUid';
 select md5(coalesce(string_agg(jsonb_build_array(pr.kind,pr.key,case when s.key is null then pr.revision end,
  case when s.key is not null then jsonb_build_array(pr.payload-s.fields-'fieldSources',coalesce(nullif(pr.payload->'fieldSources','null'),'{}')-s.fields) else pr.payload end)::text,',' order by pr.kind,pr.key),''))
  into protected_before from transfer_private.portal_records pr left join stats_scope s on pr.kind='players' and pr.key=s.key;
 select md5(coalesce(string_agg(to_jsonb(a)::text,',' order by to_jsonb(a)::text),'')) into applications_before from transfer_private.applications a;
 select md5(coalesce(string_agg(to_jsonb(h)::text,',' order by to_jsonb(h)::text),'')) into passports_before from nova_evidence_private.member_intake_history h;
 for x in select value from jsonb_array_elements(d->'changes') loop
  if jsonb_typeof(x->'patch') is distinct from 'object' or x->'patch'='{}' or jsonb_typeof(x->'evidence') is distinct from 'object'
   or exists(select from jsonb_object_keys(x->'patch') k where k not in ('power','heroPowerRaw','kills'))
   or array(select jsonb_object_keys(x->'patch') order by 1) is distinct from array(select jsonb_object_keys(x->'evidence') order by 1) then raise exception 'Invalid stats patch';end if;
  select * into r from transfer_private.portal_records where kind='players' and key=x->>'key' for update;
  if not found or r.revision is distinct from (x->>'expectedRevision')::bigint or r.payload->>'sourceUid' is distinct from x->>'uid'
   or r.payload->>'server' is distinct from x->>'server' or coalesce((select records from stats_active_uids where uid=x->>'uid'),0)<>1
   or coalesce(r.payload->>'deleted','false')='true' or r.payload->>'status'='deleted' or nullif(r.payload->>'mergedInto','') is not null then
   raise exception 'Player changed or identity ambiguous; rebuild stats plan';end if;
  p:=r.payload;
  if p->>'general' is distinct from 'true' or coalesce(p->>'prospect','false')<>'false' or p ? 'memberIntake'
   or p->>'source' is distinct from 'LWServers directory import' or p#>>'{lastDirectoryRefresh,coreUpdated}'='false'
   or (p->>'server'='1616' and regexp_replace(lower(normalize(p->>'alliance',NFKC)),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire'))
   or not coalesce((coalesce(p->>'updatedAt','')='' or coalesce((p->>'updatedAt')::timestamptz<=nullif(p->>'sourceFetchedAt','')::timestamptz,false)
    or (coalesce(p#>>'{lastDirectoryRefresh,coreUpdated}','')='true' and coalesce(p#>>'{history,0,source}','')='LWToolkit directory refresh')),false) then
   raise exception 'Manual, membership or Passport statistics must be preserved';end if;
  if p->'fieldSources' is not null and p->'fieldSources'<>'null'::jsonb and jsonb_typeof(p->'fieldSources')<>'object' then raise exception 'Invalid existing stats provenance';end if;
  for f,v in select * from jsonb_each(x->'patch') loop
   e:=x->'evidence'->f;previous:=p#>array['fieldSources',f];
   if jsonb_typeof(e) is distinct from 'object' or e->>'source' is distinct from 'LWToolkit / LWServers player stats' or e->'value' is distinct from v
    or e->>'sourceField' is distinct from (case when f='kills' then 'kills' else 'heroPower' end)
    or coalesce(e->>'sourceKind','') not in ('public-snapshot','authenticated-roster')
    or e->>'uid' is distinct from x->>'uid' or e->>'server' is distinct from x->>'server'
    or coalesce(e->>'responseSha256','') !~ '^[0-9a-f]{64}$' or nullif(e->>'retrievedAt','') is null then raise exception 'Invalid stats evidence';end if;
   if e->>'sourceKind'='public-snapshot' and e->>'sourceUrl' is distinct from 'https://lwservers.com/data/snapshots/1573-1700/players/'||(x->>'server')||'.json' then raise exception 'Unexpected public stats endpoint';end if;
   if e->>'sourceKind'='authenticated-roster' and (f<>'kills' or nullif(btrim(e->>'alliance'),'') is null or nullif(e->>'allianceId','') is null
    or lower(btrim(e->>'alliance')) is distinct from lower(btrim(p->>'alliance'))
    or e->>'sourceUrl' is distinct from 'https://lws-pro-api.aktiardocuments.workers.dev/world/warzone/'||(x->>'server')||'/alliance/'||pg_temp.stats_uri_component(e->>'alliance')||'/roster') then raise exception 'Unexpected authenticated stats context or endpoint';end if;
   if (e->>'retrievedAt')::timestamptz>(d->>'at')::timestamptz+interval '10 minutes'
    or (e->>'observedAt')::timestamptz>(e->>'retrievedAt')::timestamptz+interval '10 minutes' then raise exception 'Future statistics evidence';end if;
   if f='kills' and (jsonb_typeof(e->'qualityFlags') is distinct from 'array'
    or exists(select from jsonb_array_elements_text(e->'qualityFlags') flag where (flag in ('MEMBERSHIP_FRESHNESS_UNKNOWN','OFFICE_FRESHNESS_UNKNOWN')) is not true)) then raise exception 'Unusable kills quality';end if;
   if p->f is not null and p->f<>'null'::jsonb and jsonb_typeof(p->f)<>'number' then raise exception 'Invalid existing statistic';end if;
   if previous is not null and not(coalesce(previous->>'source','') in ('LWToolkit / LWServers','LWServers public snapshot')
     or (coalesce(previous->>'source','')='LWToolkit / LWServers player stats' and previous ? 'value' and previous->'value' is not distinct from p->f)) then raise exception 'Manual statistic provenance must be preserved';end if;
   if (e->>'retrievedAt')::timestamptz<greatest(nullif(previous->>'retrievedAt','')::timestamptz,nullif(p->>'sourceFetchedAt','')::timestamptz) then raise exception 'Older source retrieval';end if;
   if v='null'::jsonb then
    if f='heroPowerRaw' or p->f is distinct from '0'::jsonb or previous is not null or e->>'reason' is distinct from 'unknown-source-zero' then raise exception 'Only unowned source zero placeholders may clear';end if;
    if f='kills' and e->'sourceValue' is distinct from 'null'::jsonb then raise exception 'Recorded source zero is not unknown';end if;
    if f='power' and (e->'sourceValue'='null'::jsonb or e->'sourceValue'='0'::jsonb or (jsonb_typeof(e->'qualityFlags')='array' and jsonb_array_length(e->'qualityFlags')>0)) is not true then raise exception 'Known THP cannot be cleared';end if;
    if f='power' and ((p->'heroPowerRaw' is not null and p->'heroPowerRaw' not in ('null'::jsonb,'0'::jsonb)) or p#>'{fieldSources,heroPowerRaw}' is not null) then raise exception 'Recorded raw hero power must be preserved';end if;
   else
    if jsonb_typeof(v)<>'number' or (v::text)::numeric<0 or (v::text)::numeric>1000000000000000
     or ((v::text)::numeric=0 and (f<>'kills' or e->>'reason' is distinct from 'reported-source-zero'))
     or ((v::text)::numeric>0 and e->>'reason' is distinct from 'positive-source-stat') then raise exception 'Invalid source statistic';end if;
    if f='kills' then
     if e->'sourceValue' is distinct from v then raise exception 'Kills source value differs';end if;
     if trunc((v::text)::numeric)<>(v::text)::numeric or (p->>'kills')::numeric>(v::text)::numeric then raise exception 'Kills must not decrease';end if;
     if e->>'observedAt' is not null and previous->>'source'='LWToolkit / LWServers player stats'
      and (e->>'observedAt')::timestamptz<nullif(previous->>'observedAt','')::timestamptz then raise exception 'Older kills observation';end if;
    else
     if (case when f='power' then round((v::text)::numeric*1000000) else (v::text)::numeric end) is distinct from (e->>'sourceValue')::numeric then raise exception 'THP source units differ';end if;
     if jsonb_typeof(e->'sourceValue')<>'number' or (e->>'sourceValue')::numeric<=0 or (e->>'sourceValue')::numeric>1000000000000000
      or trunc((e->>'sourceValue')::numeric)<>(e->>'sourceValue')::numeric or e->'qualityFlags' is distinct from '[]'::jsonb
      or nullif(e->>'observedAt','') is null or (e->>'observedAt')::timestamptz<(d->>'at')::timestamptz-interval '7 days'
      or (e->>'observedAt')::timestamptz>(d->>'at')::timestamptz+interval '10 minutes'
      or (e->>'observedAt')::timestamptz<nullif(previous->>'observedAt','')::timestamptz then raise exception 'Unusable or older THP observation';end if;
    end if;
   end if;
  end loop;
  if (x->'patch' ? 'power' and x#>'{patch,power}'<>'null'::jsonb) or x->'patch' ? 'heroPowerRaw' then
   e:=coalesce(x#>'{evidence,power}',x#>'{evidence,heroPowerRaw}');
   foreach f in array array['power','heroPowerRaw'] loop
    previous:=p#>array['fieldSources',f];
    if previous is not null and not(coalesce(previous->>'source','') in ('LWToolkit / LWServers','LWServers public snapshot')
     or (coalesce(previous->>'source','')='LWToolkit / LWServers player stats' and previous ? 'value' and previous->'value' is not distinct from p->f)) then raise exception 'Protected THP pair provenance';end if;
    if (e->>'observedAt')::timestamptz<nullif(previous->>'observedAt','')::timestamptz or (e->>'retrievedAt')::timestamptz<nullif(previous->>'retrievedAt','')::timestamptz then raise exception 'Newer THP pair provenance';end if;
   end loop;
  end if;
  q:=p||(x->'patch')||jsonb_build_object('fieldSources',coalesce(nullif(p->'fieldSources','null'),'{}')||(x->'evidence'));
  if ((x->'patch' ? 'power' and x#>'{patch,power}'<>'null'::jsonb) or x->'patch' ? 'heroPowerRaw')
   and (jsonb_typeof(q->'power') is distinct from 'number' or jsonb_typeof(q->'heroPowerRaw') is distinct from 'number'
    or round((q->>'power')::numeric*1000000) is distinct from (q->>'heroPowerRaw')::numeric) then raise exception 'THP million/raw pair differs';end if;
  insert into stats_expected values(x->>'key',q);
  pending:=pending||jsonb_build_array(jsonb_build_object('kind','players','key',x->>'key','value',q));n:=n+1;
  if jsonb_array_length(pending)=100 then
   saved:=public.transfer_portal_commit(c.admin_email,c.revision,tx||'-'||chunks,pending);
   if coalesce((saved->>'retry')::boolean,false) or jsonb_array_length(saved->'events') is distinct from jsonb_array_length(pending) then raise exception 'Concurrent stats import';end if;
   c.revision:=(saved->>'revision')::bigint;chunks:=chunks+1;pending:='[]';
  end if;
 end loop;
 if jsonb_array_length(pending)>0 then
  saved:=public.transfer_portal_commit(c.admin_email,c.revision,tx||'-'||chunks,pending);
  if coalesce((saved->>'retry')::boolean,false) or jsonb_array_length(saved->'events') is distinct from jsonb_array_length(pending) then raise exception 'Concurrent stats import';end if;
 end if;
 set constraints all immediate;
 if exists(select from stats_expected ex left join transfer_private.portal_records pr on pr.kind='players' and pr.key=ex.key where pr.payload is distinct from ex.payload) then raise exception 'Stored profile differs from authorized stats patch';end if;
 select md5(coalesce(string_agg(jsonb_build_array(pr.kind,pr.key,case when s.key is null then pr.revision end,
  case when s.key is not null then jsonb_build_array(pr.payload-s.fields-'fieldSources',coalesce(nullif(pr.payload->'fieldSources','null'),'{}')-s.fields) else pr.payload end)::text,',' order by pr.kind,pr.key),''))
  into protected_after from transfer_private.portal_records pr left join stats_scope s on pr.kind='players' and pr.key=s.key;
 select md5(coalesce(string_agg(to_jsonb(a)::text,',' order by to_jsonb(a)::text),'')) into applications_after from transfer_private.applications a;
 select md5(coalesce(string_agg(to_jsonb(h)::text,',' order by to_jsonb(h)::text),'')) into passports_after from nova_evidence_private.member_intake_history h;
 access_after:=pg_temp.stats_access_state();
 if access_before is distinct from access_after then raise exception 'Access or eligibility changed during stats import';end if;
 if protected_before is distinct from protected_after then raise exception 'Protected records changed during stats import';end if;
 if applications_before is distinct from applications_after then raise exception 'Applications changed during stats import';end if;
 if passports_before is distinct from passports_after then raise exception 'Passport history changed during stats import';end if;
 insert into stats_result values(jsonb_build_object('start',d->'start','written',n,'preview',not(d->>'apply')::boolean,'revision',saved->'revision','protectedHash',protected_after,'passportHistoryHash',passports_after,'accessState',access_after));
end $stats$;
select result from stats_result;
rollback;
