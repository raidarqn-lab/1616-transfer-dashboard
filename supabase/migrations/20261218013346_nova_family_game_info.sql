-- One private request per Discord membership. Never reuse a request after rejoin.
begin;
set local lock_timeout='5s';
create table nova_evidence_private.family_game_info (
 subject text primary key references nova_evidence_private.family_accounts(id) on delete cascade,
 joined_at timestamptz not null,
 member_revision integer not null,
 actor text not null,
 token uuid unique not null default gen_random_uuid(),
 created_at timestamptz not null default now(),
 expires timestamptz not null default now()+interval '14 days',
 stage text not null default 'draft' check(stage in ('draft','queued','sending','sent','failed','unknown','answered','closed')),
 channel text check(channel in ('personal','bot')),
 consent_at timestamptz, started_at timestamptz, sent_at timestamptz,
 answered_at timestamptz, played boolean, ign text, alliance text, recorded boolean not null default false,
 check(channel is distinct from 'bot' or consent_at is not null)
);
alter table nova_evidence_private.family_game_info enable row level security;
revoke all on nova_evidence_private.family_game_info from public,anon,authenticated;

-- The preview, clipboard and delivered DM all use the same fixed message.
create function nova_evidence_private.family_game_message(token uuid) returns text
language sql immutable strict set search_path='' as $$
 select 'Hi! 👋 We’re updating our Nova Family records. Are you still playing Last War?

If so, please confirm your current alliance and paste your exact in-game name using the private link below. If you’ve stopped playing, you can let us know there too.

https://portal.join1616.com/game-info.html#'||token::text||'

No sign-in needed. Please keep this link private. Thank you! 💜'
$$;
revoke all on function nova_evidence_private.family_game_message(uuid) from public,anon,authenticated;

create function nova_evidence_private.family_game_list() returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_object_agg(g.subject,jsonb_strip_nulls(jsonb_build_object(
  'stage',case when g.stage='answered' then 'answered'
    when a.state<>'unmatched' or a.quit_game then 'closed'
    when g.expires<=now() then 'expired'
    when g.stage='sending' and g.started_at<now()-interval '2 minutes' then 'unknown'
    else g.stage end,
  'created',g.created_at,'expires',g.expires,'sent',g.sent_at,'answered',g.answered_at,'channel',g.channel,
  'playing',g.played,'ign',g.ign,'alliance',g.alliance,'recorded',g.recorded,
  'token',case when g.stage not in ('answered','closed') and g.expires>now() then g.token end,
  'message',case when g.stage in ('draft','failed') and g.expires>now() and a.state='unmatched' and not a.quit_game
    then nova_evidence_private.family_game_message(g.token) end
 ))),'{}'::jsonb)
 from nova_evidence_private.family_game_info g join nova_evidence_private.family_accounts a
 on a.id=g.subject and a.joined_at=g.joined_at where a.state<>'left'
$$;
revoke all on function nova_evidence_private.family_game_list() from public,anon,authenticated;

-- Bearer link accepts a single, unverified reply. It cannot read any account
-- data or mutate links, applications, names, guest status, rosters or roles.
create function nova_evidence_private.family_game_reply(body jsonb, internal_note boolean)
returns boolean language plpgsql set search_path='' as $$
declare
 active boolean; game_name text:=body->>'ign'; tag text:=trim(body->>'alliance');
begin
 if jsonb_typeof(body->'playing') is distinct from 'boolean' or
    coalesce(body->>'token','') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then return false; end if;
 active:=(body->>'playing')::boolean;
 if active and (jsonb_typeof(body->'ign') is distinct from 'string' or jsonb_typeof(body->'alliance') is distinct from 'string'
    or length(trim(game_name))<1 or length(game_name)>48 or length(tag) not between 1 and 32
    or (game_name||tag) ~ '[[:cntrl:]]') then return false; end if;
 update nova_evidence_private.family_game_info g set stage='answered',answered_at=now(),played=active,
   ign=case when active then game_name end, alliance=case when active then tag end, recorded=internal_note
  from nova_evidence_private.family_accounts a where g.subject=a.id and g.joined_at=a.joined_at
   and a.state='unmatched' and not a.quit_game and g.expires>now() and g.token=(body->>'token')::uuid
   and g.stage in ('draft','sending','sent','unknown','failed')
   and not exists(select from nova_evidence_private.family_bans where id=a.id);
 return found;
end $$;
revoke all on function nova_evidence_private.family_game_reply(jsonb,boolean) from public,anon,authenticated;

create function nova_evidence_private.family_game_admin(who text, body jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
 op text:=body->>'op'; selected jsonb:=body->'people'; item jsonb;
 a nova_evidence_private.family_accounts; g nova_evidence_private.family_game_info;
 cfg nova_evidence_private.family_config; allowed boolean;
begin
 select * into strict cfg from nova_evidence_private.family_config where singleton for update;
 if who is distinct from cfg.owner_email or not exists(select from nova_evidence_private.hub_staff
  where email=who and role='master' and accounts_manage and status='active') then return '{"allowed":false}';end if;
 if op is null or op not in ('list','prepare','queue','personal','record','cancel') then return '{"invalid":true}';end if;
 allowed:=cfg.writable and cfg.settings->'sync'='true'::jsonb;
 if op<>'list' then
  if jsonb_typeof(selected) is distinct from 'array' or jsonb_array_length(selected)<1
   or (op not in ('prepare','queue') and jsonb_array_length(selected)<>1)
   or jsonb_array_length(selected)<>(select count(distinct v->>'id') from jsonb_array_elements(selected) v)
   or (op='queue' and (allowed is not true or body->'confirmed' is distinct from 'true'::jsonb
      or body->>'template' is distinct from '1')) then return '{"invalid":true}'; end if;
  -- Validate the whole group before writing any of it.
  for item in select value from jsonb_array_elements(selected) order by value->>'id' loop
   select * into a from nova_evidence_private.family_accounts where id=item->>'id' for update;
   if not found or a.revision::text is distinct from item->>'revision' or a.quit_game or a.state<>'unmatched'
    or a.player_key is not null or exists(select from nova_evidence_private.family_bans b where b.id=a.id)
    then return '{"conflict":true}';end if;
   select * into g from nova_evidence_private.family_game_info where subject=a.id for update;
   if op='prepare' then
    if found and g.joined_at=a.joined_at and g.stage<>'closed' and (g.expires>now() or g.stage='answered')
     then return '{"conflict":true}';end if;
   else
    if not found or g.token::text is distinct from item->>'token' or g.joined_at<>a.joined_at or g.expires<=now()
     or (op='queue' and (g.stage<>'draft' or g.member_revision<>a.revision or item->'permission' is distinct from 'true'::jsonb))
     or (op='personal' and g.stage not in ('draft','failed'))
     or (op='cancel' and g.stage not in ('draft','queued','sent','unknown','failed'))
     or (op='record' and g.stage not in ('sent','draft','failed','unknown','sending')) then return '{"conflict":true}';end if;
   end if;
  end loop;
  for item in select value from jsonb_array_elements(selected) loop
   if op='prepare' then
    delete from nova_evidence_private.family_game_info where subject=item->>'id';
    insert into nova_evidence_private.family_game_info(subject,joined_at,member_revision,actor)
     select id,joined_at,revision,who from nova_evidence_private.family_accounts where id=item->>'id';
   elsif op='queue' then
    update nova_evidence_private.family_game_info set stage='queued',channel='bot',consent_at=now(),actor=who
     where subject=item->>'id';
   elsif op='personal' then
    update nova_evidence_private.family_game_info set stage='sent',channel='personal',sent_at=now() where subject=item->>'id';
   elsif op='cancel' then
    update nova_evidence_private.family_game_info set stage='closed' where subject=item->>'id';
   elsif not nova_evidence_private.family_game_reply((body-'token')||jsonb_build_object('token',item->>'token'),true) then
    return '{"invalid":true}';
   end if;
   insert into nova_evidence_private.family_log(subject,event,actor,detail)
    values(item->>'id','game info '||op,who,jsonb_build_object('permission',op='queue'));
  end loop;
 end if;
 return jsonb_build_object('allowed',true,'items',nova_evidence_private.family_game_list(),'canSend',allowed);
end $$;
revoke all on function nova_evidence_private.family_game_admin(text,jsonb) from public,anon,authenticated;

-- Ticketed, scheduled worker only. Claim each delivery once. Ambiguous
-- delivery is never retried automatically, including after a worker crash.
create function nova_evidence_private.family_game_worker(op text,args jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare g nova_evidence_private.family_game_info; a nova_evidence_private.family_accounts; result text;
begin
 if op='info_reply' then return jsonb_build_object('ok',nova_evidence_private.family_game_reply(args,false));end if;
 if op='info_next' then
  select * into g from nova_evidence_private.family_game_info where stage='queued' order by consent_at,subject limit 1 for update skip locked;
  if not found then return '{"ok":false}';end if;
 else
  select * into g from nova_evidence_private.family_game_info where subject=args->>'id' and stage='sending' and token::text=args->>'token' for update;
  if not found then return '{"ok":false}';end if;
 end if;
 if op='info_finish' then
  result:=args->>'result';
  if result is null or result not in ('sent','failed','unknown','closed') then return '{"ok":false}';end if;
  update nova_evidence_private.family_game_info set stage=result,sent_at=case when result='sent' then now() end where subject=g.subject;
  insert into nova_evidence_private.family_log(subject,event,detail) values(g.subject,'game info '||result,'{}');
  return '{"ok":true}';
 end if;
 select * into a from nova_evidence_private.family_accounts where id=g.subject;
 if not found or a.joined_at<>g.joined_at or a.revision<>g.member_revision or a.state<>'unmatched' or a.quit_game
  or g.expires<=now() or g.channel is distinct from 'bot' or g.consent_at is null or g.consent_at<now()-interval '1 hour'
  or exists(select from nova_evidence_private.family_bans where id=g.subject)
  or not exists(select from nova_evidence_private.family_config c join nova_evidence_private.hub_staff h on h.email=c.owner_email
    where c.singleton and c.writable and c.settings->'sync'='true'::jsonb and h.email=g.actor and h.role='master' and h.status='active' and h.accounts_manage)
  then update nova_evidence_private.family_game_info set stage='closed' where subject=g.subject;return '{"ok":false}';end if;
 if op='info_check' then return '{"ok":true}';end if;
 if op<>'info_next' then return '{"ok":false}';end if;
 update nova_evidence_private.family_game_info set stage='sending',started_at=now() where subject=g.subject;
 return jsonb_build_object('ok',true,'id',g.subject,'token',g.token,'revision',g.member_revision,
   'message',nova_evidence_private.family_game_message(g.token),
   'passport',exists(select from jsonb_array_elements(nova_evidence_private.family_passport_hints()) h where h->>'id'=g.subject));
end $$;
revoke all on function nova_evidence_private.family_game_worker(text,jsonb) from public,anon,authenticated;

create function nova_evidence_private.close_game_request() returns trigger language plpgsql set search_path='' as $$
begin
 update nova_evidence_private.family_game_info set stage='closed' where subject=new.id and stage not in ('closed','answered');
 return new;
end $$;
revoke all on function nova_evidence_private.close_game_request() from public,anon,authenticated;
create trigger close_game_request after update of state,quit_game on nova_evidence_private.family_accounts
 for each row when (new.state<>'unmatched' or new.quit_game) execute function nova_evidence_private.close_game_request();

do $patch$
declare
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 owner_mark text:=$m$if cmd='contacts' then$m$;
 service_mark text:=$m$if op in ('take','authorize','finish') then$m$;
 scan_mark text:=$m$return jsonb_build_object('approvedOnly',cfg.approved_only,'ok',true,$m$;
begin
 if array_length(string_to_array(adm,owner_mark),1) is distinct from 2
 or array_length(string_to_array(svc,service_mark),1) is distinct from 2
 or array_length(string_to_array(svc,scan_mark),1) is distinct from 2
 then raise exception 'Review game request dispatch';end if;
 execute replace(adm,owner_mark,$m$if cmd='game_info' then
  if not owner_access or args->>'report' is distinct from 'discord-admin' then return '{"allowed":false}';end if;
  return nova_evidence_private.family_game_admin(who,body);
 end if;
 $m$||owner_mark);
 svc:=replace(svc,service_mark,$m$if op in ('info_next','info_check','info_finish','info_reply') then
  return nova_evidence_private.family_game_worker(op,args);
 end if;
 $m$||service_mark);
 execute replace(svc,scan_mark,scan_mark||$m$'infoPending',exists(select from nova_evidence_private.family_game_info where stage='queued'),$m$);
end $patch$;
commit;
