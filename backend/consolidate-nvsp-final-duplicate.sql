-- Final verified duplicate: fresh LWServers roster includes LittleHaraldini.
-- Preserve the existing server-1616 record (including its alt/account links).
-- Retain the current NvSP record and its Passport/account/assignment keys.
-- Keep complete before-images and soft-merge the older transfer records.
begin;
create table if not exists nova_evidence_private.nvsp_duplicate_consolidations (
 source_key text primary key, target_key text not null, source_uid text not null,
 source_before jsonb not null, target_before jsonb not null,
 consolidated_at timestamptz not null default now()
);
alter table nova_evidence_private.nvsp_duplicate_consolidations enable row level security;
revoke all on nova_evidence_private.nvsp_duplicate_consolidations from public,anon,authenticated;

do $$
declare
 uid text; c transfer_private.portal_control%rowtype;
 current_ transfer_private.portal_records%rowtype; old_ transfer_private.portal_records%rowtype;
 next_ jsonb; note_ jsonb; events_ jsonb:='[]'; receipt_ jsonb; f text; ref record; referenced boolean;
 stamp text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
 select * into strict c from transfer_private.portal_control where singleton for update;
 -- These are external game identities, not generated database row IDs.
 foreach uid in array array['1771476353001613'] loop
  select * into strict current_ from transfer_private.portal_records where kind='players' and payload->>'sourceUid'=uid and key<>uid and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null for update;
  if current_.payload->>'sourceUid' is distinct from uid or current_.payload->>'alliance' not in ('1BP','NvSP')
   or current_.payload->>'server' is distinct from '1616' or current_.payload->>'deleted'='true' or nullif(current_.payload->>'mergedInto','') is not null then
   raise exception 'Current NvSP identity changed for %; review again',uid;
  end if;
  if exists(select 1 from nova_evidence_private.nvsp_duplicate_consolidations where target_key=current_.key) then continue;end if;
  select * into strict old_ from transfer_private.portal_records where kind='players' and key<>current_.key
   and payload->>'sourceUid'=uid and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null for update;
  if old_.key is distinct from uid or old_.payload->>'server' is distinct from '1614' or regexp_replace(lower(old_.payload->>'alliance'),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire') then
   raise exception 'Duplicate membership changed for %; review again',uid;
  end if;
  -- Live preflight found no external references on these older records.
  -- Recheck inside the transaction: do not strand a newly linked account or score.
  for ref in select table_schema,table_name,column_name from information_schema.columns
   where table_schema in ('nova_evidence_private','transfer_private')
    and column_name in ('player_key','source_player_key','engineer_key','war_leader_key','default_vip_player_key') loop
   execute format('select exists(select 1 from %I.%I where %I::text=$1)',ref.table_schema,ref.table_name,ref.column_name) into referenced using old_.key;
   if referenced then raise exception 'Duplicate % now has linked records in %.%; review before merging',old_.key,ref.table_schema,ref.table_name;end if;
  end loop;
  -- derivedNames is a cache indexed by the unchanged game UID, not a record link.
  if exists(select 1 from transfer_private.portal_records where kind not in ('players','derivedNames') and payload::text ~ ('(^|[^0-9])'||old_.key||'([^0-9]|$)')) then
   raise exception 'Duplicate % has a portal reference; review before merging',old_.key;
  end if;
  insert into nova_evidence_private.nvsp_duplicate_consolidations(source_key,target_key,source_uid,source_before,target_before)
   values(old_.key,current_.key,uid,old_.payload,current_.payload);
  next_:=current_.payload||jsonb_build_object('alliance','NvSP','server','1616');
  -- Keep current values; bring historical lists and missing descriptive fields forward.
  foreach f in array array['history','previousGameNames','aliases','transferHistory','applicationIds','applicationConfirmations','rawApplications','groupApplicationSources','ownershipEvents'] loop
   if jsonb_typeof(old_.payload->f)='array' then
    if next_ ? f and jsonb_typeof(next_->f) not in ('array','null') then raise exception 'Unexpected % format for %',f,uid;end if;
    next_:=jsonb_set(next_,array[f],(select coalesce(jsonb_agg(value order by first_seen),'[]') from
     (select value,min(ord) first_seen from jsonb_array_elements(coalesce(nullif(next_->f,'null'),'[]')||(old_.payload->f)) with ordinality a(value,ord) group by value) unique_items));
   end if;
  end loop;
  if old_.payload->>'name' is distinct from current_.payload->>'name' then
   next_:=jsonb_set(next_,'{previousGameNames}',coalesce(nullif(next_->'previousGameNames','null'),'[]')||jsonb_build_array(jsonb_build_object('name',old_.payload->>'name','date',stamp,'source','Verified duplicate consolidation')));
  end if;
  foreach f in array array['contact','language','translatedName','assignedTo','priority','ownership','currentOwner','ownershipNote','applicationId','receivedAt'] loop
   if (not(next_ ? f) or next_->f in ('null','""','[]','{}')) and old_.payload ? f then next_:=jsonb_set(next_,array[f],old_.payload->f);end if;
  end loop;
  note_:=jsonb_build_object('by','Nova record consolidation','actorId',c.admin_email,'when',stamp,
   'source','Verified duplicate consolidation','text','Merged the older player record into this current NvSP profile after matching the exact game ID. Prior names and history were preserved.',
   'mergedRecordKey',old_.key,'sourceUid',uid,'previousAlliance',current_.payload->>'alliance','currentAlliance','NvSP');
  next_:=next_||jsonb_build_object('updatedAt',stamp,'history',jsonb_build_array(note_)||coalesce(nullif(next_->'history','null'),'[]'),
   'mergedRecordKeys',coalesce(nullif(next_->'mergedRecordKeys','null'),'[]')||jsonb_build_array(old_.key));
  events_:=events_||jsonb_build_array(
   jsonb_build_object('kind','players','key',current_.key,'value',next_),
   jsonb_build_object('kind','players','key',old_.key,'value',old_.payload||jsonb_build_object('deleted',true,'mergedInto',current_.payload->'id',
    'deletedAt',stamp,'deletedBy','Nova record consolidation','deleteReason','Verified duplicate merged into current NvSP profile','updatedAt',stamp,
    'history',jsonb_build_array(note_)||coalesce(nullif(old_.payload->'history','null'),'[]'))));
 end loop;
 if jsonb_array_length(events_)>0 then
  receipt_:=public.transfer_portal_commit(c.admin_email,c.revision,'nvsp-final-duplicate-consolidation-20261211',events_);
  if coalesce((receipt_->>'retry')::boolean,false) or jsonb_array_length(receipt_->'events') is distinct from jsonb_array_length(events_) then
   raise exception 'Roster changed during consolidation; review again';
  end if;
 end if;
end $$;
commit;
