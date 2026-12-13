begin;
-- Never reinstall the pre-privacy dispatcher on an upgraded queue.
do $$
begin
 if to_regprocedure('nova_evidence_private.recruitment_waitlist_snapshot(boolean)') is not null then
  raise exception 'Private waitlist installed. Use the versioned migrations.';
 end if;
end;
$$;
-- NvSP leadership queue. This is separate from the player roster and does not
-- assign ranks, alliance membership, transfer seats, or member-site content.
create table if not exists nova_evidence_private.recruitment_waitlist (
 id uuid primary key,
 name text not null check (char_length(name) between 1 and 120),
 current_alliance text not null default '' check (char_length(current_alliance)<=80),
 server integer check (server between 1 and 99999),
 hq integer check (hq between 1 and 100),
 power numeric check (power>0 and power<=1000000000000),
 request_date date not null check (isfinite(request_date)),
 status text not null default 'waiting' check (status in ('waiting','joined','withdrawn')),
 revision bigint not null default 1 check (revision>0),
 created_at timestamptz not null default clock_timestamp(),
 created_by text not null,
 updated_at timestamptz not null default clock_timestamp(),
 updated_by text not null
);
-- Existing manual requests stay unlinked until a leader explicitly selects a
-- contact. No name-based backfill: names can move between accounts.
alter table nova_evidence_private.recruitment_waitlist
 add column if not exists player_key text,
 add column if not exists avatar_url text,
 add column if not exists aliases jsonb not null default '[]'::jsonb,
 add column if not exists previous_names jsonb not null default '[]'::jsonb;
create unique index if not exists recruitment_waitlist_one_waiting_contact
 on nova_evidence_private.recruitment_waitlist(player_key)
 where status='waiting' and player_key is not null;
create index if not exists recruitment_waitlist_request_order
 on nova_evidence_private.recruitment_waitlist(request_date,created_at,id);
create table if not exists nova_evidence_private.recruitment_waitlist_notes (
 id uuid primary key,
 entry_id uuid not null references nova_evidence_private.recruitment_waitlist(id),
 body text not null check (char_length(body) between 1 and 2000),
 author text not null,
 actor text not null,
 created_at timestamptz not null default clock_timestamp()
);
create index if not exists recruitment_waitlist_notes_entry
 on nova_evidence_private.recruitment_waitlist_notes(entry_id,created_at,id);
create table if not exists nova_evidence_private.recruitment_waitlist_order (
 singleton boolean primary key default true check (singleton),
 priority_order uuid[] not null default '{}',
 revision bigint not null default 0 check (revision>=0)
);
insert into nova_evidence_private.recruitment_waitlist_order(singleton)
 values(true) on conflict do nothing;
create table if not exists nova_evidence_private.recruitment_waitlist_receipts (
 mutation_id uuid primary key,
 actor text not null,
 request jsonb not null,
 created_at timestamptz not null default clock_timestamp()
);
alter table nova_evidence_private.recruitment_waitlist enable row level security;
alter table nova_evidence_private.recruitment_waitlist_notes enable row level security;
alter table nova_evidence_private.recruitment_waitlist_order enable row level security;
alter table nova_evidence_private.recruitment_waitlist_receipts enable row level security;
revoke all on nova_evidence_private.recruitment_waitlist,
 nova_evidence_private.recruitment_waitlist_notes,
 nova_evidence_private.recruitment_waitlist_order,
 nova_evidence_private.recruitment_waitlist_receipts from public,anon,authenticated;

-- Produce a deliberately small contact projection. Never expose contact notes,
-- application details, or hero power (payload.power is measured in millions).
create or replace function nova_evidence_private.recruitment_waitlist_contact(player_key text,p jsonb)
returns jsonb language sql immutable set search_path='' as $$
 with identity_names as (
  select 'alias' category,btrim(case when jsonb_typeof(p->'nickname')='string' then p->>'nickname' end) name,1::bigint position
  union all select 'alias',btrim(case when jsonb_typeof(p->'translatedName')='string' then p->>'translatedName' end),2
  union all select 'alias',btrim(case jsonb_typeof(v) when 'string' then v#>>'{}' when 'object' then v->>'name' end),n+2
   from jsonb_array_elements(case when jsonb_typeof(p->'aliases')='array' then p->'aliases' else '[]'::jsonb end) with ordinality a(v,n)
  union all select 'previous',btrim(case when jsonb_typeof(p->'previousName')='string' then p->>'previousName' end),0
  union all select 'previous',btrim(case jsonb_typeof(v) when 'string' then v#>>'{}' when 'object' then v->>'name' end),n
   from jsonb_array_elements(case when jsonb_typeof(p->'previousGameNames')='array' then p->'previousGameNames' else '[]'::jsonb end) with ordinality a(v,n)
 ), names as (
  select distinct on (category,lower(name)) category,name,position from identity_names
   where nullif(name,'') is not null and lower(name) is distinct from lower(btrim(p->>'name'))
    and name !~* '^new\s+contact$'
   order by category,lower(name),position
 ), numbers as (
  select case when p->>'hqLevel' ~ '^[0-9]{1,3}$' then (p->>'hqLevel')::integer end hq,
   case when p->>'gamePower' ~ '^[0-9]{1,13}(\.[0-9]{1,3})?$' then (p->>'gamePower')::numeric end power
 ), state as (
  select case when player_key is null then 'unlinked' when p is null then 'missing'
   when coalesce(p->>'deleted','false')='true' then 'deleted'
   when nullif(btrim(p->>'mergedInto'),'') is not null then 'merged'
   when p->>'server' is distinct from '1616' then 'moved'
   when jsonb_typeof(p->'name') is distinct from 'string' or nullif(btrim(p->>'name'),'') is null or btrim(p->>'name') ~* '^new\s+contact$'
    or char_length(btrim(p->>'name'))>120 then 'invalid' else 'linked' end status
 )
 select jsonb_build_object('playerKey',player_key,'name',btrim(p->>'name'),
  'currentAlliance',left(btrim(coalesce(p->>'alliance','')),80),
  'hq',case when hq between 1 and 100 then hq end,
  'power',case when power>0 and power<=1000000000000 then power end,
  'avatarUrl',nullif(p->>'avatarUrl',''),
  'aliases',coalesce((select jsonb_agg(name order by position,name) from names where category='alias'),'[]'::jsonb),
  'previousNames',coalesce((select jsonb_agg(name order by position,name) from names where category='previous'),'[]'::jsonb),
  'contactAvailable',status='linked','contactStatus',status,
  'contactReason',case status when 'unlinked' then 'Select an existing contact to link this request.'
   when 'missing' then 'The linked contact is no longer available. Saved details are shown.'
   when 'deleted' then 'The linked contact was removed. Saved details are shown.'
   when 'merged' then 'The linked contact was merged. Saved details are shown; the account link has not changed.'
   when 'moved' then 'The linked contact is no longer on 1616. Saved details are shown.'
   when 'invalid' then 'The linked contact needs a valid player name. Saved details are shown.' else '' end)
 from numbers cross join state
$$;
revoke all on function nova_evidence_private.recruitment_waitlist_contact(text,jsonb) from public,anon,authenticated;

create or replace function nova_evidence_private.recruitment_waitlist_contacts(query_value text,page_value integer)
returns jsonb language sql stable security definer set search_path='' as $$
 with contacts as (
  select p.key,nova_evidence_private.recruitment_waitlist_contact(p.key,p.payload) profile
  from transfer_private.portal_records p where p.kind='players' and p.payload->>'server'='1616'
   and coalesce(p.payload->>'deleted','false')<>'true' and nullif(btrim(p.payload->>'mergedInto'),'') is null
 ), matching as (
  select * from contacts where profile->>'contactStatus'='linked' and
   (query_value='' or strpos(lower(profile->>'name'),lower(query_value))>0
    or exists(select 1 from jsonb_array_elements_text((profile->'aliases')||(profile->'previousNames')) n
     where strpos(lower(n),lower(query_value))>0))
 ), page as (
  select *,row_number() over (order by case when lower(profile->>'name')=lower(query_value) then 0
   when starts_with(lower(profile->>'name'),lower(query_value)) then 1 else 2 end,lower(profile->>'name'),key) position
  from matching order by position
  limit 51 offset page_value*50
 )
 select jsonb_build_object('kind','recruitment-waitlist','page',page_value,'hasMore',(select count(*)>50 from page),
  'contacts',coalesce((select jsonb_agg((profile-'contactAvailable'-'contactStatus'-'contactReason')||jsonb_build_object(
   'waitingEntryId',(select r.id from nova_evidence_private.recruitment_waitlist r where r.player_key=key and r.status='waiting')) order by position)
   from page where position<=page_value*50+50),'[]'::jsonb))
$$;
revoke all on function nova_evidence_private.recruitment_waitlist_contacts(text,integer) from public,anon,authenticated;

create or replace function nova_evidence_private.recruitment_waitlist_snapshot()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('kind','recruitment-waitlist','canEdit',true,
  'entries',coalesce((select jsonb_agg((case when contact.profile->>'contactStatus'='linked' then contact.profile else
    contact.profile||jsonb_build_object('name',r.name,'currentAlliance',r.current_alliance,'hq',r.hq,'power',r.power,
     'avatarUrl',r.avatar_url,'aliases',r.aliases,'previousNames',r.previous_names) end)||jsonb_build_object(
   'id',r.id,'entryMode',case when r.player_key is null then 'manual' else 'contact' end,
   'server',case when contact.profile->>'contactStatus'='linked' then 1616 else r.server end,
   'requestDate',to_char(r.request_date,'YYYY-MM-DD'),
   'status',r.status,'revision',r.revision,'createdAt',r.created_at,'updatedAt',r.updated_at,
   'notes',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'body',n.body,
    'author',n.author,'createdAt',n.created_at) order by n.created_at,n.id)
    from nova_evidence_private.recruitment_waitlist_notes n where n.entry_id=r.id),'[]'::jsonb)
   )||case when r.player_key is null then jsonb_build_object('avatarUrl',null,'aliases','[]'::jsonb,
    'previousNames','[]'::jsonb,'contactReason','') else '{}'::jsonb end order by r.request_date,r.created_at,r.id)
   from nova_evidence_private.recruitment_waitlist r
   left join transfer_private.portal_records p on p.kind='players' and p.key=r.player_key
   cross join lateral (select nova_evidence_private.recruitment_waitlist_contact(r.player_key,p.payload) profile) contact),'[]'::jsonb),
  'priorityOrder',to_jsonb(o.priority_order),'orderRevision',o.revision)
 from nova_evidence_private.recruitment_waitlist_order o where singleton
$$;
revoke all on function nova_evidence_private.recruitment_waitlist_snapshot() from public,anon,authenticated;

create or replace function nova_evidence_private.recruitment_waitlist_store(action text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail');
 me nova_evidence_private.hub_staff;
 operation_name text:=args->>'operation';
 mutation_id_value uuid;
 entry_id_value uuid;
 request_value jsonb;
 previous_receipt nova_evidence_private.recruitment_waitlist_receipts;
 current_row nova_evidence_private.recruitment_waitlist;
 saved nova_evidence_private.recruitment_waitlist;
 board nova_evidence_private.recruitment_waitlist_order;
 expected bigint;
 entry_mode text;
 player_key_value text;
 manual_name text;
 manual_alliance text;
 manual_hq integer;
 manual_power numeric;
 contact_payload jsonb;
 contact_value jsonb;
 query_value text;
 page_value integer:=0;
 date_value date;
 status_value text;
 note_value text;
 new_order uuid[];
 previous_value jsonb;
 next_value jsonb;
 uuid_pattern constant text:='^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
 select * into me from nova_evidence_private.hub_staff s
  where s.email=actor and s.status='active' for share;
 if me.email is null or not coalesce(me.role='master'
  or (jsonb_typeof(me.alliances)='array' and me.alliances ? 'NvSP'),false) then
  return jsonb_build_object('error','NvSP leadership access is required.');
 end if;
 if args->>'alliance' is distinct from 'NvSP' then
  return jsonb_build_object('error','This recruitment waitlist belongs to NvSP.');
 end if;
 if action='hub-content-list' then
  if operation_name='contacts' then
   if (args ? 'query' and jsonb_typeof(args->'query') is distinct from 'string')
    or char_length(coalesce(args->>'query',''))>120 then
    return jsonb_build_object('error','Search contacts using up to 120 characters.');
   end if;
   query_value:=btrim(coalesce(args->>'query',''));
   if args ? 'page' then
    if coalesce(args->>'page','') !~ '^[0-9]{1,4}$' then
     return jsonb_build_object('error','Choose a valid contacts page.');end if;
    page_value:=(args->>'page')::integer;
   end if;
   return nova_evidence_private.recruitment_waitlist_contacts(query_value,page_value);
  end if;
  return nova_evidence_private.recruitment_waitlist_snapshot();
 end if;
 if action is distinct from 'hub-content-save' or operation_name is null
  or operation_name not in ('save','note','reorder','archive','restore') then
  return jsonb_build_object('error','Choose a valid waitlist action.');
 end if;
 if coalesce(args->>'mutationId','') !~* uuid_pattern then
  return jsonb_build_object('error','Reopen the editor before saving this request.');
 end if;
 mutation_id_value:=(args->>'mutationId')::uuid;
 -- Snapshot only business inputs, not identity tokens or transport metadata.
 request_value:=jsonb_build_object('operation',operation_name,'id',args->'id',
  'revision',args->'revision','name',args->'name','currentAlliance',args->'currentAlliance',
  'server',args->'server','hq',args->'hq','power',args->'power','requestDate',args->'requestDate',
  'body',args->'body','status',args->'status','orderRevision',args->'orderRevision',
  'priorityOrder',args->'priorityOrder')||case when args ? 'playerKey' then jsonb_build_object('playerKey',args->'playerKey') else '{}'::jsonb end
  ||case when args ? 'entryMode' then jsonb_build_object('entryMode',args->'entryMode') else '{}'::jsonb end;
 -- One board lock keeps create/archive/restore and custom reorder atomic.
 select * into board from nova_evidence_private.recruitment_waitlist_order where singleton for update;
 select * into previous_receipt from nova_evidence_private.recruitment_waitlist_receipts
  where mutation_id=mutation_id_value;
 if previous_receipt.mutation_id is not null then
  if previous_receipt.actor is distinct from actor or previous_receipt.request is distinct from request_value then
   return jsonb_build_object('error','This save identifier was already used. Refresh before making a different change.');
  end if;
  -- A successful retry returns current data, never an old saved snapshot.
  return jsonb_build_object('ok',true,'replayed',true)||nova_evidence_private.recruitment_waitlist_snapshot();
 end if;

 if operation_name='reorder' then
  if coalesce(args->>'orderRevision','') !~ '^[0-9]{1,15}$' then
   return jsonb_build_object('error','Refresh the waitlist before changing priority.');
  end if;
  if (args->>'orderRevision')::bigint<>board.revision then
   return jsonb_build_object('error','Another leader changed the priority list. Refresh before rearranging it.');
  end if;
  if jsonb_typeof(args->'priorityOrder') is distinct from 'array' then
   return jsonb_build_object('error','Send the complete waiting list in priority order.');
  end if;
  if exists(select 1 from jsonb_array_elements(args->'priorityOrder') v
   where jsonb_typeof(v) is distinct from 'string' or (v#>>'{}') !~* uuid_pattern) then
   return jsonb_build_object('error','Choose valid players in the priority list.');
  end if;
  select coalesce(array_agg(v::uuid order by n),'{}'::uuid[]) into new_order
   from jsonb_array_elements_text(args->'priorityOrder') with ordinality a(v,n);
  if cardinality(new_order)<>(select count(distinct v) from unnest(new_order) v)
   or (select array_agg(v order by v) from unnest(new_order) v)
    is distinct from (select array_agg(r.id order by r.id) from nova_evidence_private.recruitment_waitlist r where r.status='waiting') then
   return jsonb_build_object('error','Priority must contain every waiting player exactly once. Refresh the list.');
  end if;
  previous_value:=jsonb_build_object('priorityOrder',board.priority_order,'orderRevision',board.revision);
  update nova_evidence_private.recruitment_waitlist_order
   set priority_order=new_order,revision=revision+1 where singleton;
  next_value:=jsonb_build_object('priorityOrder',new_order,'orderRevision',board.revision+1);
 else
  if coalesce(args->>'id','') !~* uuid_pattern or coalesce(args->>'revision','') !~ '^[0-9]{1,15}$' then
   return jsonb_build_object('error','Refresh the waitlist before saving this player.');
  end if;
  entry_id_value:=(args->>'id')::uuid;expected:=(args->>'revision')::bigint;
  select * into current_row from nova_evidence_private.recruitment_waitlist where id=entry_id_value for update;
  if coalesce(current_row.revision,0)<>expected then
   return jsonb_build_object('error','Another leader changed this request. Keep your draft and refresh before saving.');
  end if;
  if operation_name<>'save' and current_row.id is null then
   return jsonb_build_object('error','Choose an existing waitlist request.');
  end if;
  previous_value:=case when current_row.id is not null then to_jsonb(current_row) end;
  if operation_name='save' then
   entry_mode:=case when args ? 'entryMode' then args->>'entryMode' else 'contact' end;
   if entry_mode is null or entry_mode not in ('manual','contact') then
    return jsonb_build_object('error','Choose Contact or Manual Entry before saving.');end if;
   if entry_mode='manual' then
    if current_row.player_key is not null then
     return jsonb_build_object('error','This request is already linked to its player account and cannot become a manual entry.');end if;
    if (args ? 'playerKey' and jsonb_typeof(args->'playerKey') not in ('string','null'))
     or nullif(btrim(args->>'playerKey'),'') is not null then
     return jsonb_build_object('error','A manual entry cannot include a contact link. Choose Contact to link a player.');end if;
    if jsonb_typeof(args->'name') is distinct from 'string' then
     return jsonb_build_object('error','Enter a name or private label of up to 120 characters.');end if;
    manual_name:=btrim(args->>'name');
    if char_length(manual_name) not between 1 and 120 then
     return jsonb_build_object('error','Enter a name or private label of up to 120 characters.');end if;
    if args ? 'currentAlliance' and jsonb_typeof(args->'currentAlliance') not in ('string','null') then
     return jsonb_build_object('error','Enter a current alliance of up to 80 characters.');end if;
    manual_alliance:=btrim(coalesce(args->>'currentAlliance',''));
    if char_length(manual_alliance)>80 then return jsonb_build_object('error','Enter a current alliance of up to 80 characters.');end if;
    if nullif(btrim(args->>'hq'),'') is not null then
     if btrim(args->>'hq') !~ '^[0-9]{1,3}$' then return jsonb_build_object('error','Enter an HQ level from 1 to 100.');end if;
     manual_hq:=btrim(args->>'hq')::integer;
     if manual_hq not between 1 and 100 then return jsonb_build_object('error','Enter an HQ level from 1 to 100.');end if;
    end if;
    if nullif(btrim(args->>'power'),'') is not null then
     if btrim(args->>'power') !~ '^[0-9]{1,13}(\.[0-9]{1,3})?$' then return jsonb_build_object('error','Enter a valid total power value.');end if;
     manual_power:=btrim(args->>'power')::numeric;
     if manual_power<=0 or manual_power>1000000000000 then return jsonb_build_object('error','Enter a valid total power value.');end if;
    end if;
    -- Confidential labels are never matched to the directory, even if they happen
    -- to equal a contact name. Linking is a separate, explicit contact save.
    player_key_value:=null;
    contact_value:=jsonb_build_object('name',manual_name,'currentAlliance',manual_alliance,
     'hq',manual_hq,'power',manual_power,'avatarUrl',null,'aliases','[]'::jsonb,'previousNames','[]'::jsonb);
   else
   if jsonb_typeof(args->'playerKey') is distinct from 'string'
    or char_length(btrim(args->>'playerKey')) not between 1 and 240 then
    return jsonb_build_object('error','Select an existing 1616 contact before saving this request.');end if;
   player_key_value:=btrim(args->>'playerKey');
   if current_row.player_key is not null and current_row.player_key<>player_key_value then
    return jsonb_build_object('error','This request is already linked to its player account. The contact cannot be changed.');end if;
   select p.payload into contact_payload from transfer_private.portal_records p
    where p.kind='players' and p.key=player_key_value for share;
   contact_value:=nova_evidence_private.recruitment_waitlist_contact(player_key_value,contact_payload);
   if contact_value->>'contactStatus'<>'linked' then
    return jsonb_build_object('error','Select a current 1616 contact. '||(contact_value->>'contactReason'));end if;
   if coalesce(current_row.status,'waiting')='waiting' and exists(
    select 1 from nova_evidence_private.recruitment_waitlist r
     where r.player_key=player_key_value and r.status='waiting' and r.id<>entry_id_value) then
    return jsonb_build_object('error','This player already has an active waitlist request. Open their existing request.');end if;
   end if;
   if coalesce(args->>'requestDate','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    return jsonb_build_object('error','Choose a valid request date.');
   end if;
   begin date_value:=(args->>'requestDate')::date;
   exception when datetime_field_overflow or invalid_datetime_format then
    return jsonb_build_object('error','Choose a valid request date.');end;
   if current_row.id is null then
    insert into nova_evidence_private.recruitment_waitlist(id,player_key,name,current_alliance,server,hq,power,
     avatar_url,aliases,previous_names,request_date,created_by,updated_by)
     values(entry_id_value,player_key_value,contact_value->>'name',contact_value->>'currentAlliance',1616,
      (contact_value->>'hq')::integer,(contact_value->>'power')::numeric,contact_value->>'avatarUrl',
      contact_value->'aliases',contact_value->'previousNames',date_value,actor,actor) returning * into saved;
    update nova_evidence_private.recruitment_waitlist_order
     set priority_order=array_append(priority_order,entry_id_value),revision=revision+1 where singleton;
   else
    update nova_evidence_private.recruitment_waitlist set player_key=player_key_value,
     name=contact_value->>'name',current_alliance=contact_value->>'currentAlliance',server=1616,
     hq=(contact_value->>'hq')::integer,power=(contact_value->>'power')::numeric,avatar_url=contact_value->>'avatarUrl',
     aliases=contact_value->'aliases',previous_names=contact_value->'previousNames',request_date=date_value,
     revision=revision+1,updated_at=clock_timestamp(),updated_by=actor where id=entry_id_value returning * into saved;
   end if;
  elsif operation_name='note' then
   if jsonb_typeof(args->'body') is distinct from 'string' then
    return jsonb_build_object('error','Enter a note of up to 2,000 characters.');end if;
   note_value:=btrim(args->>'body');
   if char_length(note_value) not between 1 and 2000 then
    return jsonb_build_object('error','Enter a note of up to 2,000 characters.');end if;
   insert into nova_evidence_private.recruitment_waitlist_notes(id,entry_id,body,author,actor)
    values(mutation_id_value,entry_id_value,note_value,coalesce(nullif(nova_evidence_private.admin_name(actor),''),'Leadership'),actor);
   update nova_evidence_private.recruitment_waitlist set revision=revision+1,
    updated_at=clock_timestamp(),updated_by=actor where id=entry_id_value returning * into saved;
  else
   status_value:=case when operation_name='restore' then 'waiting' else args->>'status' end;
   if status_value is null or status_value not in ('waiting','joined','withdrawn')
    or (operation_name='archive' and status_value='waiting') then
    return jsonb_build_object('error','Choose Joined or Withdrawn when archiving a request.');end if;
   if status_value=current_row.status then return jsonb_build_object('error','This request already has that status. Refresh the list.');end if;
   if status_value='waiting' and current_row.player_key is not null and exists(
    select 1 from nova_evidence_private.recruitment_waitlist r
     where r.player_key=current_row.player_key and r.status='waiting' and r.id<>entry_id_value) then
    return jsonb_build_object('error','This player already has an active waitlist request. Open their existing request.');end if;
   update nova_evidence_private.recruitment_waitlist set status=status_value,revision=revision+1,
    updated_at=clock_timestamp(),updated_by=actor where id=entry_id_value returning * into saved;
   if current_row.status='waiting' then
    update nova_evidence_private.recruitment_waitlist_order set priority_order=array_remove(priority_order,entry_id_value),
     revision=revision+1 where singleton;
   elsif status_value='waiting' then
    update nova_evidence_private.recruitment_waitlist_order set priority_order=array_append(priority_order,entry_id_value),
     revision=revision+1 where singleton;
   end if;
  end if;
  next_value:=to_jsonb(saved);
  if operation_name='note' then next_value:=next_value||jsonb_build_object('noteId',mutation_id_value,'noteBody',note_value);end if;
 end if;
 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
  values(actor,'recruitment-waitlist-'||operation_name,coalesce(entry_id_value::text,'NvSP'),
   jsonb_build_object('mutationId',mutation_id_value,'previous',previous_value,'next',next_value));
 insert into nova_evidence_private.recruitment_waitlist_receipts(mutation_id,actor,request)
  values(mutation_id_value,actor,request_value);
 return jsonb_build_object('ok',true)||nova_evidence_private.recruitment_waitlist_snapshot();
end;
$$;
revoke all on function nova_evidence_private.recruitment_waitlist_store(text,jsonb) from public,anon,authenticated;

do $$
declare definition text;patched text;
begin
 definition:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('recruitment_waitlist_store' in definition)=0 then
  patched:=regexp_replace(definition,'\mbegin\M',E'begin\nif action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''recruitment-waitlist'' then return nova_evidence_private.recruitment_waitlist_store(action,args);end if;','i');
  if patched=definition then raise exception 'Unexpected hub store definition; recruitment waitlist migration stopped';end if;
  execute patched;
 end if;
end;
$$;
commit;
