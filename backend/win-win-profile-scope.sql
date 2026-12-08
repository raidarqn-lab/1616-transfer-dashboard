begin;
-- Opponent/contact imports must not recalculate NvSP pairings for every insert.
-- Keep reconciliation for NvSP arrivals, departures and eligibility changes.
create or replace function nova_evidence_private.win_win_on_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='DELETE' then
  if old.kind='players' and nova_evidence_private.is_current_nvsp(old.payload) then
   perform nova_evidence_private.win_win_reconcile();
  end if;
 elsif new.kind='players' then
  if not coalesce(nova_evidence_private.is_current_nvsp(new.payload),false)
   and not (TG_OP='UPDATE' and coalesce(nova_evidence_private.is_current_nvsp(old.payload),false)) then
   return null;
  end if;
  if TG_OP='INSERT' or (new.payload->'memberIntake') is distinct from (old.payload->'memberIntake')
   or new.payload->'alliance' is distinct from old.payload->'alliance'
   or new.payload->'server' is distinct from old.payload->'server'
   or new.payload->'deleted' is distinct from old.payload->'deleted'
   or new.payload->'mergedInto' is distinct from old.payload->'mergedInto'
   or new.payload->'status' is distinct from old.payload->'status' then
   perform nova_evidence_private.win_win_reconcile();
  end if;
 end if;
 return null;
end $$;
commit;
