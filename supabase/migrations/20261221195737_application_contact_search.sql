-- Keep a minimal, indexed contact directory independent of applications.
-- The public form cannot read this table or pass a record key to intake.
set local lock_timeout='2s';
create table if not exists transfer_private.intake_contacts (
 player_key text primary key, account text not null, name text not null,
 server text not null, alliance text not null
);
alter table transfer_private.intake_contacts enable row level security;
revoke all on transfer_private.intake_contacts from public,anon,authenticated,service_role;
create index if not exists intake_contact_names on transfer_private.intake_contacts
 ((lower(name) collate "C"),name,server,alliance);

create or replace function transfer_private.intake_contact(p jsonb)
returns table(account text,name text,server text,alliance text)
language sql stable set search_path='' as $$
 select p->>'sourceUid',btrim(p->>'name'),p->>'server',
  case when lower(btrim(p->>'alliance')) in ('unknown','n/a','-','none') then ''
       else coalesce(btrim(p->>'alliance'),'') end
 where p->>'sourceUid' ~ '^[1-9][0-9]+$'
   and p->>'server' ~ '^[1-9][0-9]{0,5}$' and p->>'server'<>'1616'
   and coalesce(p->>'deleted','false')<>'true' and nullif(p->>'mergedInto','') is null
   and lower(btrim(p->>'name')) not in ('unknown','new contact')
   and char_length(btrim(p->>'name')) between 1 and 120
   and char_length(coalesce(p->>'alliance',''))<=32
   and concat(p->>'name',' ',p->>'alliance') !~ '[[:cntrl:]]|[0-9]{8,}|@|://'
   and strpos(concat(p->>'name',' ',p->>'alliance'),p->>'sourceUid')=0
$$;
revoke all on function transfer_private.intake_contact(jsonb) from public,anon,authenticated;

create or replace function transfer_private.maintain_intake_contacts()
returns trigger language plpgsql security definer set search_path='' as $$
declare c record;
begin
 if tg_op='DELETE' then
  if old.payload ? 'sourceUid' then delete from transfer_private.intake_contacts where player_key=old.key; end if;
  return old;
 end if;
 if tg_op='UPDATE' and old.payload->>'sourceUid' is not distinct from new.payload->>'sourceUid'
  and old.payload->>'name' is not distinct from new.payload->>'name'
  and old.payload->>'server' is not distinct from new.payload->>'server'
  and old.payload->>'alliance' is not distinct from new.payload->>'alliance'
  and old.payload->>'deleted' is not distinct from new.payload->>'deleted'
  and old.payload->>'mergedInto' is not distinct from new.payload->>'mergedInto' then return new; end if;
 if nullif(new.payload->>'sourceUid','') is null and
    (tg_op='INSERT' or nullif(old.payload->>'sourceUid','') is null) then return new; end if;
 -- A link, applicant edit or change of status must never change public suggestions.
 if new.payload ?| array['rawApplication','applicationId','rawApplications']
    and coalesce(new.payload->>'deleted','false')<>'true'
    and nullif(new.payload->>'mergedInto','') is null then
  if tg_op='UPDATE' and old.payload->>'sourceUid' is distinct from new.payload->>'sourceUid' then
   delete from transfer_private.intake_contacts where player_key=new.key;
  end if;
  return new;
 end if;
 select * into c from transfer_private.intake_contact(new.payload);
 if not found then
  delete from transfer_private.intake_contacts where player_key=new.key;
 else
  insert into transfer_private.intake_contacts values(new.key,c.account,c.name,c.server,c.alliance)
   on conflict(player_key) do update set account=excluded.account,name=excluded.name,server=excluded.server,alliance=excluded.alliance;
 end if;
 return new;
end $$;
revoke all on function transfer_private.maintain_intake_contacts() from public,anon,authenticated;
create or replace trigger intake_contacts_changed after insert or update of payload on transfer_private.portal_records
 for each row when (new.kind='players') execute function transfer_private.maintain_intake_contacts();
create or replace trigger intake_contacts_removed after delete on transfer_private.portal_records
 for each row when (old.kind='players') execute function transfer_private.maintain_intake_contacts();

insert into transfer_private.intake_contacts
 select p.key,c.* from transfer_private.portal_records p
 cross join lateral transfer_private.intake_contact(p.payload) c
 where p.kind='players' and p.payload->>'source' is distinct from 'Application website'
   and (not (p.payload ?| array['rawApplication','applicationId','rawApplications']) or (
    p.payload#>>'{fieldSources,name,source}' ilike '%LWServer%' and
    p.payload#>>'{fieldSources,server,source}' ilike '%LWServer%' and
    p.payload#>>'{fieldSources,alliance,source}' ilike '%LWServer%'))
 on conflict(player_key) do nothing;

-- Only the verified Edge Function can search. Keep searches out of the
-- submission rate budget and never join to application or group data here.
create or replace function public.transfer_name_search(term text, origin_server text)
returns jsonb language plpgsql security definer set search_path=''
 set plan_cache_mode='force_custom_plan' as $$
declare q text:=lower(btrim(term)); result jsonb;
begin
 if q is null or char_length(q) not between 2 and 120 or q ~ '[[:cntrl:]]'
  or origin_server is null or (origin_server<>'' and origin_server !~ '^[1-9][0-9]{0,5}$')
  or public.transfer_window_state()->>'transferWindow' is distinct from '5' then
  return '{"ok":false}';
 end if;
 if not public.transfer_rate_limit('intake-name-search',120,60) then return '{"ok":false}'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('name',s.name,'server',s.server,'alliance',s.alliance)
  order by lower(s.name) collate "C",s.name,s.server,s.alliance),'[]') into result
 from (select distinct name,server,alliance,lower(name) collate "C" from transfer_private.intake_contacts
       where starts_with(lower(name) collate "C",q) and (origin_server='' or server=origin_server)
       order by lower(name) collate "C",name,server,alliance limit 6) s;
 return jsonb_build_object('ok',true,'players',result);
end $$;
revoke all on function public.transfer_name_search(text,text) from public,anon,authenticated;
grant execute on function public.transfer_name_search(text,text) to service_role;

-- Treat an unambiguous exact match as a suggestion, never proof of ownership.
create or replace function transfer_private.intake_match(n text,s text,a text)
returns text language sql stable set search_path='' as $$
 select case when count(distinct account)=1 then min(account) end
 from transfer_private.intake_contacts
 where lower(name) collate "C"=lower(btrim(n)) and server=btrim(s)
  and (coalesce(btrim(a),'')='' or lower(alliance)=lower(btrim(a)) or alliance='')
$$;
revoke all on function transfer_private.intake_match(text,text,text) from public,anon,authenticated;

-- Enrich only the copy sent to the transfer desk. Keep the receipt payload
-- and its edit history free of internal references. Preserve matches across
-- unrelated edits even after a contact changes their game name.
create or replace function transfer_private.application_review_copy(p jsonb, prior jsonb default '{}')
returns jsonb language plpgsql stable set search_path='' as $$
declare link text; members jsonb; member jsonb; previous jsonb;
begin
 p:=p-'directoryMatch';
 if p->>'username'=prior->>'username' and p->>'currentServer'=prior->>'currentServer'
  and p->>'alliance'=prior->>'alliance' then link:=prior->>'directoryMatch'; end if;
 link:=coalesce(link,transfer_private.intake_match(p->>'username',p->>'currentServer',p->>'alliance'));
 if link is not null then p:=p||jsonb_build_object('directoryMatch',link); end if;
 if p->>'transferWithGroup'='yes' and jsonb_typeof(p->'groupMembers')='array' then
  members:='[]';
  for member in select value from jsonb_array_elements(p->'groupMembers') loop
   member:=member-'directoryMatch';
   select value into previous from jsonb_array_elements(
    case when jsonb_typeof(prior->'groupMembers')='array' then prior->'groupMembers' else '[]' end)
    where value->>'name'=member->>'name' and value->>'server'=member->>'server'
      and value->>'alliance'=member->>'alliance' limit 1;
   link:=coalesce(previous->>'directoryMatch',transfer_private.intake_match(member->>'name',member->>'server',member->>'alliance'));
   if link is not null then member:=member||jsonb_build_object('directoryMatch',link); end if;
   members:=members||jsonb_build_array(member);
  end loop;
  p:=jsonb_set(p,'{groupMembers}',members);
 end if;
 return p;
end $$;
revoke all on function transfer_private.application_review_copy(jsonb,jsonb) from public,anon,authenticated;

-- Preserve the live synchronizer's receipt locks, revision log and edit flow.
do $patch$
declare
 body text:=pg_get_functiondef('transfer_private.sync_application_player()'::regprocedure);
 fresh text:='if found_player.key is null then';
 edited text:='for source_field,target_field in select';
begin
 if strpos(body,'transfer_private.application_review_copy(')>0 then return; end if;
 if strpos(body,fresh)=0 or strpos(body,edited)=0 or strpos(body,'old_raw:=coalesce(')=0 then
  raise exception 'Review the current application synchronizer before installing'; end if;
 body:=replace(body,fresh,fresh||E'\n  raw:=transfer_private.application_review_copy(raw);');
 body:=replace(body,edited,'raw:=transfer_private.application_review_copy(raw,old_raw);'||E'\n  '||edited);
 execute body;
end $patch$;
