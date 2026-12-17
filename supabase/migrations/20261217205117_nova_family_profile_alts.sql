-- Owner-approved Discord alts share the Desk's existing main/alt graph.
-- Profile links are never inputs to Discord access or login authorization.
begin;
set local lock_timeout='5s';

create function nova_evidence_private.profile_alt_group(links jsonb, seed text)
returns text[] language sql immutable set search_path='' as $$
 with recursive edges as (
  select l->>'a' a,l->>'b' b from jsonb_array_elements(links) l
  where l->>'type'='alt' and l->>'a' is not null and l->>'b' is not null
 ), connected(id) as (
  select seed union
  select case when e.a=c.id then e.b else e.a end
  from connected c join edges e on c.id=e.a or c.id=e.b
 ) select array_agg(id) from connected
$$;
revoke all on function nova_evidence_private.profile_alt_group(jsonb,text) from public,anon,authenticated;

-- Called after the existing owner, revision and player checks. Return false
-- before writing if a manual relationship would join two different groups.
create function nova_evidence_private.family_profile_links(
 actor text, previous_main text, new_main text, alternates text[], removed text default null
) returns boolean language plpgsql set search_path='' as $$
declare rev bigint; shared jsonb; links jsonb; members text[]; other text; saved jsonb;
 swapping boolean:=previous_main<>new_main and previous_main=any(alternates);
begin
 if not exists(select from nova_evidence_private.family_config c join nova_evidence_private.hub_staff h on h.email=c.owner_email
   where c.singleton and h.email=actor and h.role='master' and h.status='active' and h.accounts_manage)
   then raise exception 'Owner access required';end if;
 select revision into strict rev from transfer_private.portal_control where singleton for update;
 select payload into shared from transfer_private.portal_records where kind='shared' and key='accountLinks';
 shared:=coalesce(shared,'{"data":[]}');links:=shared->'data';
 if jsonb_typeof(links) is distinct from 'array' then raise exception 'Invalid account links';end if;

 if removed is not null or (previous_main<>new_main and not swapping) then
  -- Remove only the generated spokes being detached or moved. A manual link
  -- that already existed when an alt was added stays in the player record.
  select coalesce(jsonb_agg(l order by i),'[]') into links
   from jsonb_array_elements(links) with ordinality as e(l,i)
   where (l->>'type'='alt' and l->>'source'='nova-family' and l->>'mainId'=previous_main
    and l->>'a'=previous_main and l->>'b'=any(case when removed is null then alternates else array[removed] end)) is not true;
  -- A later manual link may have used this alt as a bridge. In that
  -- case keep the profile group intact on removal instead of orphaning it.
  if removed is not null and links is distinct from shared->'data' then
   members:=nova_evidence_private.profile_alt_group(links,removed);
   if cardinality(members)>1 and not (previous_main=any(members)) then return true;end if;
  end if;
 elsif swapping then
  members:=nova_evidence_private.profile_alt_group(links,previous_main);
  if exists(select from jsonb_array_elements(links) l where l->>'type'='alt' and l->>'a'=any(members)
    and l->>'mainId' not in (previous_main,new_main)) then return false;end if;
  -- Set main across the connected group as the profile editor does. Keep
  -- automatic links direct so dropping one alt cannot strand its siblings.
  select coalesce(jsonb_agg(case when l->>'type'='alt' and l->>'a'=any(members) then
    l||jsonb_build_object('mainId',new_main)||case when l->>'source'='nova-family' and l->>'a'=previous_main
     then jsonb_build_object('a',new_main,'b',case when l->>'b'=new_main then previous_main else l->>'b' end)
     else '{}'::jsonb end else l end order by i),'[]') into links
   from jsonb_array_elements(links) with ordinality as e(l,i);
 end if;

 if removed is null then
  members:=nova_evidence_private.profile_alt_group(links,new_main);
  if exists(select from jsonb_array_elements(links) l where l->>'type'='alt' and l->>'a'=any(members)
    and l->>'mainId' is distinct from new_main) then return false;end if;
  foreach other in array alternates loop
   if other is null or new_main is null or other=new_main then return false;end if;
   if other=any(members) then continue;end if;
   if cardinality(nova_evidence_private.profile_alt_group(links,other))>1 then return false;end if;
   if (select count(*) from transfer_private.portal_records r where r.kind='players'
     and r.key in (new_main,other) and nova_evidence_private.family_contact(r.key,r.payload,r.revision) is not null)<>2
     then return false;end if;
   links:=links||jsonb_build_array(jsonb_build_object('type','alt','a',new_main,'b',other,'mainId',new_main,
     'date','','note','','createdAt',now(),'createdBy','Nova Family Access','source','nova-family'));
   members:=array_append(members,other);
  end loop;
 end if;
 if links is distinct from shared->'data' then
  saved:=public.transfer_portal_commit(actor,rev,'family-alts-'||gen_random_uuid(),
   jsonb_build_array(jsonb_build_object('kind','shared','key','accountLinks','value',shared||jsonb_build_object('data',links))));
  if (saved->>'revision')::bigint is distinct from rev+1 then raise exception 'Profile link not saved';end if;
 end if;
 return true;
end $$;
revoke all on function nova_evidence_private.family_profile_links(text,text,text,text[],text) from public,anon,authenticated;

do $patch$
declare adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 add_at text:=$m$insert into nova_evidence_private.family_alts(player_key,discord_id) values(k,a.id);$m$;
 remove_at text:=$m$delete from nova_evidence_private.family_alts where player_key=k and discord_id=a.id;
   if not found then return '{"conflict":true}';end if;$m$;
 change_at text:=$m$if cmd='approve' and body->'swap'='true'::jsonb then$m$;
begin
 if array_length(string_to_array(adm,add_at),1)<>2 or array_length(string_to_array(adm,remove_at),1)<>2
  or array_length(string_to_array(adm,change_at),1)<>2 then raise exception 'Review Discord alt dispatcher';end if;
 adm:=replace(adm,add_at,$m$if not nova_evidence_private.family_profile_links(who,a.player_key,a.player_key,array[k]) then
    return '{"conflict":true,"profileConflict":true}';end if;
   $m$||add_at);
 adm:=replace(adm,remove_at,remove_at||$m$
   perform nova_evidence_private.family_profile_links(who,a.player_key,a.player_key,'{}',k);$m$);
 adm:=replace(adm,change_at,$m$if cmd='approve' and a.state='approved' and a.player_key is distinct from k
    and exists(select from nova_evidence_private.family_alts where discord_id=a.id) then
   if not owner_access or popup or args->>'report' is distinct from 'discord-admin' then return '{"allowed":false}';end if;
   if not nova_evidence_private.family_profile_links(who,a.player_key,k,
     array(select case when l.player_key=k then a.player_key else l.player_key end
       from nova_evidence_private.family_alts l where l.discord_id=a.id order by l.player_key)) then
    return '{"conflict":true,"profileConflict":true}';end if;
  end if;
  $m$||change_at);
 execute adm;
end $patch$;

-- The owner sees navigable profile summaries, never the raw graph, notes,
-- Discord identifiers, login details or Passport answers.
create function nova_evidence_private.family_profile_accounts(actor text, subject text)
returns jsonb language plpgsql stable set search_path='' as $$
declare links jsonb; members text[]; main_key text; summaries jsonb;
begin
 if not exists(select from nova_evidence_private.family_config c join nova_evidence_private.hub_staff h on h.email=c.owner_email
   where c.singleton and h.email=actor and h.role='master' and h.status='active' and h.accounts_manage)
   then return '{}';end if;
 select payload->'data' into links from transfer_private.portal_records where kind='shared' and key='accountLinks';
 if jsonb_typeof(links) is distinct from 'array' then return '{}';end if;
 members:=nova_evidence_private.profile_alt_group(links,subject);
 if cardinality(members)<2 then return '{}';end if;
 select min(l->>'mainId') into main_key from jsonb_array_elements(links) l
  where l->>'type'='alt' and l->>'a'=any(members) and l->>'mainId'=any(members)
  having count(distinct l->>'mainId')=1;
 if main_key is null then return '{}';end if;
 select jsonb_agg(jsonb_build_object('key',r.key,'name',r.payload->>'name','alliance',r.payload->>'alliance',
   'server',r.payload->>'server','main',r.key=main_key) order by (r.key=main_key) desc,r.payload->>'name',r.key)
  into summaries from transfer_private.portal_records r where r.kind='players' and r.key=any(members)
   and nova_evidence_private.family_contact(r.key,r.payload,r.revision) is not null
   having count(*)>1 and bool_or(r.key=main_key) and bool_or(r.key=subject);
 return case when summaries is null then '{}'::jsonb else jsonb_build_object('linkedAccounts',summaries) end;
end $$;
revoke all on function nova_evidence_private.family_profile_accounts(text,text) from public,anon,authenticated;

-- Reuse the exact-key check on a successful, authorized, plain profile read.
do $patch$
declare src text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 marker text:=$m$result:=result||jsonb_build_object('directoryAllianceRank',($m$;
begin
 if array_length(string_to_array(src,marker),1)<>2 or strpos(src,'full_profile_directory_rank_v1')=0
  then raise exception 'Review full profile dispatcher';end if;
 execute replace(src,marker,$m$result:=result||nova_evidence_private.family_profile_accounts(lower(args->>'staffEmail'),result->>'key');
  $m$||marker);
end $patch$;

-- Backfill only still-approved, owner-linked pairs. Never infer by name, wake
-- the bot, or silently change an existing manual main during the backfill.
do $backfill$
declare cfg nova_evidence_private.family_config; pair record;
begin
 select * into strict cfg from nova_evidence_private.family_config where singleton for update;
 for pair in select f.player_key as main_key,array_agg(l.player_key order by l.player_key) alts
   from nova_evidence_private.family_accounts f join nova_evidence_private.family_alts l on l.discord_id=f.id
   where f.state='approved' and f.owner_link and f.player_key is not null group by f.player_key
 loop
  if not nova_evidence_private.family_profile_links(cfg.owner_email,pair.main_key,pair.main_key,pair.alts)
   then raise exception 'Review existing conflicting player links before backfill';end if;
 end loop;
end $backfill$;
commit;
