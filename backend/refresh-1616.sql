-- Run as a single transaction via the private database connector. No permanent
-- routine or public import endpoint. Empty approval computes the preview only.
set local standard_conforming_strings=on;
set local lock_timeout='5s';
create temporary table refresh_input(doc jsonb) on commit drop;
insert into refresh_input values (/*INPUT*/);
create temporary table refresh_result(result jsonb) on commit drop;
do $refresh$
declare
 doc jsonb:=(select r.doc from refresh_input r); m jsonb; uid_ text; target text; ids text[];
 p jsonb; old_ jsonb; q jsonb; patch jsonb; fields jsonb; f text; prior jsonb; score_count int;
 c transfer_private.portal_control; ref record; used boolean; seen timestamptz; freshness timestamptz;
 tx text:='lw1616-'||left(doc->>'digest',24); stamp timestamptz:=clock_timestamp();
 events_ jsonb:='[]'; receipt jsonb; receipt_id text; summary jsonb; plan text:='';
 merges text[]:='{}'; added int:=0; linked int:=0; relocated int:=0; moved int:=0; scores int:=0;
 photos int:=0; names int:=0; power_count int:=0; skipped int:=0; count_ int:=0; i int; batch jsonb;
 applying boolean:=doc->>'approval'<>'';
begin
 select * into strict c from transfer_private.portal_control where singleton for update;
 if exists(select from transfer_private.portal_transactions where id=tx||'-0') then
  insert into refresh_result values(jsonb_build_object('alreadyApplied',true,'batch',tx));return;
 end if;
 -- Resolve once against the current linked identities. Do not match by name alone.
 create temporary table lw_records on commit drop as
 select key,payload->>'sourceUid' uid,payload,revision from transfer_private.portal_records
 where kind='players' and coalesce(payload->>'deleted','false')<>'true'
  and coalesce(payload->>'status','')<>'deleted' and nullif(payload->>'mergedInto','') is null;
 create index on lw_records(uid);
 create unique index on lw_records(key);
 for m in select value from jsonb_array_elements(doc->'batch') loop
  uid_:=m->>'uid';seen:=to_timestamp((m->>'seen')::bigint);
  select array_agg(key order by key) into ids from lw_records where uid=uid_;
  old_:=null; p:=null;
  if m ? 'confirmedName' then
   -- Explicit one-person alias confirmation. Never infer identity from the
   -- alliance, photos or partial name matches. Keep the transfer record key.
   target:=m->>'link';
   select payload into strict p from lw_records where key=target;
   select payload into strict old_ from lw_records where key=uid_ and uid=uid_;
   if jsonb_array_length(doc->'batch')<>1 or cardinality(ids)<>1
    or p->>'source' is distinct from 'Transfer team' or nullif(p->>'sourceUid','') is not null
    or p->>'server' is distinct from '1616' or old_->>'server' is distinct from '1616'
    or p->>'name' is distinct from m->>'confirmedName' or old_->>'name' is distinct from m->>'name'
    or nullif(m->>'tag','') is null or p->>'alliance' is distinct from m->>'tag' or old_->>'alliance' is distinct from m->>'tag'
    or nullif(m->>'avatarUrl','') is null or old_->>'avatarUrl' is distinct from m->>'avatarUrl'
    or nullif(p->>'avatarUrl','') is not null or p ? 'memberIntake' or nova_evidence_private.is_current_nvsp(p)
    or coalesce(old_->'aliases','[]')<>'[]' or old_ ?| array['notes','contact','transferHistory','nickname']
    then raise exception 'Review same-server identities'; end if;
   linked:=linked+1;
  elsif m ? 'link' then
   target:=m->>'link';
   select payload into strict p from lw_records where key=target;
   if nullif(p->>'sourceUid','') is not null or p->>'server' is distinct from '1616'
    or lower(trim(p->>'name')) is distinct from lower(m->>'name') or coalesce(cardinality(ids),0)>1 then
    raise exception 'Unconfirmed transfer link %',target;end if;
   if ids is not null then
    select payload into strict old_ from lw_records where key=ids[1];
    if not exists(select from jsonb_array_elements(p->'transferHistory') e
     where e->>'fromServer'=old_->>'server' and e->>'toServer'='1616') then raise exception 'Transfer origin mismatch';end if;
   elsif nullif(m->>'tag','') is null or lower(m->>'tag') is distinct from lower(p->>'alliance') then
    raise exception 'Transfer tag mismatch';end if;
   linked:=linked+1;
  elsif ids is null then
   if exists(select from transfer_private.portal_records where kind='players' and (key=uid_ or payload->>'sourceUid'=uid_))
    or exists(select from lw_records where payload->>'server'='1616' and lower(trim(payload->>'name'))=lower(m->>'name'))
    then raise exception 'Review existing identity %',uid_;end if;
   if lower(m->>'tag') in ('nvsp','novasapphire','nvspnovasapphire') then
    raise exception 'Use the full NvSP roster for new members';end if;
   target:=uid_;added:=added+1;
  elsif cardinality(ids)=1 then
   target:=ids[1];select payload into strict p from lw_records where key=target;
  elsif cardinality(ids)=2 then
   select key,payload into strict target,p from lw_records where uid=uid_ and payload->>'server'='1616';
   select payload into strict old_ from lw_records where uid=uid_ and key<>target;
  else raise exception 'Conflicting source IDs %',uid_;end if;
  plan:=plan||md5(jsonb_build_array(target,p,old_,m)::text);
  q:=coalesce(p,jsonb_build_object('id',uid_::bigint,'general',true,'createdAt',stamp,'history','[]'::jsonb,
    'source','LWServers directory import','name',m->>'name','server','1616','alliance',coalesce(m->>'tag','')));
  if old_ is not null then
   if old_->>'id' is distinct from uid_ or old_->>'sourceUid' is distinct from uid_
     or (old_->>'server'='1616' and not (m ? 'confirmedName')) or old_->>'source' is distinct from 'LWServers directory import'
     or target=uid_ or old_ ? 'memberIntake' or p->>'id' is distinct from target
     then raise exception 'Review duplicate %',uid_;end if;
   merges:=array_append(merges,uid_);
   foreach f in array array['aliases','history','previousGameNames'] loop
    if jsonb_typeof(old_->f)='array' then
     q:=jsonb_set(q,array[f],(select coalesce(jsonb_agg(value order by n),'[]') from
      (select value,min(ord) n from jsonb_array_elements(coalesce(nullif(q->f,'null'),'[]')||(old_->f))
       with ordinality a(value,ord) group by value) z));
    end if;
   end loop;
   if old_->>'name' is distinct from p->>'name' and old_->>'name' is distinct from m->>'name' then
    q:=jsonb_set(q,'{previousGameNames}',coalesce(nullif(q->'previousGameNames','null'),'[]')||
      jsonb_build_array(jsonb_build_object('name',old_->>'name','date',stamp,'source','LWServers consolidation')));
   end if;
   q:=jsonb_set(q,'{mergedRecordKeys}',coalesce(nullif(q->'mergedRecordKeys','null'),'[]')||jsonb_build_array(uid_));
   select count(*) into score_count from nova_evidence_private.published_scores where player_key=uid_;
   scores:=scores+score_count;plan:=plan||score_count::text;
   if applying then
    insert into nova_evidence_private.nvsp_duplicate_consolidations(source_key,target_key,source_uid,source_before,target_before)
     values(uid_,target,uid_,old_,p);
    update nova_evidence_private.published_scores set player_key=target where player_key=uid_;
   end if;
   events_:=events_||jsonb_build_array(jsonb_build_object('kind','players','key',uid_,'value',old_||jsonb_build_object(
     'deleted',true,'mergedInto',p->'id','deletedAt',stamp,'deletedBy','Nova record consolidation',
     'deleteReason','Verified LWServers duplicate','updatedAt',stamp)));
  end if;
  freshness:=greatest(nullif(p->>'sourceFetchedAt','')::timestamptz,nullif(p->>'updatedAt','')::timestamptz,
    nullif(p->>'rosterRefreshedAt','')::timestamptz,'-infinity'::timestamptz);
  -- Older boards may still fill missing fields. They never override a newer
  -- name, roster, photo or stat. Never grant NvSP membership from a partial board.
  patch:=nova_evidence_private.nvsp_roster_patch(m,q,seen>=freshness,seen);
  if seen<freshness then
   patch:=(select coalesce(jsonb_object_agg(k,v),'{}') from jsonb_each(patch) e(k,v)
    where (q->k is null or q->k in ('null','""','0')) and q->>'server'='1616');
  elsif coalesce(lower(m->>'tag'),'') not in ('nvsp','novasapphire','nvspnovasapphire')
    and not nova_evidence_private.is_current_nvsp(q) then
   if q->>'server' is distinct from '1616' then
    patch:=patch||jsonb_build_object('server','1616');relocated:=relocated+1;
   end if;
   if nullif(m->>'tag','') is not null and lower(m->>'tag') is distinct from lower(q->>'alliance') then
    patch:=patch||jsonb_build_object('alliance',m->>'tag');moved:=moved+1;
   end if;
  end if;
  if m ? 'confirmedName' then
   -- The current directory identity was independently verified. Preserve
   -- existing transfer details, historic names and aliases, including the old spelling.
   patch:=jsonb_build_object('name',m->>'name','avatarUrl',m->>'avatarUrl');
   foreach f in array array['gamePower','power','heroPowerRaw','kills','hqLevel','profession','sourceFetchedAt'] loop
    if (q->f is null or q->f in ('null','""','0')) and nullif(old_->f,'null') is not null then
     patch:=patch||jsonb_build_object(f,old_->f);
    end if;
   end loop;
   if not (coalesce(q->'aliases','[]') ? (m->>'confirmedName')) then
    patch:=patch||jsonb_build_object('aliases',coalesce(q->'aliases','[]')||jsonb_build_array(m->>'confirmedName'));
   end if;
  end if;
  if m ? 'link' or p is null then patch:=patch||jsonb_build_object('sourceUid',uid_);end if;
  if patch='{}' and old_ is null then skipped:=skipped+1;continue;end if;
  if patch ? 'name' then
   names:=names+1;
   q:=jsonb_set(q,'{previousGameNames}',jsonb_build_array(jsonb_build_object('name',q->>'name','date',stamp,'source','LWServers'))||
     coalesce(nullif(q->'previousGameNames','null'),'[]'));
  end if;
  if patch ? 'avatarUrl' then photos:=photos+1;end if;
  if patch ? 'power' then power_count:=power_count+1;patch:=patch||jsonb_build_object('heroPowerRaw',m->'heroPower');end if;
  select jsonb_object_agg(k,q->k),jsonb_object_agg(k,jsonb_build_object('source','LWServers public snapshot','uid',uid_,
    'observedAt',case when k in ('power','heroPowerRaw') then (m->>'thpSeenAt')::timestamptz else seen end,'retrievedAt',stamp))
    into prior,fields from jsonb_object_keys(patch) k;
  q:=q||patch||jsonb_build_object('updatedAt',stamp,
    'fieldSources',coalesce(nullif(q->'fieldSources','null'),'{}')||coalesce(fields,'{}'),
    'history',jsonb_build_array(jsonb_build_object('source','LWServers','batchId',tx,'when',stamp,'by','1616 roster refresh',
     'text',case when old_ is null then 'Refreshed verified 1616 profile fields.' else 'Consolidated verified duplicate profiles and preserved prior history.' end,
     'previousValues',prior,'updatedValues',patch))||coalesce(nullif(q->'history','null'),'[]'));
  events_:=events_||jsonb_build_array(jsonb_build_object('kind','players','key',target,'value',q));
  count_:=count_+1;
 end loop;
 -- A new reference after preflight aborts the entire operation. The only
 -- reassigned link is published_scores.player_key, preserving historical facts.
 if cardinality(merges)>0 then
  for ref in select table_schema,table_name,column_name from information_schema.columns where table_schema in ('nova_evidence_private','transfer_private')
    and column_name in ('player_key','source_player_key','engineer_key','war_leader_key','default_vip_player_key','target_key')
    and table_name<>'published_scores' loop
   execute format('select exists(select from %I.%I where %I::text=any($1))',ref.table_schema,ref.table_name,ref.column_name) into used using merges;
   if used then raise exception 'Review %.% before merging',ref.table_schema,ref.table_name;end if;
  end loop;
  if exists(select from transfer_private.portal_records where kind not in ('players','derivedNames') and
   payload::text ~ ('(^|[^0-9])('||array_to_string(merges,'|')||')([^0-9]|$)')) then raise exception 'Review portal links';end if;
 end if;
 if applying then
  if doc->>'approval' is distinct from md5(plan) then raise exception 'Preview changed. Run again.';end if;
  for i in 0..((jsonb_array_length(events_)-1)/80) loop
   select jsonb_agg(value order by ord) into batch from jsonb_array_elements(events_) with ordinality j(value,ord)
    where ord>i*80 and ord<=(i+1)*80;
   if batch is null then continue;end if;
   receipt_id:=tx||'-'||i;
   receipt:=public.transfer_portal_commit(c.admin_email,c.revision,receipt_id,batch);
   if coalesce((receipt->>'retry')::boolean,false) or jsonb_array_length(receipt->'events') is distinct from jsonb_array_length(batch)
    then raise exception 'Roster changed during refresh';end if;
   c.revision:=(receipt->>'revision')::bigint;
  end loop;
  -- Recheck the actual saved state before commit. An unexpected change to
  -- any protected field or duplicate count rolls the whole refresh back.
  if exists(
   select from jsonb_array_elements(doc->'batch') x
    left join transfer_private.portal_records r on r.kind='players' and r.payload->>'sourceUid'=x->>'uid'
     and coalesce(r.payload->>'deleted','false')<>'true' and coalesce(r.payload->>'status','')<>'deleted'
     and nullif(r.payload->>'mergedInto','') is null
   group by x->>'uid' having count(r.key)<>1
  ) then raise exception 'Expected one active record per UID';end if;
  if exists(
   select from lw_records t join transfer_private.portal_records r on r.kind='players' and r.key=t.key
   where not (t.key=any(merges)) and (
    (t.payload->'allianceRank',t.payload->'notes',
     case when doc#>>'{batch,0,link}'=t.key and (doc#>'{batch,0}') ? 'confirmedName'
       and not (coalesce(t.payload->'aliases','[]') ? (t.payload->>'name'))
      then coalesce(t.payload->'aliases','[]')||jsonb_build_array(t.payload->>'name')
      else t.payload->'aliases' end)
    is distinct from (r.payload->'allianceRank',r.payload->'notes',r.payload->'aliases')
    or (t.payload->'memberIntake' is distinct from r.payload->'memberIntake' and not exists(
     -- The existing shared-stat trigger mirrors only the four game stats
     -- and records a new revision. Require an exact match and its audit row.
     select from nova_evidence_private.member_intake_history h
     where h.player_key=t.key and h.actor='player-record'
      and h.revision=coalesce((t.payload#>>'{memberIntake,revision}')::bigint,0)+1
      and h.data=r.payload->'memberIntake'
      and h.data=(t.payload->'memberIntake')||nova_evidence_private.shared_passport_stats(r.payload)||
       jsonb_build_object('revision',h.revision,'updatedByRole','player_record','updatedAt',h.data->'updatedAt')
    ))
   )
  ) then raise exception 'Protected profile fields changed';end if;
 end if;
 summary:=jsonb_build_object('applied',applying,'digest',md5(plan),'batch',tx,'written',count_,'created',added,'linked',linked,
   'duplicatePairs',cardinality(merges),'scoresRelinked',scores,'noChange',skipped,'serverChanges',relocated,'allianceChanges',moved,
   'photos',photos,'names',names,'heroPower',power_count);
 insert into refresh_result values(summary);
end $refresh$;
select result from refresh_result;
