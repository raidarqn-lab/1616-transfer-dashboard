-- Exact-UID existing-record refresh. Preview runs every guard, then rolls back.
begin;
set local lock_timeout='5s';
set local statement_timeout='55s';
create temporary table flag_input(doc jsonb) on commit drop;
insert into flag_input values (/*INPUT*/);
create temporary table flag_scope(key text primary key) on commit drop;
insert into flag_scope select x->>'key' from flag_input,jsonb_array_elements(doc->'changes') x;
create temporary table flag_result(result jsonb) on commit drop;
create temporary table flag_expected(key text primary key,payload jsonb) on commit drop;
create temporary table flag_active_uids(uid text primary key,records bigint) on commit drop;
do $flags$
declare d jsonb:=(select doc from flag_input); x jsonb; p jsonb; q jsonb; saved jsonb;
 c transfer_private.portal_control; r transfer_private.portal_records; pending jsonb:='[]';
 n int:=0; chunks int:=0; tx text:='profile-flags-'||left(d->>'digest',24)||'-'||(d->>'start')||'-'||jsonb_array_length(d->'changes');
 protected_before text; protected_after text; applications_before text; applications_after text;
begin
 select * into strict c from transfer_private.portal_control where singleton for update;
 if exists(select from transfer_private.portal_transactions where id=tx||'-0') then
  insert into flag_result values(jsonb_build_object('alreadyApplied',true,'start',d->'start'));return;
 end if;
 insert into flag_active_uids select payload->>'sourceUid',count(*) from transfer_private.portal_records
  where kind='players' and payload->>'sourceUid' is not null and coalesce(payload->>'deleted','false')<>'true'
   and coalesce(payload->>'status','')<>'deleted' and nullif(payload->>'mergedInto','') is null group by payload->>'sourceUid';
 -- Include every record, not merely changed players: trigger side effects on
 -- rosters, Passports, applicant records or other records must also roll back.
 select md5(coalesce(string_agg(jsonb_build_array(kind,key,case when kind='players' and key in(select key from flag_scope) then
  jsonb_build_array(payload-'profileFlag'-'fieldSources',coalesce(nullif(payload->'fieldSources','null'),'{}')-'profileFlag') else payload end)::text,',' order by kind,key),''))
  into protected_before from transfer_private.portal_records;
 select md5(coalesce(string_agg(to_jsonb(a)::text,',' order by to_jsonb(a)::text),'')) into applications_before from transfer_private.applications a;
 for x in select value from jsonb_array_elements(d->'changes') loop
  if jsonb_typeof(x->'profileFlag') is distinct from 'string' or length(x->>'profileFlag')>32 or x->>'profileFlag'='' or x#>>'{evidence,source}' is distinct from 'LWToolkit / LWServers profile flag'
   or x#>>'{evidence,value}' is distinct from x->>'profileFlag' then raise exception 'Invalid flag patch';end if;
  select * into r from transfer_private.portal_records where kind='players' and key=x->>'key' for update;
  if not found or r.revision is distinct from (x->>'expectedRevision')::bigint or r.payload->>'sourceUid' is distinct from x->>'uid'
   or coalesce(r.payload->>'deleted','false')='true' or r.payload->>'status'='deleted' or nullif(r.payload->>'mergedInto','') is not null
   or coalesce((select records from flag_active_uids where uid=x->>'uid'),0)<>1 then
   raise exception 'Player changed or identity ambiguous; rebuild flag plan';end if;
  p:=r.payload;
  if p->'fieldSources' is not null and p->'fieldSources'<>'null'::jsonb and jsonb_typeof(p->'fieldSources')<>'object' then raise exception 'Invalid existing flag provenance';end if;
  if (nullif(p->>'profileFlag','') is not null or p#>'{fieldSources,profileFlag}' is not null)
   and not(coalesce(p#>>'{fieldSources,profileFlag,source}','')='LWToolkit / LWServers profile flag' and p#>>'{fieldSources,profileFlag,value}' is not distinct from p->>'profileFlag') then
   raise exception 'Manual profile flag must be preserved';end if;
  q:=p||jsonb_build_object('profileFlag',x->'profileFlag','fieldSources',coalesce(nullif(p->'fieldSources','null'),'{}')||jsonb_build_object('profileFlag',x->'evidence'));
  insert into flag_expected values(x->>'key',q);
  pending:=pending||jsonb_build_array(jsonb_build_object('kind','players','key',x->>'key','value',q));n:=n+1;
  if jsonb_array_length(pending)=100 then
   saved:=public.transfer_portal_commit(c.admin_email,c.revision,tx||'-'||chunks,pending);
   if coalesce((saved->>'retry')::boolean,false) or jsonb_array_length(saved->'events')<>jsonb_array_length(pending) then raise exception 'Concurrent flag import';end if;
   c.revision:=(saved->>'revision')::bigint;chunks:=chunks+1;pending:='[]';
  end if;
 end loop;
 if jsonb_array_length(pending)>0 then
  saved:=public.transfer_portal_commit(c.admin_email,c.revision,tx||'-'||chunks,pending);
  if coalesce((saved->>'retry')::boolean,false) or jsonb_array_length(saved->'events')<>jsonb_array_length(pending) then raise exception 'Concurrent flag import';end if;
 end if;
 set constraints all immediate;
 if exists(select from flag_expected expected_row left join transfer_private.portal_records stored_row on stored_row.kind='players' and stored_row.key=expected_row.key where stored_row.payload is distinct from expected_row.payload) then raise exception 'Stored profile differs from authorized flag patch';end if;
 select md5(coalesce(string_agg(jsonb_build_array(kind,key,case when kind='players' and key in(select key from flag_scope) then
  jsonb_build_array(payload-'profileFlag'-'fieldSources',coalesce(nullif(payload->'fieldSources','null'),'{}')-'profileFlag') else payload end)::text,',' order by kind,key),''))
  into protected_after from transfer_private.portal_records;
 select md5(coalesce(string_agg(to_jsonb(a)::text,',' order by to_jsonb(a)::text),'')) into applications_after from transfer_private.applications a;
 if protected_before is distinct from protected_after then raise exception 'Protected records changed during flag import';end if;
 if applications_before is distinct from applications_after then raise exception 'Applications changed during flag import';end if;
 insert into flag_result values(jsonb_build_object('start',d->'start','written',n,'preview',not(d->>'apply')::boolean,'revision',saved->'revision','protectedHash',protected_after));
end $flags$;
select result from flag_result;
rollback;
