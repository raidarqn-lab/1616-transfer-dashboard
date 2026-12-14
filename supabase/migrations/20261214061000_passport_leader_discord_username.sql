-- Extend the private Sapphire profile action. Contact edits never alter the verified account or subscription.
create or replace function nova_evidence_private.leader_discord(k text,staff text,change jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare pref nova_evidence_private.dig_preferences; desired boolean; pending boolean; saved jsonb; contact jsonb;
begin
 if not exists(select from transfer_private.portal_records where kind='players' and key=k
     and nova_evidence_private.can_edit_passport(staff,payload)) then return '{"error":"access_denied"}';end if;
 -- Use the same validation and optimistic concurrency check as member edits.
 if change->>'discordAction'='username' then
  if change-array['discordAction','username','usernameRevision']<>'{}'::jsonb
     or trim(change->>'username')='@'
     or jsonb_typeof(change->'usernameRevision') is distinct from 'number'
     or change->>'usernameRevision' !~ '^[0-9]{1,16}$' then return '{"error":"invalid_details"}';end if;
  saved:=nova_evidence_private.save_passport_discord(k,jsonb_build_object('discordUsername',change->'username'),
    (change->>'usernameRevision')::bigint);
  if saved ? 'error' then return saved;end if;
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
   values(staff,'leader-discord-username',k,jsonb_build_object('cleared',saved#>>'{discord,username}' is null));
 elsif change<>'{"discordAction":"read"}'::jsonb then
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
 contact:=nova_evidence_private.passport_discord_info(k);
 return jsonb_build_object('discordProfile',jsonb_build_object(
  'total',(select count(*) from nova_evidence_private.dig_activity where player_key=k and posted_id is not null),
  'recent',(select coalesce(jsonb_agg(jsonb_build_object('posted',posted_id,'sentAt',sent_at) order by sent_at desc),'[]'::jsonb)
   from (select posted_id,sent_at from nova_evidence_private.dig_activity where player_key=k and posted_id is not null order by sent_at desc limit 5) recent),
  'username',contact->'username','usernameRevision',contact->'revision',
  'requested',coalesce(pref.requested,false),'verified',pref.verified_id is not null,
  'pending',coalesce(pending,false),'configured',nova_evidence_private.dig_status(k) is not null,
  'version',coalesce(pref.version::text,'initial')));
exception when unique_violation then return '{"error":"record_changed"}';
end $$;
revoke all on function nova_evidence_private.leader_discord(text,text,jsonb) from public,anon,authenticated;
