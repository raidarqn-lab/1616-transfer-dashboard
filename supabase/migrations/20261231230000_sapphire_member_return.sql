-- Apply after backend/member-intake.sql and the standard account type migration.
-- Rollback: restore the member_exit_revoke function from backend/member-intake.sql.
-- Retain the private evidence table for review. Never bulk-enable historical accounts.
-- Existing member_exit_revoke AFTER UPDATE OR DELETE trigger remains attached.
-- Only a departure observed with both account and link active creates evidence.
create table if not exists nova_evidence_private.sapphire_departures(
 player_key text primary key,
 account_id uuid not null references nova_evidence_private.manual_accounts(account_id) on delete cascade,
 source_uid text not null,
 disabled_version bigint not null,
 departed_at timestamptz not null default clock_timestamp()
);
alter table nova_evidence_private.sapphire_departures enable row level security;
revoke all on nova_evidence_private.sapphire_departures from public,anon,authenticated;

create or replace function nova_evidence_private.member_exit_revoke() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 was_member boolean;
 is_member boolean;
 same_player boolean;
 departure nova_evidence_private.sapphire_departures;
begin
 if old.kind<>'players' then return null;end if;
 was_member:=nova_evidence_private.is_current_nvsp(old.payload);
 is_member:=tg_op='UPDATE' and new.kind='players' and new.key=old.key
   and nova_evidence_private.is_current_nvsp(new.payload);
 -- A roster key reused for a different game identity must not inherit access.
 if was_member and is_member and (nullif(old.payload->>'sourceUid','') is null
   or old.payload->>'sourceUid'=new.payload->>'sourceUid') then return null;end if;
 if not was_member and not is_member and tg_op='UPDATE' and new.kind=old.kind and new.key=old.key
   and old.payload->>'sourceUid' is not distinct from new.payload->>'sourceUid'
   and old.payload->>'server' is not distinct from new.payload->>'server'
   and old.payload->>'deleted' is not distinct from new.payload->>'deleted'
   and old.payload->>'status' is not distinct from new.payload->>'status'
   and old.payload->>'mergedInto' is not distinct from new.payload->>'mergedInto' then return null;end if;

 same_player:=tg_op='UPDATE' and new.kind=old.kind and new.key=old.key
   and old.payload->>'sourceUid' ~ '^[1-9][0-9]*$' and new.payload->>'sourceUid'=old.payload->>'sourceUid'
   and old.payload->>'server'='1616' and new.payload->>'server'='1616'
   and coalesce(new.payload->>'deleted','false')<>'true' and coalesce(new.payload->>'status','')<>'deleted'
   and nullif(new.payload->>'mergedInto','') is null;
 if was_member then
  delete from nova_evidence_private.sapphire_departures where player_key=old.key;
  if same_player then
   insert into nova_evidence_private.sapphire_departures(player_key,account_id,source_uid,disabled_version)
    select a.player_key,a.account_id,old.payload->>'sourceUid',a.version+1
    from nova_evidence_private.manual_accounts a join nova_evidence_private.member_links l using(account_id,player_key)
    where a.player_key=old.key and a.active and l.active and a.leader_email is null and a.account_type='standard'
    for update of a,l;
  end if;
  update nova_evidence_private.member_links set active=false where player_key=old.key and active;
  update nova_evidence_private.manual_accounts set active=case when leader_email is null then false else active end,version=version+1,updated_at=now() where player_key=old.key;
  delete from nova_evidence_private.manual_sessions where account_id in(select account_id from nova_evidence_private.manual_accounts where player_key=old.key);
 elsif is_member or same_player is not true then
  delete from nova_evidence_private.sapphire_departures where player_key=old.key returning * into departure;
  if not found or not is_member or same_player is not true or departure.source_uid<>new.payload->>'sourceUid' then return null;end if;
  perform 1 from nova_evidence_private.manual_accounts a join nova_evidence_private.member_links l using(account_id,player_key)
    where a.account_id=departure.account_id and a.player_key=new.key and not a.active and not l.active
      and a.version=departure.disabled_version and a.account_type='standard' and a.leader_email is null
    for update of a,l;
  if not found then return null;end if;
  update nova_evidence_private.member_links set active=true where account_id=departure.account_id;
  update nova_evidence_private.manual_accounts set active=true,version=version+1,updated_at=now() where account_id=departure.account_id;
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
   values('sapphire-roster','member-login-restored',departure.account_id::text,
    jsonb_build_object('playerKey',new.key,'departedAt',departure.departed_at));
 end if;
 return null;
end $$;
revoke all on function nova_evidence_private.member_exit_revoke() from public,anon,authenticated;
