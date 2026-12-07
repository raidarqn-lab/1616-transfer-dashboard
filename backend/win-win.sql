begin;
create table if not exists nova_evidence_private.win_win_pairs(
 id uuid primary key default gen_random_uuid(), engineer_key text not null, war_leader_key text not null,
 created_at timestamptz not null default now(), ended_at timestamptz, reason text, created_by text not null,
 check(engineer_key<>war_leader_key)
);
create unique index if not exists win_win_engineer_active on nova_evidence_private.win_win_pairs(engineer_key) where ended_at is null;
create unique index if not exists win_win_war_leader_active on nova_evidence_private.win_win_pairs(war_leader_key) where ended_at is null;
alter table nova_evidence_private.win_win_pairs enable row level security;
revoke all on nova_evidence_private.win_win_pairs from public,anon,authenticated;
create or replace function nova_evidence_private.win_win_eligible(p jsonb,profession text) returns boolean language sql immutable set search_path='' as $$
 select nova_evidence_private.is_current_nvsp(p) and p#>>'{memberIntake,profession}'=profession and (profession<>'Engineer' or p#>>'{memberIntake,winWinUnlocked}'='true')
$$;
create or replace function nova_evidence_private.win_win_reconcile() returns void language plpgsql security definer set search_path='' as $$
declare e record; w text;
begin
 perform pg_advisory_xact_lock(hashtext('nvsp-win-win-pairs'));
 update nova_evidence_private.win_win_pairs pair set ended_at=now(),reason='Membership, profession or skill availability changed'
 where ended_at is null and (not exists(select 1 from transfer_private.portal_records p where p.kind='players' and p.key=pair.engineer_key and nova_evidence_private.win_win_eligible(p.payload,'Engineer')) or not exists(select 1 from transfer_private.portal_records p where p.kind='players' and p.key=pair.war_leader_key and nova_evidence_private.win_win_eligible(p.payload,'War Leader')));
 for e in select p.key from transfer_private.portal_records p where p.kind='players' and nova_evidence_private.win_win_eligible(p.payload,'Engineer') and not exists(select 1 from nova_evidence_private.win_win_pairs q where q.engineer_key=p.key and q.ended_at is null)
  order by (select min(saved_at) from nova_evidence_private.member_intake_history where player_key=p.key),p.key loop
  select p.key into w from transfer_private.portal_records p where p.kind='players' and nova_evidence_private.win_win_eligible(p.payload,'War Leader') and not exists(select 1 from nova_evidence_private.win_win_pairs q where q.war_leader_key=p.key and q.ended_at is null)
   order by (select min(saved_at) from nova_evidence_private.member_intake_history where player_key=p.key),p.key limit 1;
  exit when w is null;
  insert into nova_evidence_private.win_win_pairs(engineer_key,war_leader_key,created_by) values(e.key,w,'automatic');
 end loop;
end $$;
create or replace function nova_evidence_private.win_win_on_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='DELETE' then
  if old.kind='players' then perform nova_evidence_private.win_win_reconcile();end if;
 elsif new.kind='players' and (TG_OP='INSERT' or (new.payload->'memberIntake') is distinct from (old.payload->'memberIntake') or new.payload->'alliance' is distinct from old.payload->'alliance' or new.payload->'server' is distinct from old.payload->'server' or new.payload->'deleted' is distinct from old.payload->'deleted' or new.payload->'mergedInto' is distinct from old.payload->'mergedInto' or new.payload->'status' is distinct from old.payload->'status') then perform nova_evidence_private.win_win_reconcile();end if;
 return null;
end $$;
drop trigger if exists win_win_profile_sync on transfer_private.portal_records;
create trigger win_win_profile_sync after insert or update or delete on transfer_private.portal_records for each row execute function nova_evidence_private.win_win_on_profile();
create or replace function nova_evidence_private.win_win_action(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text:=lower(args->>'staffEmail'); player text; identity jsonb; result jsonb; roster jsonb; e text:=args->>'engineerKey'; w text:=args->>'warLeaderKey';
begin
 if action in ('hub-win-win-list','hub-win-win-save') then
  if not exists(select 1 from nova_evidence_private.hub_staff where email=actor and status='active' and (role='master' or alliances ? 'NvSP')) then return '{"error":"access_denied"}';end if;
  if action='hub-win-win-save' then
   perform pg_advisory_xact_lock(hashtext('nvsp-win-win-pairs'));
   if not exists(select 1 from transfer_private.portal_records where kind='players' and key=e and nova_evidence_private.win_win_eligible(payload,'Engineer')) or not exists(select 1 from transfer_private.portal_records where kind='players' and key=w and nova_evidence_private.win_win_eligible(payload,'War Leader')) then return '{"error":"invalid_pair"}';end if;
   if (select md5(coalesce(jsonb_agg(to_jsonb(p) order by id),'[]')::text) from nova_evidence_private.win_win_pairs p where ended_at is null) is distinct from args->>'revision' then return '{"error":"record_changed"}';end if;
   if not exists(select 1 from nova_evidence_private.win_win_pairs where engineer_key=e and war_leader_key=w and ended_at is null) then
    update nova_evidence_private.win_win_pairs set ended_at=now(),reason='Leadership reassignment' where ended_at is null and (engineer_key=e or war_leader_key=w);
    insert into nova_evidence_private.win_win_pairs(engineer_key,war_leader_key,created_by) values(e,w,actor);
    perform nova_evidence_private.win_win_reconcile();
    insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail) values(actor,action,e,jsonb_build_object('warLeaderKey',w));
   end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'engineerKey',q.engineer_key,'engineerName',e1.payload->>'name','warLeaderKey',q.war_leader_key,'warLeaderName',w1.payload->>'name','pairedAt',q.created_at,'assignedBy',q.created_by) order by q.created_at),'[]') into result
  from nova_evidence_private.win_win_pairs q join transfer_private.portal_records e1 on e1.kind='players' and e1.key=q.engineer_key join transfer_private.portal_records w1 on w1.kind='players' and w1.key=q.war_leader_key where q.ended_at is null;
  select coalesce(jsonb_agg(jsonb_build_object('key',key,'name',payload->>'name','profession',payload#>>'{memberIntake,profession}','unlocked',payload#>'{memberIntake,winWinUnlocked}') order by lower(payload->>'name')),'[]') into roster from transfer_private.portal_records where kind='players' and nova_evidence_private.is_current_nvsp(payload);
  return jsonb_build_object('pairs',result,'roster',roster,'revision',(select md5(coalesce(jsonb_agg(to_jsonb(p) order by id),'[]')::text) from nova_evidence_private.win_win_pairs p where ended_at is null));
 end if;
 if action<>'member-win-win-get' then return '{"error":"invalid_action"}';end if;
 if args->>'token' ~ '^lm_[a-f0-9]{64}$' then
  identity:=public.nova_member_handoff('session',jsonb_build_object('token',args->>'token'));select player_key into player from nova_evidence_private.admin_identities where email=identity->>'leaderEmail';
 else identity:=public.nova_manual_accounts('session',jsonb_build_object('token',args->>'token'))->'user';player:=identity->>'playerRef';end if;
 if player is null or not exists(select 1 from transfer_private.portal_records where kind='players' and key=player and nova_evidence_private.is_current_nvsp(payload)) then return '{"error":"not_member"}';end if;
 select jsonb_build_object('buddyName',p.payload->>'name','role',case when q.engineer_key=player then 'Engineer' else 'War Leader' end,'pairedAt',q.created_at) into result
 from nova_evidence_private.win_win_pairs q join transfer_private.portal_records p on p.kind='players' and p.key=case when q.engineer_key=player then q.war_leader_key else q.engineer_key end where q.ended_at is null and player in(q.engineer_key,q.war_leader_key);
 return jsonb_build_object('pair',result);
end $$;
revoke all on function nova_evidence_private.win_win_eligible(jsonb,text),nova_evidence_private.win_win_reconcile(),nova_evidence_private.win_win_on_profile(),nova_evidence_private.win_win_action(text,jsonb) from public,anon,authenticated;
do $$declare definition text;begin
 definition:=pg_get_functiondef('public.nova_manual_accounts(text,jsonb)'::regprocedure);
 if position('win_win_action' in definition)=0 then execute regexp_replace(definition,'\mbegin\M',E'begin\n if action in (''hub-win-win-list'',''hub-win-win-save'',''member-win-win-get'') then return nova_evidence_private.win_win_action(action,args);end if;','i');end if;
end $$;
select nova_evidence_private.win_win_reconcile();
commit;
