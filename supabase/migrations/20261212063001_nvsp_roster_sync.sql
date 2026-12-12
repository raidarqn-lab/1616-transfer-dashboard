-- Keep the portal's membership and the planner's draft edits on independent clocks.
-- A roster refresh must never make an unrelated map or score edit conflict.
alter table nova_evidence_private.pvp_workspace
 add column if not exists roster_revision bigint not null default 1;

-- Resolve the same portal identity for opening a profile and saving aliases.
-- Prefer one current record. Ambiguous historical matches never receive edits.
create or replace function nova_evidence_private.pvp_contact(uid text,player jsonb)
returns text language sql stable security invoker set search_path='' as $$
 with candidates as (
  select key,dense_rank() over(order by nova_evidence_private.is_current_nvsp(payload) desc,
   (payload->>'sourceUid'=uid) desc) priority
  from transfer_private.portal_records
  where kind='players' and coalesce(payload->>'deleted','false')<>'true'
   and coalesce(payload->>'status','')<>'deleted' and nullif(payload->>'mergedInto','') is null
   and payload->>'sourceUid'=any(array_prepend(uid,array(
    select jsonb_array_elements_text(case when jsonb_typeof(player->'altUids')='array'
     then player->'altUids' else '[]' end))))
 )
 select min(key) from candidates where priority=1 having count(*)=1
$$;
revoke all on function nova_evidence_private.pvp_contact(text,jsonb) from public,anon,authenticated;

-- One initial union preserves existing aliases in their original order. Future
-- profile edits replace the list, so a removed nickname cannot come back.
do $initial$
declare
 c transfer_private.portal_control%rowtype;
 entry record;
 names jsonb;
 changes jsonb:='[]';
 receipt jsonb;
begin
 select * into strict c from transfer_private.portal_control where singleton for update;
 for entry in
  select p.key,p.payload,j.value from nova_evidence_private.pvp_workspace w
   cross join lateral jsonb_each(w.players) j
   join transfer_private.portal_records p on p.kind='players' and
     p.key=nova_evidence_private.pvp_contact(j.key,j.value)
  where w.alliance='NvSP' and (j.value->'nicknames'<>'[]' or j.value->>'nickname' is not null)
 loop
  select coalesce(jsonb_agg(name order by pos),'[]') into names from (
   select trim(v) name,min(n) pos from jsonb_array_elements_text(
    coalesce(nullif(entry.payload->'aliases','null'),'[]') ||
    coalesce(nullif(entry.value->'nicknames','null'),'[]') ||
    jsonb_build_array(entry.value->>'nickname')) with ordinality as a(v,n)
   where nullif(trim(v),'') is not null group by trim(v)
  ) all_names;
  if names is distinct from coalesce(nullif(entry.payload->'aliases','null'),'[]') then
   if jsonb_array_length(names)>50 or exists(select 1 from jsonb_array_elements_text(names) x where length(x)>160)
   then raise exception 'Review existing nickname limits before syncing';end if;
   changes:=changes||jsonb_build_array(jsonb_build_object('kind','players','key',entry.key,
     'value',entry.payload||jsonb_build_object('aliases',names,'updatedAt',now())));
  end if;
 end loop;
 if jsonb_array_length(changes)>0 then
  receipt:=public.transfer_portal_commit(c.admin_email,c.revision,'nvsp-planner-alias-sync-20261212',changes);
  if coalesce((receipt->>'retry')::boolean,false) or jsonb_array_length(receipt->'events') is distinct from jsonb_array_length(changes)
   then raise exception 'Portal changed during nickname reconciliation';end if;
 end if;
end $initial$;

create or replace function nova_evidence_private.pvp_sync_members()
returns void language plpgsql security invoker set search_path='' as $$
declare
 saved jsonb;
 synced jsonb;
 stamp timestamptz:=clock_timestamp();
begin
 select players into strict saved from nova_evidence_private.pvp_workspace
 where alliance='NvSP' for update;

 -- Only current records can supply live data. Prefer the canonical portal key if
 -- a legacy transfer record has the same UID. Never match players by name.
 with roster as materialized (
  select distinct on (payload->>'sourceUid') payload->>'sourceUid' uid,payload p
  from transfer_private.portal_records
  where kind='players' and nova_evidence_private.is_current_nvsp(payload)
   and payload->>'sourceUid' ~ '^[0-9]{1,100}$'
  order by payload->>'sourceUid',(key=payload->>'sourceUid') desc,
    payload->>'rosterRefreshedAt' desc nulls last,key
 ), aliases as (
  select alt,min(key) uid from jsonb_each(saved)
  cross join lateral jsonb_array_elements_text(case when jsonb_typeof(value->'altUids')='array'
    then value->'altUids' else '[]' end) a(alt)
  where not (saved ? alt) and not exists(select 1 from roster where uid=key)
  group by alt having count(distinct key)=1
 ), resolved as (
  select case when a.uid is not null and count(*) over(partition by a.uid)=1
    then a.uid else r.uid end uid,r.p from roster r left join aliases a on a.alt=r.uid
 ), merged as (
  select coalesce(r.uid,s.key) id,s.value prior,
   case when r.uid is null then
    (case when s.value->'inAlliance'='false' then s.value
    else (s.value-'manualIn')||jsonb_build_object('inAlliance',false,'leftAt',stamp) end) ||
    coalesce((select jsonb_build_object('nicknames',coalesce(nullif(payload->'aliases','null'),'[]'),'nickname',null)
       from transfer_private.portal_records where kind='players' and key=nova_evidence_private.pvp_contact(s.key,s.value)),'{}')
   else
    (coalesce(s.value,'{}') - array['manualIn','kicked','review']) ||
    jsonb_build_object('uid',r.uid,'inAlliance',true,'leftAt',null,'demo',false,
     'name',coalesce(nullif(trim(p->>'name'),''),s.value->>'name',r.uid),
     'nicknames',coalesce(nullif(p->'aliases','null'),'[]'),'nickname',null,
     'rank',p->>'allianceRank','level',p->'hqLevel','avatarUrl',p->>'avatarUrl',
     'heroPower',case when p->>'power' ~ '^[0-9]{1,10}([.][0-9]+)?$'
                      then round((p->>'power')::numeric*1000000)
                      when jsonb_typeof(p->'heroPowerRaw')='number' then (p->>'heroPowerRaw')::numeric end,
     'gamePower',p->'gamePower',
     'oneHeroPower',coalesce(nullif(p->'strongestHeroPower','null'),s.value->'oneHeroPower')) ||
    case when nullif(trim(p->>'name'),'')<>s.value->>'name' and
       not (coalesce(s.value->'formerNames','[]') ? (s.value->>'name'))
     then jsonb_build_object('formerNames',
        (case when jsonb_typeof(s.value->'formerNames')='array' then s.value->'formerNames' else '[]' end)
        ||jsonb_build_array(s.value->>'name')) else '{}' end
   end member
  from jsonb_each(saved) s full join resolved r on r.uid=s.key
 )
 select coalesce(jsonb_object_agg(id,case when member is distinct from prior
    then member||jsonb_build_object('updatedAt',stamp) else member end),'{}')
 into synced from merged;
 if synced is distinct from saved then
  update nova_evidence_private.pvp_workspace set players=synced,roster_revision=roster_revision+1,
   updated_at=stamp where alliance='NvSP';
 end if;
end;$$;
revoke all on function nova_evidence_private.pvp_sync_members() from public,anon,authenticated;

-- Run once at commit after all rows of a roster import are visible. This catches
-- transfers, merges, edits and deletions even while nobody has the planner open.
create or replace function nova_evidence_private.pvp_after_roster_change()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if current_setting('nova.pvp_synced',true)='yes' then return null;end if;
 if (tg_op<>'INSERT' and old.kind='players' and (nova_evidence_private.is_current_nvsp(old.payload)
     or (tg_op='UPDATE' and old.payload->'aliases' is distinct from new.payload->'aliases'
      and exists(select from nova_evidence_private.pvp_workspace where players ? (old.payload->>'sourceUid')))))
 or (tg_op<>'DELETE' and new.kind='players' and nova_evidence_private.is_current_nvsp(new.payload)) then
  perform nova_evidence_private.pvp_sync_members();
  perform set_config('nova.pvp_synced','yes',true);
 end if;
 return null;
end;$$;
revoke all on function nova_evidence_private.pvp_after_roster_change() from public,anon,authenticated;
drop trigger if exists nvsp_planner_roster on transfer_private.portal_records;
create constraint trigger nvsp_planner_roster after insert or update or delete
 on transfer_private.portal_records deferrable initially deferred for each row
 execute function nova_evidence_private.pvp_after_roster_change();

select nova_evidence_private.pvp_sync_members();


create or replace function nova_evidence_private.pvp_store(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail');
 staff nova_evidence_private.hub_staff;
 doc nova_evidence_private.pvp_workspace;
 patch jsonb:=args->'patch';
 member_id text;
 rec record;
 activity jsonb;
 contact transfer_private.portal_records%rowtype;
 result jsonb;
begin
 select * into staff from nova_evidence_private.hub_staff
  where email=actor and status='active' and (role='master' or alliances ? 'NvSP');
 if not found then raise exception 'Access denied';end if;
 if op='hub-content-list' then
  select * into strict doc from nova_evidence_private.pvp_workspace where alliance='NvSP';
  if args->>'operation'='member' then
   member_id:=args->>'uid';
   if not coalesce(doc.players ? member_id,false) then return '{}'::jsonb;end if;
   return jsonb_build_object('key',nova_evidence_private.pvp_contact(member_id,doc.players->member_id),
    'name',doc.players->member_id->>'name');
  end if;
  if args->>'operation'='profile' then
   select payload->>'sourceUid' into member_id from transfer_private.portal_records
    where kind='players' and key=args->>'playerKey' and coalesce(payload->>'deleted','false')<>'true';
   return jsonb_build_object('uid',member_id,'events',coalesce((
    select jsonb_agg(value) from jsonb_each(doc.events)
    where value->>'status'='done' and (value->'registrations' ? member_id or value->'attended' ? member_id
     or value->'noShows' ? member_id or value#>'{scores,A}' ? member_id or value#>'{scores,B}' ? member_id)
   ),'[]'));
  end if;
  if (args->>'revision')=doc.revision::text then
   if args->>'rosterRevision'=doc.roster_revision::text then return jsonb_build_object('revision',doc.revision);end if;
   if args?'rosterRevision' then return jsonb_build_object('revision',doc.revision,
    'rosterRevision',doc.roster_revision,'players',doc.players);end if;
  end if;
  return jsonb_build_object('revision',doc.revision,'rosterRevision',doc.roster_revision,'version',1,'settings',doc.settings,'players',doc.players,
   'events',doc.events,'audit',case when staff.role='master' then doc.audit else (
    select coalesce(jsonb_agg(value),'[]') from jsonb_array_elements(doc.audit) where value->>'action' in ('move','tie-lottery','suggest','auto-out','lane-swap','lane-move')
   ) end);
 end if;
 if op<>'hub-content-save' or not coalesce(staff.events,false) then raise exception 'Access denied';end if;
 if jsonb_typeof(patch) is distinct from 'object' or octet_length(patch::text)>2000000 or
    patch - array['players','events','settings','audit','nicknameBase'] <> '{}'::jsonb then raise exception 'Invalid planner change';end if;
 select * into strict doc from nova_evidence_private.pvp_workspace where alliance='NvSP' for update;
 if (args->>'revision') is distinct from doc.revision::text then
  return jsonb_build_object('conflict',true,'revision',doc.revision);
 end if;
 if patch?'settings' then
  if jsonb_typeof(patch->'settings')<>'object' then raise exception 'Invalid settings';end if;
  doc.settings:=patch->'settings';
 end if;
 for rec in select key,value from jsonb_each(patch->'players') loop
  if rec.key in ('__proto__','constructor','prototype') or length(rec.key) not between 1 and 100 then raise exception 'Invalid player';end if;
  -- Roster identity and live stats are read-only here, even for older clients.
  -- Allow historical imports as former players only. Never delete stored identities.
  if rec.value='null'::jsonb then continue;
  elsif rec.value->>'uid' is distinct from rec.key or coalesce(rec.value->>'name','')='' then raise exception 'Invalid player';
  elsif doc.players ? rec.key then
   if patch->'nicknameBase' ? rec.key then
    -- The normal portal profile save handles authorization, validation, audit
    -- and downstream caches. Acquire portal locks without lock-order waits.
    perform 1 from transfer_private.portal_control where singleton for update nowait;
    select * into strict contact from transfer_private.portal_records where kind='players'
     and key=nova_evidence_private.pvp_contact(rec.key,doc.players->rec.key) for update nowait;
    if coalesce(nullif(contact.payload->'aliases','null'),'[]') is distinct from patch->'nicknameBase'->rec.key
     then raise exception 'Nicknames changed. Reload before saving';end if;
    if jsonb_typeof(rec.value->'nicknames') is distinct from 'array' then raise exception 'Invalid nicknames';end if;
    result:=public.nova_bounty_store('profile',jsonb_build_object('staffEmail',actor,'playerKey',contact.key,
     'profileOperation','save','expectedRevision',contact.revision,'confirmed',true,
     'changes',jsonb_build_object('aliases',rec.value->'nicknames')));
    if result#>'{details,aliases}' is distinct from rec.value->'nicknames'
     then raise exception 'Nickname save could not be verified';end if;
    doc.players:=jsonb_set(doc.players,array[rec.key,'nicknames'],rec.value->'nicknames');
   end if;
   doc.players:=jsonb_set(doc.players,array[rec.key],
     ((doc.players->rec.key) - array['fixed','fsp']) ||
     jsonb_build_object('fixed',rec.value->'fixed','fsp',rec.value->'fsp','updatedAt',now()));
  else
   doc.players:=jsonb_set(doc.players,array[rec.key],(rec.value-array['altUids','manualIn']) ||
    jsonb_build_object('inAlliance',false,'leftAt',now()));
  end if;
 end loop;
 for rec in select key,value from jsonb_each(patch->'events') loop
  if rec.key in ('__proto__','constructor','prototype') or length(rec.key) not between 1 and 100 then raise exception 'Invalid event';end if;
  if rec.value='null'::jsonb then doc.events:=doc.events-rec.key;
  elsif rec.value->>'id' is distinct from rec.key or coalesce(rec.value->>'mode','') not in ('desert','canyon')
   or jsonb_typeof(rec.value->'teams') is distinct from 'object'
   or jsonb_typeof(rec.value->'registrations') is distinct from 'object' then raise exception 'Invalid event';
  else doc.events:=jsonb_set(doc.events,array[rec.key],rec.value);end if;
 end loop;
 select coalesce(jsonb_agg(value||jsonb_build_object('user',nova_evidence_private.admin_name(actor),'at',now())),'[]')
  into activity from jsonb_array_elements(patch->'audit') where jsonb_typeof(value)='object';
 select coalesce(jsonb_agg(value order by ord),'[]') into doc.audit from
  jsonb_array_elements(activity||doc.audit) with ordinality as logs(value,ord) where ord<=5000;
 update nova_evidence_private.pvp_workspace set players=doc.players,events=doc.events,settings=doc.settings,
  audit=doc.audit,revision=revision+1,updated_at=now() where alliance='NvSP' returning revision into doc.revision;
 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
 values(actor,'pvp-save','NvSP',jsonb_build_object('revision',doc.revision,'actions',jsonb_array_length(activity)));
 return jsonb_build_object('revision',doc.revision);
end;$$;
revoke all on function nova_evidence_private.pvp_store(text,jsonb) from public,anon,authenticated;
