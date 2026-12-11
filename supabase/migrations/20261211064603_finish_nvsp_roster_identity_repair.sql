begin;
create or replace function nova_evidence_private.nvsp_roster_refresh_store(action text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text:=lower(args->>'staffEmail');me nova_evidence_private.hub_staff; c transfer_private.portal_control%rowtype;
 d jsonb:=args->'import';m jsonb;p transfer_private.portal_records%rowtype; patch jsonb;changes jsonb:='[]';missing jsonb;
 uids text[]:=array[]::text[];matched text[]:=array[]::text[]; n integer;eligible_count integer;review_records jsonb;f text;v jsonb;k text;state text;reason text;
 at_ timestamptz;rename boolean;digest_ text;revision_ bigint; selected_ jsonb:=args->'selected';s jsonb;old jsonb;q jsonb;
 before_ jsonb:='[]';events_ jsonb:='[]';receipt jsonb;stored nova_evidence_private.nvsp_roster_refreshes%rowtype;
 applying boolean:=args->>'operation'='apply';stamp text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
 select * into me from nova_evidence_private.hub_staff where email=actor and status='active';
 if me.email is null or not(me.role='master' or me.alliances ? 'NvSP') then raise exception 'Access denied';end if;
 if action='hub-content-list' then
  return jsonb_build_object('canImport',me.role='master','lastImport',(select jsonb_build_object('at',imported_at,'sourceAt',source_at,'updated',result->'updated','added',result->'added') from nova_evidence_private.nvsp_roster_refreshes order by imported_at desc limit 1));
 end if;
 if action<>'hub-content-save' or me.role<>'master' then raise exception 'Administrator required';end if;
 if coalesce(args->>'operation','') not in ('preview','apply') then raise exception 'Choose preview or apply';end if;
 if jsonb_typeof(d) is distinct from 'object' or d->>'nvspRoster' is distinct from '1' or d->>'wz' is distinct from '1616' or jsonb_typeof(d->'members') is distinct from 'array' then raise exception 'Paste an NvSP roster export for server 1616';end if;
 if jsonb_array_length(d->'members') not between 1 and 150 or octet_length(d::text)>500000 then raise exception 'Roster exceeds import limits';end if;
 at_:=(d->>'at')::timestamptz;
 if at_ is null or not isfinite(at_) or at_>now()+interval '10 minutes' or at_<now()-interval '30 days' then raise exception 'Use a roster copied within the last 30 days';end if;
 if jsonb_typeof(d->'updateNames') is distinct from 'boolean' then raise exception 'Choose whether to update names';end if;
 rename:=(d->>'updateNames')::boolean;
 if applying then
  select * into strict c from transfer_private.portal_control where singleton for update;
  select * into stored from nova_evidence_private.nvsp_roster_refreshes where digest=args->>'expectedDigest';
  if found then
   if stored.input=d and stored.selected=selected_ then return stored.result;end if;
   raise exception 'This preview has already been applied';
  end if;
 else select * into strict c from transfer_private.portal_control where singleton;end if;
 revision_:=c.revision;digest_:=md5(d::text||revision_::text);
 for m in select value from jsonb_array_elements(d->'members') loop
  if jsonb_typeof(m->'uid') is distinct from 'string' or m->>'uid' !~ '^[0-9]{1,30}$' or m->>'uid'=any(uids) then raise exception 'Unique player IDs are required';end if;
  uids:=array_append(uids,m->>'uid');
  if jsonb_typeof(m->'name') is distinct from 'string' or length(trim(m->>'name')) not between 1 and 160 then raise exception 'Invalid player name';end if;
  for f,v in select * from jsonb_each(m) loop
   if f in ('uid','name') then continue;
   elsif f='avatarUrl' then
    if v<>'null' and (jsonb_typeof(v)<>'string' or length(v#>>'{}')>2048 or v#>>'{}' !~ '^https://lastwar-cdn[.]akamaized[.]net/[^[:space:]]+$') then raise exception 'Invalid player photo URL';end if;
   elsif f='rank' then
    if v<>'null' and (jsonb_typeof(v)<>'string' or v#>>'{}' !~ '^R[1-5]$') then raise exception 'Invalid rank';end if;
   elsif f in ('level','power','kills','professionLevel','heroPower') then
    if v<>'null' and (jsonb_typeof(v)<>'number' or (v::text)::numeric<0 or (v::text)::numeric>1000000000000000) then raise exception 'Invalid player statistic';end if;
    if f='level' and v<>'null' and ((v::text)::numeric>100 or trunc((v::text)::numeric)<>(v::text)::numeric) then raise exception 'Invalid HQ level';end if;
   elsif f='thpSeenAt' then
    if v<>'null' and (jsonb_typeof(v)<>'string' or not isfinite((v#>>'{}')::timestamptz)) then raise exception 'Invalid power observation date';end if;
   elsif f='thpIsLegacy' then
    if jsonb_typeof(v) is distinct from 'boolean' then raise exception 'Invalid power quality flag';end if;
   elsif f='powerSource' then
    if jsonb_typeof(v) is distinct from 'string' or length(v#>>'{}')>100 then raise exception 'Invalid power source';end if;
   else raise exception 'Unsupported roster field: %',f;end if;
  end loop;
  select count(*) into n from transfer_private.portal_records where kind='players' and payload->>'sourceUid'=m->>'uid'
   and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;
  p:=null;reason:=null;state:='update';k:=null;
  -- Older transfer records can share an ID with the canonical current member.
  -- Only resolve automatically when exactly one current NvSP record matches,
  -- and its stable record key is the same game UID (or the importer UID key).
  if n>1 then
   select count(*) into eligible_count from transfer_private.portal_records
   where kind='players' and payload->>'sourceUid'=m->>'uid'
    and payload->>'server'='1616' and regexp_replace(lower(payload->>'alliance'),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire')
    and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;
   if eligible_count=1 then
    select * into p from transfer_private.portal_records where kind='players' and payload->>'sourceUid'=m->>'uid'
     and key in (m->>'uid','lw-'||(m->>'uid')) and payload->>'server'='1616'
     and regexp_replace(lower(payload->>'alliance'),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire')
     and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;
    if found then n:=1;end if;
   end if;
  end if;
  if n>1 then state:='blocked';reason:='Player ID is linked to more than one record';
  elsif n=1 then
   if p.key is null then select * into p from transfer_private.portal_records where kind='players' and payload->>'sourceUid'=m->>'uid' and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;end if;k:=p.key;
   if coalesce(p.payload->>'deleted','false')='true' or nullif(p.payload->>'mergedInto','') is not null then state:='blocked';reason:='Existing record is archived or merged; review its active record';end if;
  else
   k:='lw-'||(m->>'uid');state:='new';
   if exists(select 1 from transfer_private.portal_records where kind='players' and payload->>'sourceUid'=m->>'uid') then state:='blocked';reason:='Existing record is archived or merged; review its active record';
   elsif exists(select 1 from transfer_private.portal_records where kind='players' and (key=k or (coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null and lower(trim(payload->>'name'))=lower(trim(m->>'name'))))) then state:='blocked';reason:='A record with this name or ID already exists; link its player ID first';end if;
  end if;
  review_records:='[]';
  if state='blocked' then
   patch:='{}';
   select coalesce(jsonb_agg(jsonb_build_object('key',key,'name',payload->>'name','uid',payload->>'sourceUid',
    'server',payload->>'server','alliance',payload->>'alliance','deleted',coalesce(payload->>'deleted','false')='true','mergedInto',payload->>'mergedInto') order by key),'[]') into review_records
   from transfer_private.portal_records where kind='players' and (payload->>'sourceUid'=m->>'uid' or key='lw-'||(m->>'uid') or lower(trim(payload->>'name'))=lower(trim(m->>'name')));
  else
   patch:=nova_evidence_private.nvsp_roster_patch(m,coalesce(p.payload,'{}'),rename or state='new',at_);
   if state='new' then patch:=patch||jsonb_build_object('name',m->>'name','alliance','NvSP','server','1616','sourceUid',m->>'uid','allianceRank',m->'rank');
   else
    -- The freshly copied NvSP roster is the membership evidence for this exact UID.
    -- Do not let an older export move a member back after a newer roster refresh.
    if at_>=coalesce(nullif(p.payload->>'rosterRefreshedAt','')::timestamptz,'-infinity'::timestamptz) then
     if p.payload->>'alliance' is distinct from 'NvSP' then patch:=patch||jsonb_build_object('alliance','NvSP');end if;
     if p.payload->>'server' is distinct from '1616' then patch:=patch||jsonb_build_object('server','1616');end if;
    end if;
    matched:=array_append(matched,k);if patch='{}' then state:='unchanged';end if;
   end if;
  end if;
  changes:=changes||jsonb_build_array(jsonb_build_object('uid',m->>'uid','key',k,'name',coalesce(p.payload->>'name',m->>'name'),'sourceName',m->>'name','state',state,'reason',reason,'reviewRecords',review_records,'patch',patch,'before',(select coalesce(jsonb_object_agg(e.field,p.payload->e.field),'{}') from jsonb_object_keys(patch) e(field))));
 end loop;
 select coalesce(jsonb_agg(jsonb_build_object('key',key,'name',payload->>'name') order by lower(payload->>'name')),'[]') into missing
 from transfer_private.portal_records where kind='players' and payload->>'server'='1616' and regexp_replace(lower(payload->>'alliance'),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire') and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null and not(coalesce(payload->>'sourceUid','')=any(uids));
 if not applying then return jsonb_build_object('digest',digest_,'rows',changes,'missing',missing,'sourceAt',at_);end if;
 if args->>'expectedDigest' is distinct from digest_ then raise exception 'Records changed after preview. Review the import again';end if;
 if jsonb_typeof(selected_) is distinct from 'array' or jsonb_array_length(selected_) not between 1 and 100 then raise exception 'Select 1 to 100 players to update';end if;
 if (select count(distinct e.v) from jsonb_array_elements_text(selected_) e(v))<>jsonb_array_length(selected_) or exists(select 1 from jsonb_array_elements(selected_) e(v) where jsonb_typeof(e.v)<>'string') then raise exception 'Invalid player selection';end if;
 for s in select value from jsonb_array_elements(selected_) loop
  select value into m from jsonb_array_elements(changes) where value->>'uid'=s#>>'{}' and value->>'state' in ('update','new');
  if not found then raise exception 'Selected player is not eligible for this import';end if;
  select payload into old from transfer_private.portal_records where kind='players' and key=m->>'key' for update;
  before_:=before_||jsonb_build_array(jsonb_build_object('key',m->>'key','payload',old));
  if m->>'state'='new' then old:=jsonb_build_object('id',m->>'key','general',true,'createdAt',stamp,'history','[]'::jsonb);end if;
  q:=old||(m->'patch');
  if m->>'state'='update' and m->'patch' ? 'name' then q:=q||jsonb_build_object('previousGameNames',coalesce(old->'previousGameNames','[]')||jsonb_build_array(jsonb_build_object('name',old->>'name','date',stamp,'source','LWServers roster import')));end if;
  if m->'patch' ? 'power' then
   select value into v from jsonb_array_elements(d->'members') where value->>'uid'=m->>'uid';
   q:=q||jsonb_build_object('fieldSources',coalesce(old->'fieldSources','{}')||jsonb_build_object('power',jsonb_build_object('source','LWServers public snapshot','observedAt',v->'thpSeenAt','retrievedAt',stamp,'uid',m->'uid')));
  end if;
  q:=q||jsonb_build_object('rosterRefreshedAt',at_,'updatedAt',stamp,'history',jsonb_build_array(jsonb_build_object('by',nova_evidence_private.admin_name(actor),'actorId',actor,'when',stamp,'source','LWServers roster import','batchId',digest_,'text','Imported reviewed NvSP profile changes. Existing rank, designation, nicknames and assignments preserved.','previousValues',m->'before','updatedValues',m->'patch'))||coalesce(old->'history','[]'));
  events_:=events_||jsonb_build_array(jsonb_build_object('kind','players','key',m->>'key','value',q));
 end loop;
 receipt:=public.transfer_portal_commit(c.admin_email,c.revision,'nvsp-roster-'||digest_,events_);
 if coalesce((receipt->>'retry')::boolean,false) or jsonb_array_length(receipt->'events') is distinct from jsonb_array_length(selected_) then raise exception 'Roster changed during import. Review again';end if;
 receipt:=jsonb_build_object('ok',true,'updated',(select count(*) from jsonb_array_elements(changes) r where r->>'state'='update' and selected_ ? (r->>'uid')),'added',(select count(*) from jsonb_array_elements(changes) r where r->>'state'='new' and selected_ ? (r->>'uid')),'revision',receipt->'revision','sourceAt',at_);
 insert into nova_evidence_private.nvsp_roster_refreshes(digest,actor,source_at,input,selected,result,before_data) values(digest_,actor,at_,d,selected_,receipt,before_);
 return receipt;
end;
$$;
revoke all on function nova_evidence_private.nvsp_roster_refresh_store(text,jsonb) from public,anon,authenticated;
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
