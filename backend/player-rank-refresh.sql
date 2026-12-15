-- Exact-UID existing-record refresh. Preview runs every guard, then rolls back.
begin;
set local lock_timeout='5s';
set local statement_timeout='55s';
create temporary table rank_input(doc jsonb) on commit drop;
insert into rank_input values (/*INPUT*/);
create temporary table rank_scope(key text primary key) on commit drop;
insert into rank_scope select x->>'key' from rank_input,jsonb_array_elements(doc->'changes') x;
create temporary table rank_result(result jsonb) on commit drop;
create temporary table rank_expected(key text primary key,payload jsonb) on commit drop;
create temporary table rank_active_uids(uid text primary key,records bigint) on commit drop;
create temporary table rank_private_guards(name text primary key,fingerprint text) on commit drop;
do $ranks$
declare d jsonb:=(select doc from rank_input); x jsonb; p jsonb; q jsonb; saved jsonb;
 c transfer_private.portal_control; r transfer_private.portal_records; pending jsonb:='[]';
 n int:=0; chunks int:=0; tx text:='contacts-ranks-'||left(d->>'digest',24)||'-'||(d->>'start')||'-'||jsonb_array_length(d->'changes');
 protected_before text; protected_after text; applications_before text; applications_after text;
 guarded_table text; fingerprint text; eligibility_before text; eligibility_after text;
begin
 select * into strict c from transfer_private.portal_control where singleton for update;
 if exists(select from transfer_private.portal_transactions where id=tx||'-0') then
  insert into rank_result values(jsonb_build_object('alreadyApplied',true,'start',d->'start'));return;
 end if;
 insert into rank_active_uids select payload->>'sourceUid',count(*) from transfer_private.portal_records
  where kind='players' and payload->>'sourceUid' is not null and coalesce(payload->>'deleted','false')<>'true'
   and coalesce(payload->>'status','')<>'deleted' and nullif(payload->>'mergedInto','') is null group by payload->>'sourceUid';
 -- Include every record, not merely changed players: trigger side effects on
 -- rosters, Passports, applicant records or other records must also roll back.
 select md5(coalesce(string_agg(jsonb_build_array(kind,key,case when kind='players' and key in(select key from rank_scope) then null else revision end,case when kind='players' and key in(select key from rank_scope) then
  jsonb_build_array(payload-'sourceAllianceRank'-'fieldSources',coalesce(nullif(payload->'fieldSources','null'),'{}')-'sourceAllianceRank') else payload end)::text,',' order by kind,key),''))
  into protected_before from transfer_private.portal_records;
 select md5(coalesce(string_agg(to_jsonb(a)::text,',' order by to_jsonb(a)::text),'')) into applications_before from transfer_private.applications a;
 foreach guarded_table in array array['hub_staff','manual_accounts','roster_leadership_access','r3_plus','admin_identities','member_intake_history'] loop
  execute format('select md5(coalesce(string_agg(to_jsonb(t)::text,'','' order by to_jsonb(t)::text),'''')) from nova_evidence_private.%I t',guarded_table) into fingerprint;
  insert into rank_private_guards values(guarded_table,fingerprint);
 end loop;
 select md5(coalesce(string_agg(jsonb_build_array(account_id,nova_evidence_private.roster_leader_eligible(account_id))::text,',' order by account_id),'')) into eligibility_before from nova_evidence_private.manual_accounts;
 for x in select value from jsonb_array_elements(d->'changes') loop
  if jsonb_typeof(x->'sourceAllianceRank') is distinct from 'string' or x->>'sourceAllianceRank' !~ '^R[1-5]$' or x#>>'{evidence,source}' is distinct from 'LWToolkit / LWServers alliance roster'
   or x#>>'{evidence,value}' is distinct from x->>'sourceAllianceRank' then raise exception 'Invalid rank patch';end if;
  select * into r from transfer_private.portal_records where kind='players' and key=x->>'key' for update;
  if not found or r.revision is distinct from (x->>'expectedRevision')::bigint or r.payload->>'sourceUid' is distinct from x->>'uid'
   or coalesce(r.payload->>'deleted','false')='true' or r.payload->>'status'='deleted' or nullif(r.payload->>'mergedInto','') is not null
   or coalesce((select records from rank_active_uids where uid=x->>'uid'),0)<>1 then
   raise exception 'Player changed or identity ambiguous; rebuild flag plan';end if;
  p:=r.payload;
  if p->'fieldSources' is not null and p->'fieldSources'<>'null'::jsonb and jsonb_typeof(p->'fieldSources')<>'object' then raise exception 'Invalid existing rank provenance';end if;
  if (nullif(p->>'sourceAllianceRank','') is not null or p#>'{fieldSources,sourceAllianceRank}' is not null)
   and not(coalesce(p#>>'{fieldSources,sourceAllianceRank,source}','')='LWToolkit / LWServers alliance roster' and coalesce(p->>'sourceAllianceRank','') ~ '^R[1-5]$'
    and p#>>'{fieldSources,sourceAllianceRank,uid}' is not distinct from x->>'uid'
    and p#>>'{fieldSources,sourceAllianceRank,value}' is not distinct from p->>'sourceAllianceRank'
    and coalesce(p#>>'{fieldSources,sourceAllianceRank,retrievedAt}','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]+)?Z$') then
   raise exception 'Manual source rank must be preserved';end if;
  q:=p||jsonb_build_object('sourceAllianceRank',x->'sourceAllianceRank','fieldSources',coalesce(nullif(p->'fieldSources','null'),'{}')||jsonb_build_object('sourceAllianceRank',x->'evidence'));
  -- Validate against the deployed display contract without trusted fallback.
  -- This checks exact UID/server/tag/URL/hash and observedAt:null, and never
  -- modifies allianceRank or any permission-bearing field.
  if nova_evidence_private.directory_alliance_rank(q-'allianceRank') is distinct from x->>'sourceAllianceRank' then
   raise exception 'Imported rank evidence or current context is invalid';end if;
  if (x#>>'{evidence,retrievedAt}')::timestamptz > (d->>'at')::timestamptz+interval '10 minutes' then raise exception 'Future rank source retrieval';end if;
  if nullif(p#>>'{fieldSources,sourceAllianceRank,retrievedAt}','') is not null and
   (p#>>'{fieldSources,sourceAllianceRank,retrievedAt}')::timestamptz > (x#>>'{evidence,retrievedAt}')::timestamptz then
   raise exception 'Newer source rank must be preserved';end if;
  insert into rank_expected values(x->>'key',q);
  pending:=pending||jsonb_build_array(jsonb_build_object('kind','players','key',x->>'key','value',q));n:=n+1;
  if jsonb_array_length(pending)=100 then
   saved:=public.transfer_portal_commit(c.admin_email,c.revision,tx||'-'||chunks,pending);
   if coalesce((saved->>'retry')::boolean,false) or jsonb_array_length(saved->'events') is distinct from jsonb_array_length(pending) then raise exception 'Concurrent rank import';end if;
   c.revision:=(saved->>'revision')::bigint;chunks:=chunks+1;pending:='[]';
  end if;
 end loop;
 if jsonb_array_length(pending)>0 then
  saved:=public.transfer_portal_commit(c.admin_email,c.revision,tx||'-'||chunks,pending);
  if coalesce((saved->>'retry')::boolean,false) or jsonb_array_length(saved->'events') is distinct from jsonb_array_length(pending) then raise exception 'Concurrent rank import';end if;
 end if;
 set constraints all immediate;
 if exists(select from rank_expected expected_row left join transfer_private.portal_records stored_row on stored_row.kind='players' and stored_row.key=expected_row.key where stored_row.payload is distinct from expected_row.payload) then raise exception 'Stored profile differs from authorized rank patch';end if;
 select md5(coalesce(string_agg(jsonb_build_array(kind,key,case when kind='players' and key in(select key from rank_scope) then null else revision end,case when kind='players' and key in(select key from rank_scope) then
  jsonb_build_array(payload-'sourceAllianceRank'-'fieldSources',coalesce(nullif(payload->'fieldSources','null'),'{}')-'sourceAllianceRank') else payload end)::text,',' order by kind,key),''))
  into protected_after from transfer_private.portal_records;
 select md5(coalesce(string_agg(to_jsonb(a)::text,',' order by to_jsonb(a)::text),'')) into applications_after from transfer_private.applications a;
 if protected_before is distinct from protected_after then raise exception 'Protected records changed during rank import';end if;
 if applications_before is distinct from applications_after then raise exception 'Applications changed during rank import';end if;
 foreach guarded_table in array array['hub_staff','manual_accounts','roster_leadership_access','r3_plus','admin_identities','member_intake_history'] loop
  execute format('select md5(coalesce(string_agg(to_jsonb(t)::text,'','' order by to_jsonb(t)::text),'''')) from nova_evidence_private.%I t',guarded_table) into fingerprint;
  if fingerprint is distinct from (select g.fingerprint from rank_private_guards g where name=guarded_table) then raise exception 'Protected access or Passport table changed: %',guarded_table;end if;
 end loop;
 select md5(coalesce(string_agg(jsonb_build_array(account_id,nova_evidence_private.roster_leader_eligible(account_id))::text,',' order by account_id),'')) into eligibility_after from nova_evidence_private.manual_accounts;
 if eligibility_before is distinct from eligibility_after then raise exception 'Computed leadership eligibility changed';end if;
 insert into rank_result values(jsonb_build_object('start',d->'start','written',n,'preview',not(d->>'apply')::boolean,'revision',saved->'revision','protectedHash',protected_after));
end $ranks$;
select result from rank_result;
rollback;
