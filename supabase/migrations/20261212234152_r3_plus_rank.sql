begin;
-- Keep the game rank in the shared player payload. The portal designation is
-- private, keyed by player, and already drives the leadership access triggers.
create or replace function nova_evidence_private.has_r3_plus(k text, game_rank text)
returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(game_rank='R3',false) and exists(
  select from nova_evidence_private.r3_plus where player_key=k and enabled)
$$;
revoke all on function nova_evidence_private.has_r3_plus(text,text) from public,anon,authenticated;

-- All imports use the shared player record. They may still refresh names,
-- stats, photos and membership. Only an explicit rank edit clears the flag.
create or replace function nova_evidence_private.preserve_r3_plus_rank() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if nova_evidence_private.has_r3_plus(old.key,old.payload->>'allianceRank') then
  new.payload:=jsonb_set(new.payload,'{allianceRank}','"R3"');
 end if;
 return new;
end $$;
revoke all on function nova_evidence_private.preserve_r3_plus_rank() from public,anon,authenticated;
create or replace trigger nvsp_keep_r3_plus before update of payload on transfer_private.portal_records
 for each row when (old.kind='players' and new.kind='players'
  and (old.payload->>'allianceRank') is distinct from (new.payload->>'allianceRank'))
 execute function nova_evidence_private.preserve_r3_plus_rank();

-- Preserve optimistic concurrency, staff checks, and both existing audit logs.
-- A change of game rank and designation must either both save or both roll back.
do $profile$
declare src text:=pg_get_functiondef('nova_evidence_private.nova_bounty_store_before_hardsave(text,jsonb)'::regprocedure);
begin
 if strpos(src,'r3PlusRevision')>0 then return;end if;
 if strpos(src,'before_data:=p.payload;')=0 or strpos(src,'strategy_week date;')=0
   or strpos(src,'update transfer_private.portal_control set revision=next_rev')=0
   or strpos(src,$old$return result||jsonb_build_object('alliances',$old$)=0 then raise exception 'Review profile function';end if;
 src:=replace(src,'strategy_week date;','strategy_week date; want_plus boolean; plus_revision bigint; plus_result jsonb;');
 src:=replace(src,'before_data:=p.payload;',$new$before_data:=p.payload;
 if patch ? 'allianceRank' then
  want_plus:=patch->>'allianceRank'='R3+';
  select coalesce((select revision from nova_evidence_private.r3_plus where player_key=p.key),0) into plus_revision;
  if want_plus or exists(select from nova_evidence_private.r3_plus where player_key=p.key and enabled) then
   if not nova_evidence_private.is_current_nvsp(p.payload)
     or (want_plus and not nova_evidence_private.is_current_nvsp(p.payload||patch))
     or patch->>'r3PlusRevision' is distinct from plus_revision::text then
    raise exception 'Roster changed. Reopen this NvSP member before changing rank.';
   end if;
   if want_plus then
    patch:=jsonb_set(patch,'{allianceRank}','"R3"');
   else
    plus_result:=nova_evidence_private.r3_plus_store('hub-content-save',
     jsonb_build_object('staffEmail',actor,'playerKey',p.key,'enabled',false,'revision',plus_revision));
    if plus_result->>'ok' is distinct from 'true' then raise exception 'R3+ change failed';end if;
   end if;
  end if;
  patch:=patch-'r3PlusRevision';
 end if;$new$);
 src:=replace(src,'update transfer_private.portal_control set revision=next_rev',$new$if want_plus then
  plus_result:=nova_evidence_private.r3_plus_store('hub-content-save',
   jsonb_build_object('staffEmail',actor,'playerKey',p.key,'enabled',true,'revision',plus_revision));
  if plus_result->>'ok' is distinct from 'true' then raise exception 'R3+ change failed';end if;
 end if;
 update transfer_private.portal_control set revision=next_rev$new$);
 src:=replace(src,$old$return result||jsonb_build_object('alliances',$old$,$new$return result||jsonb_build_object(
  'r3Plus',nova_evidence_private.is_current_nvsp(p.payload) and nova_evidence_private.has_r3_plus(p.key,p.payload->>'allianceRank'),
  'r3PlusRevision',coalesce((select revision from nova_evidence_private.r3_plus where player_key=p.key),0),
  'alliances',$new$);
 execute src;
end $profile$;

-- Expose the designation alongside the game rank, and apply the same
-- weekend and member-queue rules on the server as in the scheduler.
do $train$
declare src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
begin
 if strpos(src,'has_r3_plus(')>0 then return;end if;
 if strpos(src,$old$'rank',p.payload->>'allianceRank'$old$)=0
  or strpos(src,$old$sl=2 and p->>'allianceRank'='R4'$old$)=0
  or strpos(src,$old$day_idx>=5 and p->>'allianceRank' is distinct from 'R4'$old$)=0
 then raise exception 'Review train eligibility';end if;
 src:=replace(src,$old$'rank',p.payload->>'allianceRank'$old$,
  $new$'rank',p.payload->>'allianceRank','r3Plus',nova_evidence_private.has_r3_plus(p.key,p.payload->>'allianceRank')$new$);
 src:=replace(src,$old$p->>'allianceRank'='R4'$old$,
  $new$(p->>'allianceRank'='R4' or nova_evidence_private.has_r3_plus(k,p->>'allianceRank'))$new$);
 src:=replace(src,$old$p->>'allianceRank' is distinct from 'R4'$old$,
  $new$(p->>'allianceRank' is distinct from 'R4' and not nova_evidence_private.has_r3_plus(k,p->>'allianceRank'))$new$);
 execute src;
end $train$;
commit;
