-- Private operator transaction; preview rolls back every proposed write.
begin;
set local lock_timeout='5s';
set local statement_timeout='55s';
create temporary table directory_input(doc jsonb) on commit drop;
insert into directory_input values (/*INPUT*/);
create temporary table directory_result(result jsonb) on commit drop;
create temporary table directory_expected(key text primary key,payload jsonb) on commit drop;
do $directory$
declare d jsonb:=(select doc from directory_input); x jsonb; p jsonb; q jsonb; previous jsonb; fields jsonb;
 c transfer_private.portal_control; r transfer_private.portal_records; e jsonb; pending jsonb:='[]'; saved jsonb;
 n int:=0; chunks int:=0; tx text:='directory-'||left(d->>'digest',24)||'-'||(d->>'start')||'-'||jsonb_array_length(d->'changes');
 stamp text:=d->>'at'; dry boolean:=not (d->>'apply')::boolean;
 applications_before bigint; passports_before text; members_before text;
begin
 if exists(select from transfer_private.portal_transactions where id=tx||'-0') then
  insert into directory_result values(jsonb_build_object('alreadyApplied',true,'start',d->'start'));return;
 end if;
 select * into strict c from transfer_private.portal_control where singleton for update;
 select count(*) into applications_before from transfer_private.applications;
 select md5(coalesce(string_agg(key||(payload->'memberIntake')::text,',' order by key),'')) into passports_before
  from transfer_private.portal_records where kind='players' and payload ? 'memberIntake';
 select md5(coalesce(string_agg(key,',' order by key),'')) into members_before from transfer_private.portal_records
  where kind='players' and nova_evidence_private.is_current_nvsp(payload);
 for x in select value from jsonb_array_elements(d->'changes') loop
  select * into r from transfer_private.portal_records where kind='players' and key=x->>'key' for update;
  if (x->>'created')::boolean then
   if found or exists(select from transfer_private.portal_records where kind='players' and payload->>'sourceUid'=x->>'uid') then
    raise exception 'New identity changed; rebuild refresh plan';end if;
   p:=x->'base';
  else
   if not found or r.revision is distinct from (x->>'expectedRevision')::bigint or r.payload->>'sourceUid' is distinct from x->>'uid'
    or coalesce(r.payload->>'deleted','false')='true' or nullif(r.payload->>'mergedInto','') is not null then
    raise exception 'Player changed; rebuild refresh plan';end if;
   p:=r.payload;
  end if;
  select jsonb_object_agg(k,p->k),jsonb_object_agg(k,jsonb_build_object('source','LWToolkit / LWServers','retrievedAt',x#>>'{evidence,retrievedAt}','observedAt',case when k in ('power','heroPowerRaw') then x#>>'{evidence,thpSeenAt}' else x#>>'{evidence,observedAt}' end))
   into previous,fields from jsonb_object_keys(x->'patch') k;
  q:=p||(x->'patch')||jsonb_build_object('updatedAt',stamp,'sourceFetchedAt',x#>>'{evidence,retrievedAt}',
   'lastDirectoryRefresh',x->'evidence','fieldSources',coalesce(nullif(p->'fieldSources','null'),'{}')||fields);
  if p->>'name' is distinct from q->>'name' and nullif(p->>'name','') is not null then
   q:=q||jsonb_build_object('previousGameNames',coalesce(nullif(p->'previousGameNames','null'),'[]')||jsonb_build_array(jsonb_build_object('name',p->>'name','recordedAt',stamp,'source','LWToolkit directory refresh')));
  end if;
  q:=q||jsonb_build_object('history',jsonb_build_array(jsonb_build_object('when',stamp,'by','LWToolkit directory refresh','source','LWToolkit directory refresh',
   'text',case when (x->>'created')::boolean then 'Added published player profile and available game photo.' else 'Refreshed published profile fields by exact player ID.' end,
   'batchId',d->>'digest')||case when (x->>'created')::boolean then '{}'::jsonb else jsonb_build_object('previousValues',previous,'updatedValues',x->'patch') end)||coalesce(nullif(p->'history','null'),'[]'));
  -- Only the listed source fields and their audit metadata are allowed to change.
  if not (x->>'created')::boolean and
   (p-array(select jsonb_object_keys(x->'patch'))-array['updatedAt','sourceFetchedAt','lastDirectoryRefresh','fieldSources','history','previousGameNames'])
   is distinct from
   (q-array(select jsonb_object_keys(x->'patch'))-array['updatedAt','sourceFetchedAt','lastDirectoryRefresh','fieldSources','history','previousGameNames']) then
    raise exception 'Protected fields changed';end if;
  pending:=pending||jsonb_build_array(jsonb_build_object('kind','players','key',x->>'key','value',q));n:=n+1;
  insert into directory_expected values(x->>'key',q);
  if jsonb_array_length(pending)=100 then
   saved:=public.transfer_portal_commit(c.admin_email,c.revision,tx||'-'||chunks,pending);
   if coalesce((saved->>'retry')::boolean,false) or jsonb_array_length(saved->'events')<>jsonb_array_length(pending) then raise exception 'Concurrent refresh';end if;
   c.revision:=(saved->>'revision')::bigint;chunks:=chunks+1;pending:='[]';
  end if;
 end loop;
 if jsonb_array_length(pending)>0 then
  saved:=public.transfer_portal_commit(c.admin_email,c.revision,tx||'-'||chunks,pending);
  if coalesce((saved->>'retry')::boolean,false) or jsonb_array_length(saved->'events')<>jsonb_array_length(pending) then raise exception 'Concurrent refresh';end if;
 end if;
 -- Run deferred constraints/triggers now, including rollback-only previews.
 set constraints all immediate;
 -- Verify the actual stored payload after all deployed triggers and the commit
 -- routine. Unexpected side effects abort this entire chunk, including receipts.
 if exists(select from directory_expected expected_row left join transfer_private.portal_records stored_row
  on stored_row.kind='players' and stored_row.key=expected_row.key where stored_row.payload is distinct from expected_row.payload) then
  raise exception 'Stored profile differs from the authorized patch';end if;
 if applications_before<>(select count(*) from transfer_private.applications) then raise exception 'Unexpected application created';end if;
 if passports_before is distinct from (select md5(coalesce(string_agg(key||(payload->'memberIntake')::text,',' order by key),''))
  from transfer_private.portal_records where kind='players' and payload ? 'memberIntake') then raise exception 'Unexpected Passport change';end if;
 if members_before is distinct from (select md5(coalesce(string_agg(key,',' order by key),'')) from transfer_private.portal_records
  where kind='players' and nova_evidence_private.is_current_nvsp(payload)) then raise exception 'Unexpected membership change';end if;
 insert into directory_result values(jsonb_build_object('start',d->'start','written',n,'preview',dry,'revision',saved->'revision'));
end $directory$;
select result from directory_result;
-- The generator replaces this final command for a reviewed apply operation.
rollback;
