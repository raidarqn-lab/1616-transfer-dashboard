begin;
set local lock_timeout='3s';

-- Tags are leadership metadata. Keep them out of portal_records, player search
-- payloads, member passports and any scoring/discipline calculation.
create table nova_evidence_private.tag_folders(
 id uuid primary key default gen_random_uuid(),
 parent uuid references nova_evidence_private.tag_folders(id) on delete restrict,
 name text not null check(length(btrim(name)) between 1 and 64),
 revision uuid not null default gen_random_uuid()
);
create unique index tag_folder_name on nova_evidence_private.tag_folders(parent,lower(name)) nulls not distinct;
create table nova_evidence_private.player_tags(
 id uuid primary key default gen_random_uuid(),
 folder uuid not null references nova_evidence_private.tag_folders(id) on delete restrict,
 name text not null check(length(btrim(name)) between 1 and 48),
 description text not null default '' check(length(description)<=480),
 tone text not null check(tone ~ '^#[0-9a-fA-F]{6}$'),
 effect text not null default 'none' check(effect in ('none','glow','fade','shine')),
 icon text not null check(length(icon) between 1 and 24000),
 revision uuid not null default gen_random_uuid()
);
create unique index player_tag_name on nova_evidence_private.player_tags(folder,lower(name));
create table nova_evidence_private.player_tag_members(
 tag uuid not null references nova_evidence_private.player_tags(id) on delete cascade,
 player_key text not null,
 note text,
 linked_note uuid references nova_evidence_private.player_hr(id) on delete set null,
 assigned_at timestamptz not null default now(),
 primary key(tag,player_key)
);
create index tag_note_lookup on nova_evidence_private.player_tag_members(linked_note) where linked_note is not null;
create index member_tag_lookup on nova_evidence_private.player_tag_members(player_key,tag);
alter table nova_evidence_private.tag_folders enable row level security;
alter table nova_evidence_private.player_tags enable row level security;
alter table nova_evidence_private.player_tag_members enable row level security;
revoke all on nova_evidence_private.tag_folders,nova_evidence_private.player_tags,
 nova_evidence_private.player_tag_members from public,anon,authenticated,service_role;

-- Convert both legacy lists once. Keep originals intact for historic reads.
do $seed$
declare root_id uuid; fid uuid; tid uuid; item record;
begin
 insert into nova_evidence_private.tag_folders(name) values('Transfers') returning id into root_id;
 insert into nova_evidence_private.tag_folders(name,parent) values('Season 4',root_id) returning id into fid;
 for item in select id,kind from nova_evidence_private.player_initiatives
    where (kind='hard_save' and lower(trim(name))='hard save season 4')
       or (kind='server_exit' and lower(trim(name))='anticipated to exit 1616 at end of s4')
 loop
  insert into nova_evidence_private.player_tags(folder,name,description,icon,tone)
   values(fid,case item.kind when 'hard_save' then 'Hard Save S4' else 'Anticipated leaving 1616 S4' end,
    case item.kind when 'hard_save' then 'Members of the Season 4 hard-save initiative.'
     else 'Players who expected to leave 1616 at the end of Season 4. This does not confirm a transfer.' end,
    case item.kind when 'hard_save' then '0' else '1' end,
    case item.kind when 'hard_save' then '#e6a62e' else '#3988de' end)
   returning id into tid;
  insert into nova_evidence_private.player_tag_members(tag,player_key,note,assigned_at)
   select tid,m.player_key,m.note,coalesce(m.updated_at,now())
   from nova_evidence_private.player_initiative_members m
   where m.initiative_id=item.id and m.active;
 end loop;
end $seed$;

create function nova_evidence_private.manage_player_tags(args jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $body$
declare
 actor text:=lower(args->>'staffEmail');
 op text:=args->>'tagAction';
 k text:=nullif(args->>'playerKey','');
 uid uuid:=(args->>'tagId')::uuid;
 fid uuid:=(args->>'folderId')::uuid;
 parent_id uuid:=(args->>'parent')::uuid;
 rev uuid:=(args->>'revision')::uuid;
 title text:=btrim(args->>'name');
 glyph text:=args->>'icon';
 admin boolean;
 keys_ text[];
 image bytea;
 linked uuid:=(args->>'linkedNote')::uuid;
 source_profile jsonb;
begin
 -- A link carries only the existing note ID. Resolve it through the same
 -- authenticated profile reader and never use it as a bearer credential.
 if op='resolve-note' then
  if nova_evidence_private.hub_reviewer(actor) is not true then raise exception 'Access denied';end if;
  select player_key into k from nova_evidence_private.player_hr where id=linked;
  if k is null then raise exception 'Note unavailable';end if;
  source_profile:=nova_evidence_private.bounty_before_management('profile',
    jsonb_build_object('staffEmail',actor,'playerKey',k,'includeActivity',true));
  if source_profile->>'key' is distinct from k or source_profile ? 'error' or source_profile->>'ok'='false'
    or not exists(select from jsonb_array_elements(source_profile->'hr') r where r->>'id'=linked::text)
    then raise exception 'Note unavailable';end if;
  return jsonb_build_object('playerKey',k);
 end if;
 select exists(select from nova_evidence_private.hub_staff h where h.email=actor
   and h.status='active' and (h.accounts_manage is true or h.role='master')) into admin;
 if not admin and nova_evidence_private.avr_leader(actor) is not true then
  raise exception 'Access denied';
 end if;
 if op='summary' and k is not null then
  return jsonb_build_object('badges',coalesce((select jsonb_agg(jsonb_build_object(
   'name',t.name,'tone',t.tone,'icon',t.icon,'effect',t.effect)
   order by (t.effect<>'none') desc,lower(t.name))
   from nova_evidence_private.player_tag_members m join nova_evidence_private.player_tags t on t.id=m.tag
   where m.player_key=k),'[]'::jsonb));
 end if;
 if op is null or op not in ('read','assign','unassign','save-note','save-folder','delete-folder','save-tag','delete-tag')
    or (not admin and (op not in ('read','assign','unassign','save-note') or (k is null and op<>'read')))
    or (k is not null and not exists(select from transfer_private.portal_records where kind='players' and key=k))
 then raise exception 'Access denied';end if;
 if op='save-folder' and fid is null then
  insert into nova_evidence_private.tag_folders(name,parent) values(title,parent_id) returning id into fid;
 elsif op in ('save-folder','delete-folder') then
  lock table nova_evidence_private.tag_folders in share row exclusive mode;
  perform 1 from nova_evidence_private.tag_folders where id=fid and revision=rev for update;
  if not found then raise exception 'Folder changed';end if;
  if op='save-folder' then
   if exists(with recursive parents(id,parent) as (
    select id,parent from nova_evidence_private.tag_folders where id=parent_id
    union select f.id,f.parent from nova_evidence_private.tag_folders f join parents p on p.parent=f.id
   ) select from parents where id=fid) then raise exception 'Invalid folder move';end if;
   update nova_evidence_private.tag_folders set name=title,parent=parent_id,revision=gen_random_uuid() where id=fid;
  else
   delete from nova_evidence_private.tag_folders where id=fid;
  end if;
 elsif op<>'read' then
  if uid is not null or op<>'save-tag' then
   perform 1 from nova_evidence_private.player_tags where id=uid and revision=rev for update;
   if not found then raise exception 'Tag changed';end if;
  end if;
  if op='save-tag' then
   if glyph is null or length(glyph)>24000 then raise exception 'Invalid icon';end if;
   if glyph ~ '^data:image/png;base64,[A-Za-z0-9+/]+=*$' then
    image:=decode(split_part(glyph,',',2),'base64');
    if encode(substring(image from 1 for 24),'hex')<>'89504e470d0a1a0a0000000d494844520000004000000040'
     then raise exception 'Invalid icon dimensions';end if;
   elsif glyph !~ '^(0|[1-9][0-9]?|[1-4][0-9]{2}|5[01][0-9])$' then raise exception 'Invalid icon';end if;
   if uid is null then
    insert into nova_evidence_private.player_tags(folder,name,description,icon,tone,effect)
     values(fid,title,coalesce(args->>'description',''),glyph,args->>'tone',coalesce(args->>'effect','none')) returning id into uid;
   else
    update nova_evidence_private.player_tags set name=title,description=coalesce(args->>'description',''),
     folder=fid,icon=glyph,tone=args->>'tone',effect=coalesce(args->>'effect','none'),revision=gen_random_uuid() where id=uid;
   end if;
  elsif op='delete-tag' then
   delete from nova_evidence_private.player_tags where id=uid;
  else
   if (op='save-note' and (k is null or jsonb_typeof(args->'note') is distinct from 'string')) or length(args->>'note')>4000 then raise exception 'Invalid note';end if;
   if k is not null then keys_:=array[k];
   else keys_:=array(select distinct jsonb_array_elements_text(args->'playerKeys'));end if;
   if cardinality(keys_) not between 1 and 100 or exists(
    select from unnest(keys_) x where not exists(select from transfer_private.portal_records p where p.kind='players' and p.key=x)
   ) then raise exception 'Invalid player selection';end if;
   if linked is not null and (k is null or nova_evidence_private.hub_reviewer(actor) is not true or not exists(
     select from nova_evidence_private.player_hr h where h.id=linked and h.player_key=k
   )) then raise exception 'Note unavailable';end if;
   if op='assign' then
    insert into nova_evidence_private.player_tag_members(tag,player_key,note,linked_note)
     select uid,x,case when k is not null then nullif(btrim(args->>'note'),'') end,linked from unnest(keys_) x;
   elsif op='save-note' then
    update nova_evidence_private.player_tag_members set note=nullif(btrim(args->>'note'),''),linked_note=linked where tag=uid and player_key=k;
    if not found then raise exception 'Assignment changed';end if;
   else
    if exists(select from unnest(keys_) x where not exists(select from nova_evidence_private.player_tag_members m where m.tag=uid and m.player_key=x))
     then raise exception 'Assignment changed';end if;
    delete from nova_evidence_private.player_tag_members where tag=uid and player_key=any(keys_);
   end if;
   update nova_evidence_private.player_tags set revision=gen_random_uuid() where id=uid;
  end if;
 end if;
 if op<>'read' then
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
   values(actor,'player-tags',coalesce(uid,fid)::text,jsonb_build_object('operation',op,'players',keys_,'folder',fid));
 end if;
 return jsonb_build_object('canManage',admin,'tagId',uid,'folderId',fid,
  'folders',(select coalesce(jsonb_agg(to_jsonb(f) order by lower(f.name)),'[]') from nova_evidence_private.tag_folders f),
  'tags',(select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('members',coalesce(a.rows_,'[]')) order by lower(t.name)),'[]')
   from nova_evidence_private.player_tags t left join (
    select m.tag,jsonb_agg(case when k is null then jsonb_build_object('key',p.key,'name',p.payload->>'name',
      'alliance',p.payload->>'alliance','server',p.payload->>'server','rank',p.payload->>'allianceRank',
      'assignedAt',m.assigned_at) else jsonb_build_object('key',p.key,'assignedAt',m.assigned_at,'note',m.note,'linkedNote',m.linked_note) end
      order by lower(p.payload->>'name'),p.key) rows_
    from nova_evidence_private.player_tag_members m
    join transfer_private.portal_records p on p.kind='players' and p.key=m.player_key
    where k is null or m.player_key=k group by m.tag
   ) a on a.tag=t.id));
end $body$;
revoke all on function nova_evidence_private.manage_player_tags(jsonb) from public,anon,authenticated,service_role;

do $route$
declare source_ text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 needle text:='if action=''profile'' and args->>''profileOperation''=''banner-flag'' then';
begin
 if array_length(string_to_array(source_,needle),1)<>2 or
    has_function_privilege('anon','public.nova_bounty_store(text,jsonb)','execute') or
    has_function_privilege('authenticated','public.nova_bounty_store(text,jsonb)','execute')
 then raise exception 'Check private profile dispatch';end if;
 execute replace(source_,needle,$new$
 if action='profile' and args->>'profileOperation'='player-tags' then
  return nova_evidence_private.manage_player_tags(args);
 end if;
 $new$||needle);
end $route$;
commit;
