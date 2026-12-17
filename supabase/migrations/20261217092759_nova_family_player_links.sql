-- Discord uses one primary player for its nickname. Other linked players
-- contribute roster roles, without merging logins, permissions or Passports.
begin;
create table nova_evidence_private.family_alts (
 player_key text primary key,
 discord_id text not null references nova_evidence_private.family_accounts(id) on delete cascade,
 linked_at timestamptz not null default now()
);
create index family_alts_by_discord on nova_evidence_private.family_alts(discord_id);
alter table nova_evidence_private.family_alts enable row level security;
revoke all on nova_evidence_private.family_alts from public,anon,authenticated;
-- Continue reconciling after the last alt is removed, so its access expires.
alter table nova_evidence_private.family_accounts add column follow_links boolean not null default false;
alter table nova_evidence_private.family_accounts add column profile_only boolean not null default false;
-- A link approved by a scoped leader while its player was a regular
-- member can follow a subsequent, independently recorded roster promotion.
-- Approving an existing officer in a leader popup cannot promote anyone.
alter table nova_evidence_private.family_accounts add column follow_rank boolean not null default false;
update nova_evidence_private.family_accounts f set follow_rank=true
 where f.state='approved' and not f.owner_link and not f.protected
 and exists(select from jsonb_array_elements(nova_evidence_private.family_players()) p
   where p->>'key'=f.player_key and p->>'rank' in ('R1','R2','R3'));
create function nova_evidence_private.family_forget_alts() returns trigger language plpgsql set search_path='' as $$
begin
 if new.state<>'approved' or old.joined_at<>new.joined_at then
  delete from nova_evidence_private.family_alts where discord_id=old.id;
  new.follow_links:=false;
  new.profile_only:=false;
  new.follow_rank:=false;
 end if;
 return new;
end $$;
revoke all on function nova_evidence_private.family_forget_alts() from public,anon,authenticated;
create trigger family_clear_alts before update of state,joined_at on nova_evidence_private.family_accounts
 for each row execute function nova_evidence_private.family_forget_alts();

create function nova_evidence_private.family_alternates(subject_id text) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(coalesce(nova_evidence_private.family_contact(r.key,r.payload,r.revision),
   jsonb_build_object('key',l.player_key,'unavailable',true)) order by l.player_key),'[]'::jsonb)
 from nova_evidence_private.family_alts l left join transfer_private.portal_records r on r.key=l.player_key and r.kind='players'
 where l.discord_id=subject_id
$$;
revoke all on function nova_evidence_private.family_alternates(text) from public,anon,authenticated;

-- Passport hints are visible to the owner only. Never use a handle as a
-- permission grant or change a Dig subscription when linking for the Hub.
create function nova_evidence_private.family_passport_hints() returns jsonb
language sql stable set search_path='' as $$
 with candidates as (
  select f.id,d.player_key,true verified from nova_evidence_private.family_accounts f
  join nova_evidence_private.dig_preferences d on d.verified_id=f.id where f.state in ('unmatched','pending')
  union all
  select f.id,d.player_key,false from nova_evidence_private.family_accounts f
  join nova_evidence_private.passport_discord d on lower(ltrim(d.username,'@'))=lower(f.username)
  where f.state in ('unmatched','pending') and not exists(select from nova_evidence_private.dig_preferences v
    where v.player_key=d.player_key and v.verified_id is not null)
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'verified',c.verified,'photo',p.payload->>'avatarUrl',
    'player',nova_evidence_private.family_contact(p.key,p.payload,p.revision))),'[]'::jsonb)
 from candidates c join transfer_private.portal_records p on p.kind='players' and p.key=c.player_key
 where nova_evidence_private.family_contact(p.key,p.payload,p.revision) is not null
  and not exists(select from nova_evidence_private.family_accounts x where x.player_key=p.key)
  and not exists(select from nova_evidence_private.family_alts l where l.player_key=p.key)
$$;
revoke all on function nova_evidence_private.family_passport_hints() from public,anon,authenticated;

-- Validate the worker against current database records immediately before a
-- write. A roster change, unlink or stale role override invalidates the plan.
create function nova_evidence_private.family_link_claim(acct nova_evidence_private.family_accounts,
 cfg nova_evidence_private.family_config,args jsonb) returns boolean language plpgsql stable set search_path='' as $$
declare main jsonb; alts jsonb; person jsonb; team text; roles text[]:='{}'; keep text[]:='{}'; role_name text;
 change jsonb:=args->'change'; ordinary text[]:=array['Member','Nova Sapphire','WaE Alliance','BaDa'];
 officers text[]:=array['R4s','R4 Sapphire','R4 WaE','R4 BaDa'];
begin
 if acct.profile_only or not cfg.approved_only or not cfg.writable or cfg.settings->'sync' is distinct from 'true'::jsonb
   or not (acct.owner_link or acct.follow_rank) or acct.state<>'approved' or (acct.protected and not acct.nickname_only)
   or acct.player_key is distinct from args->>'player' or jsonb_typeof(change->'add') is distinct from 'array'
   or jsonb_typeof(change->'remove') is distinct from 'array'
   or exists(select from nova_evidence_private.family_jobs where subject=acct.id and expires>now() and outcome is null)
   then return false;end if;
 select nova_evidence_private.family_contact(r.key,r.payload,r.revision) into main from transfer_private.portal_records r
 where r.kind='players' and r.key=acct.player_key;
 alts:=nova_evidence_private.family_alternates(acct.id);
 if main is null or main->>'version' is distinct from args->>'version' or alts is distinct from args->'alts'
    or (change->>'nick' is not null and (not acct.rename or cfg.settings->'nicknames' is distinct from 'true'::jsonb
      or main->>'name' is distinct from change->>'nick')) then return false;end if;
 for person in select value from jsonb_array_elements(jsonb_build_array(main)||alts) loop
  if person->'contactOnly' is distinct from 'false'::jsonb then continue;end if;
  team:=person->>'alliance';
  roles:=roles||array['Member',case team when 'NvSP' then 'Nova Sapphire' when 'WaE' then 'WaE Alliance' else 'BaDa' end];
  if person->>'rank' in ('R4','R5') then
   roles:=roles||array['R4s',case team when 'NvSP' then 'R4 Sapphire' when 'WaE' then 'R4 WaE' else 'R4 BaDa' end];
  elsif coalesce(person->>'rank','') not in ('R1','R2','R3') then
   keep:=keep||array['R4s',case team when 'NvSP' then 'R4 Sapphire' when 'WaE' then 'R4 WaE' else 'R4 BaDa' end];
  end if;
 end loop;
 if not acct.follow_links and not acct.nickname_only and not ('R4s'=any(roles)) then return false;end if;
 for role_name in select jsonb_array_elements_text(change->'add') loop
  if role_name is null or not(role_name=any(ordinary||officers)) or acct.roles?role_name
    or coalesce(acct.manual->>role_name,'')='deny' or
     (not(role_name=any(roles)) and coalesce(acct.manual->>role_name,'')<>'grant') then return false;end if;
 end loop;
 for role_name in select jsonb_array_elements_text(change->'remove') loop
  if role_name is null or not(role_name=any(ordinary||officers||array['Guest'])) or not(acct.roles?role_name)
    or coalesce(acct.manual->>role_name,'')='grant'
    or ((role_name=any(roles||keep) or (role_name='Guest' and cardinality(roles)=0))
     and coalesce(acct.manual->>role_name,'')<>'deny') then return false;end if;
 end loop;
 return true;
end $$;
revoke all on function nova_evidence_private.family_link_claim(nova_evidence_private.family_accounts,nova_evidence_private.family_config,jsonb) from public,anon,authenticated;

do $patch$
declare adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 dispatch text:=$m$if cmd='settings' then$m$;
 duplicate text:=$m$if exists(select from nova_evidence_private.family_accounts where player_key=k and id<>a.id)$m$;
 save_link text:=$m$update nova_evidence_private.family_accounts set owner_link=(cmd='approve' and owner_access)$m$;
 wake text:=$m$if cmd in ('approve','roles') and cfg.approved_only$m$;
 list_marker text:=$m$to_jsonb(m)-'interaction'$m$;
 scan_marker text:=$m$to_jsonb(f) order by f.changed desc$m$;
 claim text:=$m$if cfg.approved_only then
   if not cfg.writable$m$;
 role_gate text:=$m$if not found or a.protected or a.state='left' or a.revision$m$;
 manual_marker text:=$m$where r->>'name'=x.key and r->'managed'='true'::jsonb$m$;
 protected_link text:=$m$cfg.approved_only and a.nickname_only and owner_access and not popup and cmd in ('approve','protect')$m$;
 hints text:=$m$'linkedContacts',nova_evidence_private.family_external_links()$m$;
 officer_gate text:=$m$cfg.approved_only and a.nickname_only and a.owner_link$m$;
begin
 if array_length(string_to_array(svc,officer_gate),1)<>2 then raise exception 'Check officer claim';end if;
 if array_length(string_to_array(adm,protected_link),1)<>2 or array_length(string_to_array(adm,hints),1)<>2 then raise exception 'Check profile links';end if;
 if array_length(string_to_array(adm,dispatch),1)<>2 or array_length(string_to_array(adm,duplicate),1)<>2
  or array_length(string_to_array(adm,save_link),1)<>2 or array_length(string_to_array(adm,wake),1)<>2
  or array_length(string_to_array(adm,list_marker),1)<>2 or array_length(string_to_array(svc,scan_marker),1)<>2
  or array_length(string_to_array(svc,claim),1)<>2 or array_length(string_to_array(adm,role_gate),1)<>2
  or array_length(string_to_array(adm,manual_marker),1)<>2 then raise exception 'Check family dispatchers';end if;
 -- The settings row already serializes primary and alternate approvals.
 adm:=replace(adm,dispatch,$m$if cmd in ('add_alt','remove_alt') then
  if not owner_access or args->>'report' is distinct from 'discord-admin' or not cfg.approved_only then return '{"allowed":false}';end if;
  select * into a from nova_evidence_private.family_accounts where id=args->>'id' for update;
  if not found or a.state<>'approved' or a.profile_only or (a.protected and not a.nickname_only)
    or a.revision is distinct from (args->>'revision')::int or cfg.revision is distinct from (body->>'config')::int
    or a.player_key is distinct from body->>'primary' then return '{"conflict":true}';end if;
  k:=body->>'player';
  if cmd='add_alt' then
   if exists(select from nova_evidence_private.family_accounts where player_key=k)
    or exists(select from nova_evidence_private.family_alts where player_key=k) then return '{"duplicate":true}';end if;
   perform 1 from transfer_private.portal_control where singleton for update;
   select nova_evidence_private.family_contact(r.key,r.payload,r.revision) into entry
    from transfer_private.portal_records r where r.kind='players' and r.key=k;
   if entry is null or entry->>'version' is distinct from body->>'version' or not exists(
     select from transfer_private.portal_records r where r.kind='players' and r.key=a.player_key
      and r.revision::text=body->>'primaryVersion' and nova_evidence_private.family_contact(r.key,r.payload,r.revision) is not null)
    then return '{"conflict":true}';end if;
   insert into nova_evidence_private.family_alts(player_key,discord_id) values(k,a.id);
  else
   delete from nova_evidence_private.family_alts where player_key=k and discord_id=a.id;
   if not found then return '{"conflict":true}';end if;
  end if;
  update nova_evidence_private.family_accounts set revision=revision+1,changed=now(),result=null,owner_link=true,follow_links=true where id=a.id;
  insert into nova_evidence_private.family_log(actor,subject,event,detail)
   values(who,a.id,cmd,jsonb_build_object('primary',a.player_key,'player',k));
 elsif cmd='settings' then$m$);
 adm:=replace(adm,duplicate,$m$if body->'swap'='true'::jsonb then
    if not owner_access or popup or a.state<>'approved' or not exists(
      select from nova_evidence_private.family_alts where player_key=k and discord_id=a.id)
      then return '{"conflict":true}';end if;
   elsif exists(select from nova_evidence_private.family_alts where player_key=k) then return '{"duplicate":true}';end if;
   $m$||duplicate);
 adm:=replace(adm,hints,hints||$m$,'passportHints',nova_evidence_private.family_passport_hints()$m$);
 adm:=replace(adm,protected_link,$m$cfg.approved_only and owner_access and not popup and args->>'report'='discord-admin'
   and ((a.nickname_only and cmd in ('approve','protect')) or (a.profile_only and cmd='protect')
    or (cmd='approve' and body->'profileOnly' is not distinct from 'true'::jsonb and body->'rename' is not distinct from 'false'::jsonb
        and body->'saveLanguage' is not distinct from 'false'::jsonb and not a.follow_links))$m$);
 adm:=replace(adm,save_link,$m$if cmd='approve' and body->'swap'='true'::jsonb then
   update nova_evidence_private.family_alts set player_key=a.player_key where discord_id=a.id and player_key=k;
  end if;
  update nova_evidence_private.family_accounts set profile_only=(cmd='approve' and a.protected and not a.nickname_only),
   follow_rank=(cmd='approve' and not owner_access and not a.protected and coalesce(entry->>'rank','') in ('R1','R2','R3')),
   owner_link=(cmd='approve' and owner_access)$m$);
 adm:=replace(adm,wake,$m$if cmd in ('approve','roles','add_alt','remove_alt') and cfg.approved_only$m$);
 adm:=replace(adm,list_marker,$m$(to_jsonb(m)-'interaction')||jsonb_build_object('alts',nova_evidence_private.family_alternates(m.id))$m$);
 adm:=replace(adm,role_gate,$m$if not found or (a.protected and not (a.nickname_only and (a.owner_link or a.follow_rank) and cfg.approved_only and a.state='approved' and body?'manual')) or a.state='left' or a.revision$m$);
 adm:=replace(adm,manual_marker,$m$where r->>'name'=x.key and (r->'managed'='true'::jsonb or
   (a.state='approved' and (a.owner_link or a.follow_rank) and cfg.approved_only and r->'ownerAssignable'='true'::jsonb
    and x.key in ('R4s','R4 WaE','R4 BaDa','R4 Sapphire') and (x.value='deny' or a.manual->>x.key='grant' or body->'confirmed'='true'::jsonb)))$m$);
 execute adm;
 svc:=replace(svc,officer_gate,$m$cfg.approved_only and a.nickname_only and (a.owner_link or
   (a.follow_rank and args->>'kind' is not distinct from 'linked'))$m$);
 svc:=replace(svc,scan_marker,$m$to_jsonb(f)||jsonb_build_object('alts',nova_evidence_private.family_alternates(f.id)) order by f.changed desc$m$);
 svc:=replace(svc,claim,$m$if a.profile_only then return '{"ok":false}';end if;
  if args->>'kind'='linked' then
   if not nova_evidence_private.family_link_claim(a,cfg,args) then return '{"ok":false}';end if;
  elsif a.follow_links then return '{"ok":false}';
  elsif cfg.approved_only then
   if not cfg.writable$m$);
 execute svc;
end $patch$;
commit;
