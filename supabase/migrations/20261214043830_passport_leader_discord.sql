-- Keep the verified account available to leadership switches while the member
-- belongs to Sapphire. An entered username is never a verified Discord ID.
create table nova_evidence_private.dig_preferences (
 player_key text primary key,
 verified_id text unique,
 requested boolean not null default false,
 version uuid not null default gen_random_uuid()
);
alter table nova_evidence_private.dig_preferences enable row level security;
revoke all on nova_evidence_private.dig_preferences from public,anon,authenticated;
insert into nova_evidence_private.dig_preferences(player_key,verified_id,requested)
 select s.player_key,s.discord_id,s.wanted from nova_evidence_private.dig_subscriptions s
 join transfer_private.portal_records r on r.kind='players' and r.key=s.player_key
 where s.discord_id is not null and nova_evidence_private.is_current_nvsp(r.payload);

create function nova_evidence_private.sync_dig_preference()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  -- Discord reported a missing account, or a role removal was acknowledged.
  if old.wanted then
   delete from nova_evidence_private.dig_preferences where player_key=old.player_key;
  end if;
 elsif new.discord_id is not null and (tg_op='INSERT' or new.wanted is distinct from old.wanted
          or new.discord_id is distinct from old.discord_id) then
  if new.wanted then
   insert into nova_evidence_private.dig_preferences(player_key,verified_id,requested)
    values(new.player_key,new.discord_id,true)
    on conflict(player_key) do update set verified_id=excluded.verified_id,requested=true,version=gen_random_uuid();
  else
   update nova_evidence_private.dig_preferences set requested=false,version=gen_random_uuid() where player_key=new.player_key;
  end if;
 end if;
 return null;
end $$;
revoke all on function nova_evidence_private.sync_dig_preference() from public,anon,authenticated;
create trigger sync_dig_preference after insert or update or delete on nova_evidence_private.dig_subscriptions
 for each row execute function nova_evidence_private.sync_dig_preference();

create function nova_evidence_private.forget_dig_preference()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or new.kind is distinct from old.kind or new.key is distinct from old.key
   or not nova_evidence_private.is_current_nvsp(new.payload) then
  delete from nova_evidence_private.dig_preferences where player_key=old.key;
 end if;
 return null;
end $$;
revoke all on function nova_evidence_private.forget_dig_preference() from public,anon,authenticated;
create trigger forget_dig_preference after update or delete on transfer_private.portal_records
 for each row when(old.kind='players') execute function nova_evidence_private.forget_dig_preference();

-- A successful group notification is the unit of activity. Store no chat text.
create table nova_evidence_private.dig_activity (
 source_id text primary key check(source_id ~ '^[0-9]{17,20}$'),
 player_key text not null,
 posted_id text unique check(posted_id ~ '^[0-9]{17,20}$'),
 sent_at timestamptz,
 claim uuid default gen_random_uuid() not null,
 claimed_at timestamptz default now() not null
);
create index dig_activity_player on nova_evidence_private.dig_activity(player_key,sent_at desc) where posted_id is not null;
alter table nova_evidence_private.dig_activity enable row level security;
revoke all on nova_evidence_private.dig_activity from public,anon,authenticated;
alter table nova_evidence_private.dig_config add column poll_token uuid, add column poll_expires timestamptz;

create function public.sapphire_dig_alert(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare k text; claim_id uuid;
begin
 if op='poll' then
  update nova_evidence_private.dig_config set poll_token=null,poll_expires=null
   where poll_token=(args->>'ticket')::uuid and poll_expires>now() and client_id='1581889073814044714';
  return jsonb_build_object('ok',found);
 elsif op='reserve' then
  select s.player_key into k from nova_evidence_private.dig_subscriptions s
   join transfer_private.portal_records r on r.key=s.player_key and r.kind='players'
   where s.wanted and not s.pending and s.discord_id=args->>'author' and nova_evidence_private.is_current_nvsp(r.payload);
  if k is null then return '{"ok":false}';end if;
  insert into nova_evidence_private.dig_activity as a(source_id,player_key)
   values(args->>'source',k)
   on conflict(source_id) do update set claim=gen_random_uuid(),claimed_at=now()
    where a.posted_id is null and a.player_key=k and a.claimed_at<now()-interval '18 seconds'
   returning claim into claim_id;
  return jsonb_build_object('claim',claim_id);
 elsif op='sent' and (args->>'posted') ~ '^[0-9]{17,20}$' then
  update nova_evidence_private.dig_activity set posted_id=args->>'posted',sent_at=now()
   where source_id=args->>'source' and claim=(args->>'claim')::uuid and posted_id is null;
  return jsonb_build_object('ok',found);
 end if;
 return '{"ok":false}';
end $$;
revoke all on function public.sapphire_dig_alert(text,jsonb) from public,anon,authenticated;
grant execute on function public.sapphire_dig_alert(text,jsonb) to service_role;

create function nova_evidence_private.poll_dig_alerts()
returns void language plpgsql security definer set search_path='' as $$
declare ticket uuid:=gen_random_uuid();
begin
 if not exists(select from nova_evidence_private.dig_config where client_id='1581889073814044714') then return;end if;
 delete from nova_evidence_private.dig_activity where posted_id is null and claimed_at<now()-interval '5 minutes';
 if not exists(select from nova_evidence_private.dig_subscriptions where wanted and not pending) then return;end if;
 update nova_evidence_private.dig_config set poll_token=ticket,poll_expires=now()+interval '10 seconds';
 perform net.http_post(url:='https://dycbjythqwumyzseskfh.supabase.co/functions/v1/sapphire-dig',
  body:=jsonb_build_object('poll',ticket),timeout_milliseconds:=18000);
end $$;
revoke all on function nova_evidence_private.poll_dig_alerts() from public,anon,authenticated;
select cron.schedule('sapphire-dig-alerts','10 seconds','select nova_evidence_private.poll_dig_alerts()');

create function nova_evidence_private.leader_discord(k text,staff text,change jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare pref nova_evidence_private.dig_preferences; desired boolean; pending boolean;
begin
 if not exists(select from transfer_private.portal_records where kind='players' and key=k
     and nova_evidence_private.can_edit_passport(staff,payload)) then return '{"error":"access_denied"}';end if;
 if change<>'{"discordAction":"read"}'::jsonb then
  if change-array['discordAction','version']<>'{}'::jsonb or change->>'discordAction' is null
     or change->>'discordAction' not in ('enable','disable') then return '{"error":"invalid_details"}';end if;
  desired:=change->>'discordAction'='enable';
  perform 1 from nova_evidence_private.dig_subscriptions where player_key=k for update;
  select * into pref from nova_evidence_private.dig_preferences where player_key=k for update;
  if change->>'version' is distinct from coalesce(pref.version::text,'initial') then return '{"error":"record_changed"}';end if;
  if desired and pref.verified_id is not null then
   insert into nova_evidence_private.dig_subscriptions(player_key,discord_id,wanted,pending)
    values(k,pref.verified_id,true,true)
    on conflict(player_key) do update set wanted=true,pending=true,discord_id=excluded.discord_id,nonce=null,expires_at=null;
  elsif not desired then
   update nova_evidence_private.dig_subscriptions set wanted=false,pending=discord_id is not null,nonce=null,expires_at=null where player_key=k;
  end if;
  insert into nova_evidence_private.dig_preferences(player_key,requested) values(k,desired)
   on conflict(player_key) do update set requested=excluded.requested,version=gen_random_uuid();
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
   values(staff,'leader-dig-alerts',k,jsonb_build_object('requested',desired,'verified',pref.verified_id is not null));
 end if;
 select * into pref from nova_evidence_private.dig_preferences where player_key=k;
 select s.pending into pending from nova_evidence_private.dig_subscriptions s where s.player_key=k;
 return jsonb_build_object('discordProfile',jsonb_build_object(
  'total',(select count(*) from nova_evidence_private.dig_activity where player_key=k and posted_id is not null),
  'recent',(select coalesce(jsonb_agg(jsonb_build_object('posted',posted_id,'sentAt',sent_at) order by sent_at desc),'[]'::jsonb)
   from (select posted_id,sent_at from nova_evidence_private.dig_activity where player_key=k and posted_id is not null order by sent_at desc limit 5) recent),
  'username',(select username from nova_evidence_private.passport_discord where player_key=k),
  'requested',coalesce(pref.requested,false),'verified',pref.verified_id is not null,
  'pending',coalesce(pending,false),'configured',nova_evidence_private.dig_status(k) is not null,
  'version',coalesce(pref.version::text,'initial')));
exception when unique_violation then return '{"error":"record_changed"}';
end $$;
revoke all on function nova_evidence_private.leader_discord(text,text,jsonb) from public,anon,authenticated;

-- Reuse the existing authenticated, roster-locked staff path. Do not include
-- contact info in bulk roster, score or Passport history reads.
do $patch$
declare definition text:=pg_get_functiondef('nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure);
 marker text:=$old$  if not nova_evidence_private.can_edit_passport(actor,p) then return '{"error":"access_denied"}';end if;$old$;
begin
 if array_length(string_to_array(definition,marker),1) is distinct from 2 or
  position('if action=''hub-passport-save'' then' in definition)=0 then raise exception 'Review staff access checks first';end if;
 execute replace(definition,marker,marker||$new$
  if action='hub-passport-save' and jsonb_typeof(args->'data')='object' and (args->'data') ? 'discordAction' then
   return nova_evidence_private.leader_discord(player,actor,args->'data');
  end if;$new$);
end $patch$;
