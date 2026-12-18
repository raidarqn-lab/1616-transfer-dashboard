-- Only the alliance dropdown needs a directory-wide count on every profile.
-- Keep one compact entry per contributing record, in the same transaction.
-- The source of truth for saving an alliance remains portal_records.
set local lock_timeout='2s';
set local statement_timeout='25s';

create table transfer_private.profile_alliance_options (
 player_key text primary key,
 name text not null,
 normalized text not null
);
alter table transfer_private.profile_alliance_options enable row level security;
revoke all on transfer_private.profile_alliance_options from public, anon, authenticated, service_role;

create function transfer_private.sync_profile_alliance_option() returns trigger
language plpgsql security invoker set search_path='' as $$
declare label text;
begin
 if tg_op='TRUNCATE' then
  delete from transfer_private.profile_alliance_options where true;
  return null;
 end if;
 if tg_op='UPDATE' and old.kind=new.kind and old.key=new.key
  and old.payload->>'alliance' is not distinct from new.payload->>'alliance'
  and old.payload->>'deleted' is not distinct from new.payload->>'deleted' then
  return null;
 end if;
 if tg_op<>'INSERT' and old.kind='players' then
  delete from transfer_private.profile_alliance_options where player_key=old.key;
 end if;
 if tg_op<>'DELETE' and new.kind='players' and coalesce(new.payload->>'deleted','false')<>'true' then
  label:=trim(new.payload->>'alliance');
  if label<>'' then
   insert into transfer_private.profile_alliance_options(player_key,name,normalized)
   values(new.key,label,regexp_replace(lower(label),'[^[:alnum:]]','','g'));
  end if;
 end if;
 return null;
end $$;
revoke all on function transfer_private.sync_profile_alliance_option() from public, anon, authenticated, service_role;

-- Only substitute the source of the spelling counts, preserving authorization,
-- canonical spelling tie breaks, edit validation, and all other profile fields.
do $patch$
declare
 src text:=pg_get_functiondef('nova_evidence_private.nova_bounty_store_before_hardsave(text,jsonb)'::regprocedure);
 original text:=$old$select trim(payload->>'alliance') name,regexp_replace(lower(payload->>'alliance'),'[^[:alnum:]]','','g') normalized,count(*) members from transfer_private.portal_records where kind='players' and coalesce(payload->>'deleted','false')<>'true' and trim(coalesce(payload->>'alliance',''))<>'' group by 1,2$old$;
 replacement text:='select name,normalized,count(*) members from transfer_private.profile_alliance_options group by 1,2';
begin
 if array_length(string_to_array(src,original),1)<>2 then
  raise exception 'Unexpected alliance option query. Review the profile reader.';
 end if;
 execute replace(src,original,replacement);
end $patch$;

-- Creating the triggers before seeding prevents concurrent changes being lost.
create trigger profile_alliance_option_sync after insert or update or delete
 on transfer_private.portal_records for each row
 execute function transfer_private.sync_profile_alliance_option();
create trigger profile_alliance_option_reset after truncate
 on transfer_private.portal_records for each statement
 execute function transfer_private.sync_profile_alliance_option();

insert into transfer_private.profile_alliance_options(player_key,name,normalized)
select key,trim(payload->>'alliance'),regexp_replace(lower(payload->>'alliance'),'[^[:alnum:]]','','g')
 from transfer_private.portal_records where kind='players' and coalesce(payload->>'deleted','false')<>'true'
 and trim(coalesce(payload->>'alliance',''))<>'';
analyze transfer_private.profile_alliance_options;
