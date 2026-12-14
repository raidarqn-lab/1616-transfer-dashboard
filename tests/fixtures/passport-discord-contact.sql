-- Fixture from nova-sapphire 20261214040728, the member-owned contact API.
-- Store self-reported contact details outside public rosters and stat history.
create table if not exists nova_evidence_private.passport_discord (
 player_key text primary key,
 username text check (username ~ '^[a-z0-9_.]{2,32}$' and position('..' in username)=0),
 revision bigint not null default 1,
 updated_at timestamptz not null default now()
);
alter table nova_evidence_private.passport_discord enable row level security;
revoke all on nova_evidence_private.passport_discord from public,anon,authenticated;

create or replace function nova_evidence_private.passport_discord_info(k text)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('username',d.username,'asked',d.player_key is not null,'revision',coalesce(d.revision,0))
 from (select 1) singleton left join nova_evidence_private.passport_discord d on d.player_key=k
$$;
revoke all on function nova_evidence_private.passport_discord_info(text) from public,anon,authenticated;

create or replace function nova_evidence_private.save_passport_discord(k text, change jsonb, expected bigint)
returns jsonb language plpgsql set search_path='' as $$
declare handle text; saved bigint;
begin
 if jsonb_typeof(change) is distinct from 'object' or change-'discordUsername'<>'{}'::jsonb
    or jsonb_typeof(change->'discordUsername') is distinct from 'string' then
  return '{"error":"invalid_details"}';
 end if;
 handle:=nullif(lower(regexp_replace(trim(change->>'discordUsername'),'^@','')),'');
 if handle is not null and (handle !~ '^[a-z0-9_.]{2,32}$' or position('..' in handle)>0) then
  return '{"error":"invalid_details"}';
 end if;
 if expected=0 then
  insert into nova_evidence_private.passport_discord(player_key,username)
   values(k,handle) on conflict do nothing returning revision into saved;
 else
  update nova_evidence_private.passport_discord set username=handle,revision=revision+1,updated_at=now()
   where player_key=k and revision=expected returning revision into saved;
 end if;
 if saved is null then return '{"error":"record_changed"}';end if;
 return jsonb_build_object('ok',true,'discord',nova_evidence_private.passport_discord_info(k));
end $$;
revoke all on function nova_evidence_private.save_passport_discord(text,jsonb,bigint) from public,anon,authenticated;
