begin;
-- Internal principals reuse member credentials. They never become email inboxes or transfer-portal users.
create table if not exists nova_evidence_private.roster_leadership_access(
 account_id uuid primary key references nova_evidence_private.manual_accounts(account_id),
 player_key text not null unique,email text not null unique,eligible boolean not null,
 updated_at timestamptz not null default now()
);
alter table nova_evidence_private.roster_leadership_access enable row level security;
revoke all on nova_evidence_private.roster_leadership_access from public,anon,authenticated;
create or replace function nova_evidence_private.roster_leader_eligible(account uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from nova_evidence_private.manual_accounts a
 join transfer_private.portal_records p on p.kind='players' and p.key=a.player_key
 left join nova_evidence_private.r3_plus d on d.player_key=p.key
 where a.account_id=account and a.active and a.leader_email is null
 and coalesce(a.account_type,'') not in ('applicant_messenger','leadership_report')
 and nova_evidence_private.is_current_nvsp(p.payload)
 and (p.payload->>'allianceRank' in ('R4','R5') or (p.payload->>'allianceRank'='R3' and d.enabled)))
$$;
revoke all on function nova_evidence_private.roster_leader_eligible(uuid) from public,anon,authenticated;
create or replace function nova_evidence_private.sync_roster_leadership(player text) returns void
language plpgsql security definer set search_path='' as $$
declare a nova_evidence_private.manual_accounts;m nova_evidence_private.roster_leadership_access;
 eligible_ boolean;email_ text;name_ text;
begin
 if player is null then return;end if;
 perform pg_advisory_xact_lock(hashtextextended('roster-leadership:'||player,0));
 select * into a from nova_evidence_private.manual_accounts where player_key=player;
 if a.account_id is null then return;end if;
 eligible_:=nova_evidence_private.roster_leader_eligible(a.account_id);
 select * into m from nova_evidence_private.roster_leadership_access where account_id=a.account_id;
 if m.account_id is null and not eligible_ then return;end if;
 email_:=coalesce(m.email,'roster-'||a.account_id::text||'@members.join1616.invalid');
 select coalesce(payload->>'name',a.username) into name_ from transfer_private.portal_records where kind='players' and key=player;
 name_:=coalesce(name_,a.username);
 if m.account_id is null then
  insert into nova_evidence_private.roster_leadership_access(account_id,player_key,email,eligible) values(a.account_id,player,email_,eligible_);
  insert into nova_evidence_private.hub_staff(email,role,alliances,bounties,events,announcements,accounts_manage,status,updated_by)
  values(email_,'r4','["NvSP"]',true,true,true,false,'active','roster-leadership');
 elsif m.eligible is distinct from eligible_ then
  update nova_evidence_private.roster_leadership_access set eligible=eligible_,updated_at=now() where account_id=a.account_id;
  update nova_evidence_private.hub_staff set status=case when eligible_ then 'active' else 'revoked' end,updated_by='roster-leadership',updated_at=now() where email=email_;
 end if;
 insert into nova_evidence_private.admin_identities(email,display_name,player_key,updated_by)
 values(email_,name_,player,'roster-leadership') on conflict(email) do update
 set display_name=excluded.display_name,player_key=excluded.player_key,revision=nova_evidence_private.admin_identities.revision+1,updated_at=now(),updated_by='roster-leadership'
 where nova_evidence_private.admin_identities.display_name is distinct from excluded.display_name or nova_evidence_private.admin_identities.player_key is distinct from excluded.player_key;
 if m.account_id is null or m.eligible is distinct from eligible_ then
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
  values('roster-leadership','roster-leadership-sync',email_,jsonb_build_object('playerKey',player,'eligible',eligible_,'scope','NvSP Alliance Hub'));
 end if;
end $$;
revoke all on function nova_evidence_private.sync_roster_leadership(text) from public,anon,authenticated;
create or replace function nova_evidence_private.roster_leadership_changed() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='portal_records' then
  if tg_op<>'DELETE' and new.kind='players' then perform nova_evidence_private.sync_roster_leadership(new.key);end if;
  if tg_op='DELETE' and old.kind='players' then perform nova_evidence_private.sync_roster_leadership(old.key);end if;
 else
  if tg_op<>'DELETE' then perform nova_evidence_private.sync_roster_leadership(new.player_key);end if;
  if tg_op='DELETE' then perform nova_evidence_private.sync_roster_leadership(old.player_key);end if;
 end if;
 return null;
end $$;
revoke all on function nova_evidence_private.roster_leadership_changed() from public,anon,authenticated;
drop trigger if exists roster_leadership_player on transfer_private.portal_records;
create trigger roster_leadership_player after insert or update of payload or delete on transfer_private.portal_records for each row execute function nova_evidence_private.roster_leadership_changed();
drop trigger if exists roster_leadership_designation on nova_evidence_private.r3_plus;
create trigger roster_leadership_designation after insert or update of enabled or delete on nova_evidence_private.r3_plus for each row execute function nova_evidence_private.roster_leadership_changed();
drop trigger if exists roster_leadership_account on nova_evidence_private.manual_accounts;
create trigger roster_leadership_account after insert or update of active,leader_email,player_key on nova_evidence_private.manual_accounts for each row execute function nova_evidence_private.roster_leadership_changed();
-- Preserve every existing login type and its independent permissions.
do $$begin
 if to_regprocedure('nova_evidence_private.manual_identity_before_roster_access(uuid)') is null then
  alter function nova_evidence_private.manual_identity(uuid) rename to manual_identity_before_roster_access;
 end if;
end$$;
create or replace function nova_evidence_private.manual_identity(account uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare identity_ jsonb;email_ text;
begin
 identity_:=nova_evidence_private.manual_identity_before_roster_access(account);
 if identity_ is null or identity_->>'leaderEmail' is not null or identity_->>'role' in ('applicant_messenger','leadership_report') then return identity_;end if;
 if nova_evidence_private.roster_leader_eligible(account) then
  select m.email into email_ from nova_evidence_private.roster_leadership_access m join nova_evidence_private.hub_staff h on h.email=m.email
  where m.account_id=account and m.eligible and h.status='active';
 end if;
 return identity_||jsonb_build_object('leaderEmail',email_,'rosterLeadership',email_ is not null);
end$$;
revoke all on function nova_evidence_private.manual_identity(uuid),nova_evidence_private.manual_identity_before_roster_access(uuid) from public,anon,authenticated;
-- Make the owner login list accurately identify these linked member accounts.
do $$declare source text;patched text;begin
 source:=pg_get_functiondef('nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure);
 if position('roster_leadership_access' in source)=0 then
  patched:=replace(source,'''leadership'',a1.leader_email is not null',
   '''leadership'',(a1.leader_email is not null or exists(select 1 from nova_evidence_private.roster_leadership_access rl join nova_evidence_private.hub_staff hs on hs.email=rl.email where rl.account_id=a1.account_id and rl.eligible and hs.status=''active''))');
  if patched=source then raise exception 'Login list changed; inspect before applying';end if;execute patched;
 end if;
end$$;
do $$declare k text;begin
 for k in select player_key from nova_evidence_private.manual_accounts where player_key is not null loop perform nova_evidence_private.sync_roster_leadership(k);end loop;
end$$;
commit;
