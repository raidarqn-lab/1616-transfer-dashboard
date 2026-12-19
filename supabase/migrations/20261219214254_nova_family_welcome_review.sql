-- A welcome is a single message, independent of role and nickname sync.
-- This migration never enables sending or changes the activation cutoff.
begin;
set local lock_timeout='5s';

-- Portal logins aren't Supabase Auth sessions. Give each reviewer scope an
-- opaque topic for empty wake-ups only. All data still requires Hub auth.
alter table nova_evidence_private.family_config add column welcome_health jsonb,
 add column review_topics jsonb
 not null default jsonb_build_object('owner',gen_random_uuid(),'NvSP',gen_random_uuid(),
                                    'WaE',gen_random_uuid(),'BaDa',gen_random_uuid());

do $patch$
declare
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 mode_guard text:=$m$elsif cfg.approved_only then$m$;
 welcome_guard text:=$m$if a.quit_game or not a.newcomer or a.prompted$m$;
 switches text:=$m$if cfg.approved_only and (body->'guest'='true'::jsonb or body->'welcome'='true'::jsonb)$m$;
 start_job text:=$m$return jsonb_build_object('ok',found);$m$;
 scan_at text:=$m$set last_scan=now(),writable=$m$;
 admin_at text:=$m$'lastScan',cfg.last_scan$m$;
 queue text:=$m$'allowed',true,'pending',(select$m$;
begin
 if array_length(string_to_array(svc,mode_guard),1) is distinct from 2
  or array_length(string_to_array(svc,welcome_guard),1) is distinct from 2
  or array_length(string_to_array(adm,switches),1) is distinct from 2
  or array_length(string_to_array(svc,start_job),1) is distinct from 2
  or array_length(string_to_array(svc,scan_at),1) is distinct from 2
  or array_length(string_to_array(adm,admin_at),1) is distinct from 2
  or array_length(string_to_array(adm,queue),1) is distinct from 2 then
  raise exception 'Review Nova Family welcome and approval dispatchers';
 end if;
 -- Check pairing on the regular worker, without a test message. Never
 -- persist tokens, public keys, endpoint URLs or channel membership.
 svc:=replace(svc,start_job,$m$return jsonb_build_object('ok',found,'inspectWelcome',
   cfg.welcome_health is null or (cfg.welcome_health->>'checkedAt')::timestamptz<now()-interval '1 hour');$m$);
 svc:=replace(svc,scan_at,$m$set last_scan=now(),
   welcome_health=case when args->>'welcomeStatus' in ('ready','channel','permissions','visibility','identity','unset','endpoint','unknown')
     then jsonb_build_object('checkedAt',now(),'status',args->>'welcomeStatus') else welcome_health end,writable=$m$);
 adm:=replace(adm,admin_at,admin_at||$m$,'welcomeHealth',cfg.welcome_health$m$);
 -- Keep the existing member/config locks, revisions and one-time claim.
 svc:=replace(svc,mode_guard,$m$elsif cfg.approved_only and args->>'kind' is distinct from 'welcome' then$m$);
 execute replace(svc,welcome_guard,$m$if cfg.writable is not true or cfg.settings->'welcome' is distinct from 'true'::jsonb
    or a.protected or a.manual<>'{}'::jsonb or a.player_key is not null
    or jsonb_typeof(args->'change'->'channel') is distinct from 'string'
    or args->'change'->>'channel' !~ '^[0-9]{17,20}$' or (args->'change')-'channel'::text<>'{}'::jsonb
    or a.quit_game or not a.newcomer or a.prompted$m$);
 adm:=replace(adm,switches,$m$if cfg.approved_only and body->'guest'='true'::jsonb$m$);
 execute replace(adm,queue,$m$'allowed',true,'topic',(select review_topics->>(case when owner_access then 'owner' else team end)
   from nova_evidence_private.family_config where singleton),'pending',(select$m$);
end $patch$;

-- A submission made before the roster scan becomes reviewable when the
-- bot confirms that the account is unprotected. Also wake on resubmission.
create function nova_evidence_private.family_review_wake() returns trigger
language plpgsql set search_path='' as $$
declare topics jsonb; team text;
begin
 if tg_op='UPDATE' and old.state='pending' and not old.protected and not old.quit_game
  and old.manual='{}'::jsonb and old.interaction is not distinct from new.interaction then return null;end if;
 select review_topics into strict topics from nova_evidence_private.family_config where singleton;
 team:=nova_evidence_private.family_team(new.alliance);
 perform realtime.send('{}'::jsonb,'check',topics->>'owner',false);
 if topics ? team then perform realtime.send('{}'::jsonb,'check',topics->>team,false);end if;
 return null;
exception when others then
 -- Delivery is best effort. Never lose the private request on a broadcast error.
 raise warning 'Nova Family review wake failed (%)',sqlstate;
 return null;
end $$;
revoke all on function nova_evidence_private.family_review_wake() from public,anon,authenticated;
create trigger family_review_wake after insert or update on nova_evidence_private.family_accounts
 for each row when (new.state='pending' and not new.protected and not new.quit_game and new.manual='{}'::jsonb)
 execute function nova_evidence_private.family_review_wake();
commit;
