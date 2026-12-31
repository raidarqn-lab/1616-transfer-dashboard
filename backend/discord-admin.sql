-- Nova Family only. Apply once after portal_reminders. All switches start off.
begin;
create table nova_evidence_private.family_config (
 singleton boolean primary key default true check(singleton), revision int not null default 1,
 writable boolean default false, settings jsonb not null default '{"welcome":false,"sync":false,"guest":false,"nicknames":false}',
 welcome_since timestamptz, ticket uuid, expires timestamptz, last_scan timestamptz, catalog jsonb default '[]'
);
insert into nova_evidence_private.family_config default values;
create table nova_evidence_private.family_accounts (
 id text primary key check(id ~ '^[0-9]{17,20}$'), joined_at timestamptz not null,
 username text not null, display text not null, roles jsonb not null default '[]',
 protected boolean not null default true, newcomer boolean not null default false,
 state text not null default 'unmatched' check(state in ('unmatched','pending','approved','guest','declined','left')),
 player_key text unique, lang text, ign text, alliance text, server text, game_id text,
 interaction numeric unique, revision int not null default 1,
 manual jsonb not null default '{}', rename boolean not null default true, managed_r4 boolean not null default false,
 prompted boolean not null default false, result text, changed timestamptz not null default now(),
 check((state='approved')=(player_key is not null))
);
create table nova_evidence_private.family_log (
 seq bigint generated always as identity primary key, at timestamptz default now(), actor text, subject text, event text, detail jsonb
);
alter table nova_evidence_private.family_config enable row level security;
alter table nova_evidence_private.family_accounts enable row level security;
alter table nova_evidence_private.family_log enable row level security;
revoke all on nova_evidence_private.family_config,nova_evidence_private.family_accounts,nova_evidence_private.family_log from public,anon,authenticated;

create function nova_evidence_private.family_players() returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('key',p.key,'name',payload->>'name','uid',payload->>'sourceUid',
 'server',payload->>'server','alliance',payload->>'alliance','rank',payload->>'allianceRank',
 'lang',payload->>'preferredLanguage','handle',d.username,
 'aliases',case when jsonb_typeof(payload->'aliases')='array' then payload->'aliases' else '[]'::jsonb end,
 'version',p.revision::text) order by lower(payload->>'name')),'[]')
 from transfer_private.portal_records p left join nova_evidence_private.passport_discord d on d.player_key=p.key
 where kind='players' and payload->>'server'='1616' and payload->>'alliance' in ('NvSP','WaE','BaDa')
 and coalesce(payload->>'deleted','false')<>'true' and coalesce(payload->>'status','')<>'deleted'
 and nullif(payload->>'mergedInto','') is null and nullif(trim(payload->>'name'),'') is not null
$$;
revoke all on function nova_evidence_private.family_players() from public,anon,authenticated;

-- A positively recorded transfer outside the three teams is distinct from a missing or blank roster.
create function nova_evidence_private.family_departures() returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('key',p.key,'version',p.revision::text,'departed',true,
   'alliance',payload->>'alliance','server',payload->>'server')),'[]')
 from transfer_private.portal_records p join nova_evidence_private.family_accounts f on f.player_key=p.key
 where p.kind='players' and f.state='approved' and payload->>'server' ~ '^[0-9]{3,5}$'
  and coalesce(payload->>'deleted','false')<>'true' and coalesce(payload->>'status','')<>'deleted'
  and nullif(payload->>'mergedInto','') is null
  and (payload->>'server'<>'1616' or (payload->>'alliance' ~ '^[A-Za-z0-9]{2,6}$'
   and lower(payload->>'alliance') not in ('nvsp','wae','bada','none','n/a','null','other')))
$$;
revoke all on function nova_evidence_private.family_departures() from public,anon,authenticated;

create function nova_evidence_private.family_team(tag text) returns text language sql immutable set search_path='' as $$
 select case lower(regexp_replace(tag,'[^A-Za-z]','','g'))
  when 'nvsp' then 'NvSP' when 'novasapphire' then 'NvSP' when 'wae' then 'WaE' when 'waealliance' then 'WaE' when 'bada' then 'BaDa' end
$$;
revoke all on function nova_evidence_private.family_team(text) from public,anon,authenticated;
create function nova_evidence_private.family_admin(args jsonb) returns jsonb language plpgsql set search_path='' as $$
declare who text:=lower(args->>'staffEmail'); cmd text:=coalesce(args->>'command','read'); body jsonb:=args->'value';
 cfg nova_evidence_private.family_config; a nova_evidence_private.family_accounts;
 k text; p jsonb; intake jsonb; rev bigint; edits jsonb; entry jsonb; evt jsonb;
 owner_access boolean; team text; popup boolean:=coalesce(args->>'report'='discord-review',false);
begin
 select exists(select from nova_evidence_private.hub_staff where email=who and role='master' and status='active' and accounts_manage) into owner_access;
 if not owner_access then
  if not popup or cmd not in ('check','review','approve') then return '{"allowed":false}';end if;
  select p.payload->>'alliance' into team from nova_evidence_private.hub_staff h
   join nova_evidence_private.admin_identities i using(email)
   join transfer_private.portal_records p on p.kind='players' and p.key=i.player_key
   where h.email=who and h.status='active' and h.role in ('r4','alliance_admin','master')
   and h.alliances ? (p.payload->>'alliance') and p.payload->>'alliance' in ('NvSP','WaE','BaDa')
   and p.payload->>'server'='1616' and p.payload->>'allianceRank' in ('R4','R5')
   and coalesce(p.payload->>'deleted','false')<>'true' and coalesce(p.payload->>'status','')<>'deleted'
   and nullif(p.payload->>'mergedInto','') is null;
  if team is null then return '{"allowed":false}';end if;
 end if;
 if cmd='check' then
  return jsonb_build_object('allowed',true,'pending',(select coalesce(jsonb_agg(jsonb_build_object(
   'id',f.id,'revision',f.revision) order by f.changed),'[]') from nova_evidence_private.family_accounts f
   where state='pending' and manual='{}'::jsonb and not protected and (owner_access or nova_evidence_private.family_team(f.alliance)=team)));
 end if;
 select * into strict cfg from nova_evidence_private.family_config where singleton for update;
 if cmd='review' then
  select * into a from nova_evidence_private.family_accounts f where id=args->>'id' and state='pending' and not protected
   and (owner_access or nova_evidence_private.family_team(f.alliance)=team);
  if not found then return '{"conflict":true}';end if;
  return jsonb_build_object('allowed',true,'account',to_jsonb(a)-'interaction','settings',cfg.settings,
   'revision',cfg.revision,'players',(select coalesce(jsonb_agg(value-'handle'-'aliases'),'[]')
   from jsonb_array_elements(nova_evidence_private.family_players()) where owner_access or value->>'alliance'=team));
 end if;
 if cmd='settings' then
  if cfg.revision is distinct from (args->>'revision')::int then return '{"conflict":true}';end if;
  if jsonb_typeof(body) is distinct from 'object' or body-array['welcome','sync','guest','nicknames']<>'{}'::jsonb
    or exists(select from jsonb_each(cfg.settings) x where jsonb_typeof(body->x.key) is distinct from 'boolean')
    then return '{"invalid":true}';end if;
  update nova_evidence_private.family_config set settings=body,revision=revision+1,
   welcome_since=case when not (body->>'welcome')::boolean then null else coalesce(welcome_since,clock_timestamp()) end
   where singleton returning * into cfg;
  insert into nova_evidence_private.family_log(actor,event,detail) values(who,cmd,body);
 elsif cmd='roles' then
  if not owner_access then return '{"allowed":false}';end if;
  select * into a from nova_evidence_private.family_accounts where id=args->>'id' for update;
  if not found or a.protected or a.state='left' or a.revision is distinct from (args->>'revision')::int
    or cfg.revision is distinct from (body->>'config')::int then return '{"conflict":true}';end if;
  edits:=body->'manual';
  if jsonb_typeof(edits) is distinct from 'object' or exists(select from jsonb_each_text(edits) x
    where x.value is null or x.value not in ('grant','deny') or not exists(select from jsonb_array_elements(cfg.catalog) r
    where r->>'name'=x.key and r->'managed'='true'::jsonb)) then return '{"invalid":true}';end if;
  if (edits->>'Guest'='grant' and a.state='approved') or
    ((edits->>'Guest'='grant' or (a.state='guest' and coalesce(edits->>'Guest','')<>'deny'))
    and exists(select from jsonb_each_text(edits) x where x.value='grant' and x.key in ('Member','Nova Sapphire','WaE Alliance','BaDa','R4s','R4 Sapphire','R4 WaE','R4 BaDa')))
    then return '{"invalid":true}';end if;
  update nova_evidence_private.family_accounts set manual=edits,revision=revision+1,changed=now(),result=null where id=a.id;
  insert into nova_evidence_private.family_log(actor,subject,event,detail)
   values(who,a.id,'roles',jsonb_build_object('before',a.manual,'after',edits,'held',a.roles));
 elsif cmd in ('approve','guest','decline','protect') then
  select * into a from nova_evidence_private.family_accounts where id=args->>'id' for update;
  if not found or a.protected or a.state='left' or a.revision is distinct from (args->>'revision')::int
   or cfg.revision is distinct from (body->>'config')::int then return '{"conflict":true}';end if;
  if popup and (a.manual<>'{}'::jsonb or a.state<>'pending' or (not owner_access and (nova_evidence_private.family_team(a.alliance) is distinct from team
     or coalesce(body->'overrides','{}')<>'{}'::jsonb))) then return '{"conflict":true}';end if;
  if cmd='decline' and a.state<>'pending' then return '{"invalid":true}';end if;
  if cmd='approve' then
   k:=body->>'player';
   if exists(select from nova_evidence_private.family_accounts where player_key=k and id<>a.id)
    then return '{"duplicate":true}';end if;
   if coalesce(body->'overrides','{}')<>'{}'::jsonb or a.manual->>'Guest'='grant' then return '{"invalid":true}';end if;
   select revision into strict rev from transfer_private.portal_control where singleton for update;
   select value into entry from jsonb_array_elements(nova_evidence_private.family_players()) where value->>'key'=k;
   if entry is null or entry->>'version' is distinct from body->>'version' then return '{"conflict":true}';end if;
   if not owner_access and entry->>'alliance' is distinct from team then return '{"allowed":false}';end if;
   -- Only a newly approved request may copy its selected language into the linked Passport.
   if a.state='pending' and a.lang is not null and body->'saveLanguage'='true'::jsonb then
    select payload into strict p from transfer_private.portal_records where kind='players' and key=k for update;
    intake:=p->'memberIntake';
    if jsonb_typeof(intake)='object' and intake->>'preferredLanguage' is distinct from a.lang then
     intake:=intake||jsonb_build_object('preferredLanguage',a.lang,'revision',coalesce((intake->>'revision')::bigint,0)+1,'updatedAt',now());
     insert into nova_evidence_private.member_intake_history(player_key,revision,actor,data)
      values(k,(intake->>'revision')::bigint,'leader:'||who,intake);
     p:=p||jsonb_build_object('memberIntake',intake);
    end if;
    p:=p||jsonb_build_object('preferredLanguage',a.lang);
    update transfer_private.portal_records set payload=p,revision=rev+1 where kind='players' and key=k;
    update transfer_private.portal_control set revision=rev+1 where singleton;
    evt:=jsonb_build_array(jsonb_build_object('kind','players','key',k,'value',p||jsonb_build_object('_rev',rev+1)));
    insert into transfer_private.portal_transactions(id,actor,events,revision) values('family-language-'||gen_random_uuid(),'leader:'||who,evt,rev+1);
   end if;
  end if;
  update nova_evidence_private.family_accounts set state=case cmd when 'approve' then 'approved' when 'guest' then 'guest'
   when 'decline' then 'declined' else 'unmatched' end,player_key=k,rename=coalesce((body->>'rename')::boolean,false),
   manual=case when cmd in ('guest','protect') then '{}'::jsonb else manual end,newcomer=false,prompted=true,result=null,revision=revision+1,changed=now() where id=a.id;
  insert into nova_evidence_private.family_log(actor,subject,event,detail)
   values(who,a.id,cmd,jsonb_build_object('previous',a.player_key,'decision',body,'before',a.roles));
 elsif cmd<>'read' then return '{"invalid":true}';end if;
 if popup then return '{"allowed":true,"ok":true}';end if;
 return jsonb_build_object('allowed',true,'settings',cfg.settings,'revision',cfg.revision,'lastScan',cfg.last_scan,'writable',cfg.writable,
 'catalog',cfg.catalog,'departures',nova_evidence_private.family_departures(),'players',nova_evidence_private.family_players(),
 'accounts',(select coalesce(jsonb_agg(to_jsonb(m)-'interaction' order by m.changed desc),'[]')
  from nova_evidence_private.family_accounts m where state<>'left'),
 'events',(select coalesce(jsonb_agg(to_jsonb(l) order by seq desc),'[]') from
  (select * from nova_evidence_private.family_log order by seq desc limit 100) l));
end $$;
revoke all on function nova_evidence_private.family_admin(jsonb) from public,anon,authenticated;

-- Use the existing authenticated Hub transport. The server supplies staffEmail.
do $patch$
declare src text:=pg_get_functiondef('nova_evidence_private.avr_settings(jsonb)'::regprocedure);
 marker text:=$m$if not nova_evidence_private.avr_leader(actor) then$m$;
begin
 if strpos(src,'nova_evidence_private.reminder_settings(')=0
  or array_length(string_to_array(src,marker),1)<>2 then raise exception 'Check Hub dispatcher';end if;
 execute replace(src,marker,$m$if op='avr-policy' and args->>'report' in ('discord-admin','discord-review') then
  return nova_evidence_private.family_admin(args);
 end if;
 $m$||marker);
end $patch$;

-- Service-only operations. A poll ticket authorizes one complete roster scan.
create function public.nova_family_service(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare cfg nova_evidence_private.family_config; a nova_evidence_private.family_accounts;
 m jsonb; stamp timestamptz; fresh boolean; batch jsonb;
begin
 select * into strict cfg from nova_evidence_private.family_config where singleton for update;
 if op='submit' then
  if args->>'lang' is null or args->>'lang' not in ('en','es','pt','fr','de','ar','vi','id','ko','zh-CN','zh-TW','pl')
   or nullif(trim(args->>'ign'),'') is null or length(args->>'ign')>48 or (args->>'interaction') !~ '^[0-9]{17,20}$'
   then return '{"ok":false}';end if;
  stamp:=(args->>'joined_at')::timestamptz;
  select * into a from nova_evidence_private.family_accounts where id=args->>'id' for update;
  if found then
   if a.interaction=(args->>'interaction')::numeric then return '{"ok":true}';end if;
   if stamp<a.joined_at or a.interaction>(args->>'interaction')::numeric or
    (stamp=a.joined_at and a.state in ('approved','left')) then return '{"locked":true}';end if;
  end if;
  insert into nova_evidence_private.family_accounts as f(id,joined_at,username,display,interaction,lang,ign,server,alliance,game_id,state,prompted)
   values(args->>'id',stamp,args->>'username',args->>'display',(args->>'interaction')::numeric,args->>'lang',args->>'ign',
    args->>'server',args->>'alliance',args->>'game_id','pending',true)
   on conflict(id) do update set joined_at=stamp,username=excluded.username,display=excluded.display,interaction=excluded.interaction,
    lang=excluded.lang,ign=excluded.ign,server=excluded.server,alliance=excluded.alliance,game_id=excluded.game_id,
    state='pending',player_key=null,managed_r4=false,prompted=true,revision=f.revision+1,changed=now(),
    protected=f.protected or stamp<>f.joined_at,result=null,manual=case when stamp<>f.joined_at then '{}'::jsonb else f.manual end;
  insert into nova_evidence_private.family_log(subject,event,detail) values(args->>'id','request',jsonb_build_object('language',args->>'lang'));
  return '{"ok":true}';
 elsif op='start' then
  update nova_evidence_private.family_config set ticket=null,expires=null where ticket=(args->>'ticket')::uuid and expires>now();
  return jsonb_build_object('ok',found);
 elsif op='scan' then
  batch:=args->'members';
  if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch)=0 then return '{"ok":false}';end if;
  for m in select value from jsonb_array_elements(batch) loop
   stamp:=(m->>'joined_at')::timestamptz;
   fresh:=coalesce(stamp>cfg.welcome_since,false);
   select * into a from nova_evidence_private.family_accounts where id=m->>'id';
   if found and stamp<a.joined_at then continue;end if;
   if not found or stamp>a.joined_at then
    delete from nova_evidence_private.family_accounts where id=m->>'id';
    insert into nova_evidence_private.family_accounts(id,username,display,joined_at,roles,protected,newcomer,revision)
     values(m->>'id',m->>'username',m->>'display',stamp,m->'roles',(m->>'protected')::boolean,fresh,coalesce(a.revision,0)+1);
   else
    update nova_evidence_private.family_accounts set username=m->>'username',display=m->>'display',
     roles=m->'roles',protected=(m->>'protected')::boolean,revision=revision+1
     where id=a.id and (username,display,roles,protected) is distinct from
       (m->>'username',m->>'display',m->'roles',(m->>'protected')::boolean);
   end if;
  end loop;
  update nova_evidence_private.family_accounts f set state='left',player_key=null,revision=revision+1
   where state<>'left' and joined_at<(args->>'started')::timestamptz-interval '2 minutes'
   and not exists(select from jsonb_array_elements(batch) x where x->>'id'=f.id);
  update nova_evidence_private.family_config set last_scan=now(),writable=coalesce((args->>'writable')::boolean,false),catalog=args->'catalog' where singleton;
  return jsonb_build_object('ok',true,'settings',cfg.settings,'revision',cfg.revision,'players',nova_evidence_private.family_players()||nova_evidence_private.family_departures(),
   'accounts',(select coalesce(jsonb_agg(to_jsonb(f) order by f.changed desc),'[]') from nova_evidence_private.family_accounts f
    where state<>'left' and exists(select from jsonb_array_elements(batch) x where x->>'id'=f.id)));
 elsif op='claim' then
  select * into a from nova_evidence_private.family_accounts where id=args->>'id' for update;
  if not found or a.protected or a.state='left' or cfg.revision is distinct from (args->>'config')::int
   or a.revision is distinct from (args->>'revision')::int then return '{"ok":false}';end if;
  if args->>'kind'='welcome' then
   if not a.newcomer or a.prompted or a.state<>'unmatched' or cfg.welcome_since is null or a.joined_at<=cfg.welcome_since then return '{"ok":false}';end if;
   update nova_evidence_private.family_accounts set prompted=true where id=a.id;
  else
   if not (cfg.settings->>'sync')::boolean or (a.player_key is not null and not exists(
    select from transfer_private.portal_records where key=a.player_key and kind='players' and revision::text=args->>'version'))
    then return '{"ok":false}';end if;
  end if;
  insert into nova_evidence_private.family_log(subject,event,detail) values(a.id,'planned',args->'change');
  return '{"ok":true}';
 elsif op='result' then
  update nova_evidence_private.family_accounts set result=args->>'result',
    managed_r4=coalesce((args->>'managed')::boolean,managed_r4) where id=args->>'id' and revision=(args->>'revision')::int;
  insert into nova_evidence_private.family_log(subject,event,detail) values(args->>'id',args->>'result',args->'change');
  return '{"ok":true}';
 end if;
 return '{"ok":false}';
end $$;
revoke all on function public.nova_family_service(text,jsonb) from public,anon,authenticated;
grant execute on function public.nova_family_service(text,jsonb) to service_role;

create function nova_evidence_private.poll_family() returns void language plpgsql security definer set search_path='' as $$
declare token uuid:=gen_random_uuid();
begin
 update nova_evidence_private.family_config set ticket=token,expires=now()+interval '25 seconds' where singleton;
 perform net.http_post(url:='https://dycbjythqwumyzseskfh.supabase.co/functions/v1/nova-family',
  body:=jsonb_build_object('ticket',token),timeout_milliseconds:=25000);
end $$;
revoke all on function nova_evidence_private.poll_family() from public,anon,authenticated;
-- Schedule only after pairing and verifying the dedicated app. See deployment/discord-admin.md.
commit;
