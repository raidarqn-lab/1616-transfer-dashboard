-- Upgrade the existing leadership queue. Only the trusted service can call the
-- hub dispatcher. The edge function strips client identity and supplies staffEmail.
alter table nova_evidence_private.recruitment_waitlist
 add column if not exists private_name boolean not null default false,
 add column if not exists placeholder text not null default ('Nova-'||upper(left(replace(gen_random_uuid()::text,'-',''),10)));
create unique index if not exists recruitment_waitlist_placeholder on nova_evidence_private.recruitment_waitlist(placeholder);

-- Keep other requests for the same linked player out of alternate lookup paths.
create or replace function nova_evidence_private.waitlist_protected(k text)
returns boolean language sql stable set search_path='' as $$
 select exists(select from nova_evidence_private.recruitment_waitlist where player_key=k and private_name)
$$;
revoke all on function nova_evidence_private.waitlist_protected(text) from public,anon,authenticated;

drop function if exists nova_evidence_private.recruitment_waitlist_contacts(text,integer);
drop function if exists nova_evidence_private.recruitment_waitlist_snapshot(is_owner);
create or replace function nova_evidence_private.recruitment_waitlist_contacts(query_value text,page_value integer,is_owner boolean)
returns jsonb language sql stable security definer set search_path='' as $$
 with contacts as (
  select p.key,nova_evidence_private.recruitment_waitlist_contact(p.key,p.payload) profile
  from transfer_private.portal_records p where (is_owner or not nova_evidence_private.waitlist_protected(p.key))
   and p.kind='players' and p.payload->>'server'='1616'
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
revoke all on function nova_evidence_private.recruitment_waitlist_contacts(text,integer,boolean) from public,anon,authenticated;

create or replace function nova_evidence_private.recruitment_waitlist_snapshot(is_owner boolean)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('kind','recruitment-waitlist','canEdit',true,'canManagePrivacy',is_owner,
  'entries',coalesce((select jsonb_agg(
   -- Explicit allowlist for concealed cards, including archived and unlinked ones.
   case when is_owner is not true and (r.private_name or nova_evidence_private.waitlist_protected(r.player_key))
   then jsonb_build_object('id',r.id,'name',r.placeholder,'masked',true,'status',r.status,
    'requestDate',to_char(r.request_date,'YYYY-MM-DD'),'createdAt',r.created_at,'notes','[]'::jsonb)
   else (case when contact.profile->>'contactStatus'='linked' then contact.profile else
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
    'previousNames','[]'::jsonb,'contactReason','') else '{}'::jsonb end
   ||case when is_owner then jsonb_build_object('privateName',r.private_name,'placeholder',r.placeholder,
      'protectedByLink',nova_evidence_private.waitlist_protected(r.player_key) and not r.private_name)
     else '{}'::jsonb end
   end order by r.request_date,r.created_at,r.id)
   from nova_evidence_private.recruitment_waitlist r
   left join transfer_private.portal_records p on p.kind='players' and p.key=r.player_key
   cross join lateral (select nova_evidence_private.recruitment_waitlist_contact(r.player_key,p.payload) profile) contact),'[]'::jsonb),
  'priorityOrder',to_jsonb(o.priority_order),'orderRevision',o.revision)
 from nova_evidence_private.recruitment_waitlist_order o where singleton
$$;
revoke all on function nova_evidence_private.recruitment_waitlist_snapshot(boolean) from public,anon,authenticated;

create or replace function nova_evidence_private.recruitment_waitlist_store(action text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail');
 me nova_evidence_private.hub_staff;
 is_owner boolean;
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
 -- Pin to the same original owner as AVR approval. A second master gets no override.
 select exists(select from nova_evidence_private.avr_policy where version=1
   and decided_by=actor and me.role='master') into is_owner;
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
   return nova_evidence_private.recruitment_waitlist_contacts(query_value,page_value,is_owner);
  end if;
  return nova_evidence_private.recruitment_waitlist_snapshot(is_owner);
 end if;
 if action is distinct from 'hub-content-save' or operation_name is null
  or operation_name not in ('save','note','reorder','archive','restore','privacy') then
  return jsonb_build_object('error','Choose a valid waitlist action.');
 end if;
 if operation_name='privacy' or args ? 'privateName' then
  if not is_owner or jsonb_typeof(args->'privateName') is distinct from 'boolean'
   or (operation_name<>'privacy' and (operation_name<>'save' or args->>'revision' is distinct from '0')) then
   return jsonb_build_object('error','This request is unavailable.');
  end if;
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
  ||case when args ? 'privateName' then jsonb_build_object('privateName',args->'privateName') else '{}'::jsonb end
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
  return jsonb_build_object('ok',true,'replayed',true)||nova_evidence_private.recruitment_waitlist_snapshot(is_owner);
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
  if not is_owner and (current_row.private_name or nova_evidence_private.waitlist_protected(current_row.player_key)
   or (operation_name='save' and nova_evidence_private.waitlist_protected(btrim(args->>'playerKey')))) then
   return jsonb_build_object('error','This request is unavailable.');
  end if;
  if coalesce(current_row.revision,0)<>expected then
   return jsonb_build_object('error','Another leader changed this request. Keep your draft and refresh before saving.');
  end if;
  if operation_name<>'save' and current_row.id is null then
   return jsonb_build_object('error','Choose an existing waitlist request.');
  end if;
  -- Audit state changes without copying identities or note text into another feed.
  previous_value:=case when current_row.id is not null then jsonb_build_object(
    'revision',current_row.revision,'status',current_row.status,'privateName',current_row.private_name) end;
  if operation_name='privacy' then
   update nova_evidence_private.recruitment_waitlist set private_name=(args->>'privateName')::boolean,
    revision=revision+1,updated_at=clock_timestamp(),updated_by=actor where id=entry_id_value returning * into saved;
  elsif operation_name='save' then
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
     avatar_url,aliases,previous_names,request_date,created_by,updated_by,private_name)
     values(entry_id_value,player_key_value,contact_value->>'name',contact_value->>'currentAlliance',1616,
      (contact_value->>'hq')::integer,(contact_value->>'power')::numeric,contact_value->>'avatarUrl',
      contact_value->'aliases',contact_value->'previousNames',date_value,actor,actor,coalesce((args->>'privateName')::boolean,false)) returning * into saved;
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
  next_value:=jsonb_build_object('revision',saved.revision,'status',saved.status,'privateName',saved.private_name);
  if operation_name='note' then next_value:=next_value||jsonb_build_object('noteId',mutation_id_value);end if;
 end if;
 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
  values(actor,'recruitment-waitlist-'||operation_name,coalesce(entry_id_value::text,'NvSP'),
   jsonb_build_object('mutationId',mutation_id_value,'previous',previous_value,'next',next_value));
 insert into nova_evidence_private.recruitment_waitlist_receipts(mutation_id,actor,request)
  values(mutation_id_value,actor,request_value);
 return jsonb_build_object('ok',true)||nova_evidence_private.recruitment_waitlist_snapshot(is_owner);
end;
$$;
revoke all on function nova_evidence_private.recruitment_waitlist_store(text,jsonb) from public,anon,authenticated;
