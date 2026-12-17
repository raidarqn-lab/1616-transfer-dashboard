-- Only the existing service-only auth RPC can register or renew a device.
-- The private signing key remains in the user's browser. Normal session
-- lifetime and the owner/staff checks on every workspace request are unchanged.
begin;
create table nova_evidence_private.portal_devices(
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references nova_evidence_private.manual_accounts(account_id) on delete cascade,
 version bigint not null,
 public_key text not null check(public_key ~ '^04[0-9a-f]{128}$'),
 expires_at timestamptz not null default now()+interval '30 days'
);
create index portal_devices_account on nova_evidence_private.portal_devices(account_id);
create table nova_evidence_private.portal_challenges(
 nonce text primary key default encode(extensions.gen_random_bytes(32),'hex'),
 device_id uuid not null references nova_evidence_private.portal_devices(id) on delete cascade,
 expires_at timestamptz not null default now()+interval '2 minutes'
);
create index portal_challenges_device on nova_evidence_private.portal_challenges(device_id);
alter table nova_evidence_private.portal_devices enable row level security;
alter table nova_evidence_private.portal_challenges enable row level security;
revoke all on nova_evidence_private.portal_devices,nova_evidence_private.portal_challenges from public,anon,authenticated;
alter table nova_evidence_private.manual_sessions add column device_id uuid
 references nova_evidence_private.portal_devices(id) on delete cascade;
create index manual_sessions_device on nova_evidence_private.manual_sessions(device_id) where device_id is not null;

create function nova_evidence_private.forget_portal_devices() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not new.active or new.version is distinct from old.version or new.password_hash is distinct from old.password_hash then
  delete from nova_evidence_private.portal_devices where account_id=old.account_id;
 end if;
 return new;
end $$;
revoke all on function nova_evidence_private.forget_portal_devices() from public,anon,authenticated;
create trigger manual_account_forget_devices after update of active,version,password_hash on nova_evidence_private.manual_accounts
 for each row execute function nova_evidence_private.forget_portal_devices();

do $patch$
declare
 src text:=pg_get_functiondef('public.nova_manual_accounts(text,jsonb)'::regprocedure);
 decl text:=$m$declare a nova_evidence_private.manual_accounts;$m$;
 finish text:=$m$elsif action='login-finish' then$m$;
 issue text:=$m$insert into nova_evidence_private.manual_sessions values(encode(extensions.digest(raw,'sha256'),'hex'),a.account_id,a.version,expiry);$m$;
 logout text:=$m$if action='logout' then delete from nova_evidence_private.manual_sessions where hash=k;$m$;
begin
 if array_length(string_to_array(src,decl),1)<>2 or array_length(string_to_array(src,finish),1)<>2
   or array_length(string_to_array(src,issue),1)<>2 or array_length(string_to_array(src,logout),1)<>2
   or has_function_privilege('anon','public.nova_manual_accounts(text,jsonb)','execute')
   or has_function_privilege('authenticated','public.nova_manual_accounts(text,jsonb)','execute')
   then raise exception 'Review portal authentication dispatcher';end if;
 src:=replace(src,decl,decl||' remembered nova_evidence_private.portal_devices;');
 src:=replace(src,finish,$m$elsif action in ('device-start','device-resume') then
  delete from nova_evidence_private.portal_challenges where expires_at<=now();
  select * into remembered from nova_evidence_private.portal_devices
   where id=(args->>'deviceId')::uuid and expires_at>now();
  if not found then return '{"error":"invalid_session"}';end if;
  select * into a from nova_evidence_private.manual_accounts
   where account_id=remembered.account_id and version=remembered.version and active for share;
  if not found then return '{"error":"invalid_session"}';end if;
  identity:=nova_evidence_private.manual_identity(a.account_id);
  if nullif(identity->>'leaderEmail','') is null then return '{"error":"invalid_session"}';end if;
  perform 1 from nova_evidence_private.portal_devices where id=remembered.id for update;
  if not found then return '{"error":"invalid_session"}';end if;
  if action='device-start' then
   if (select count(*) from nova_evidence_private.portal_challenges where device_id=remembered.id)>=20
    then return '{"error":"try_later"}';end if;
   insert into nova_evidence_private.portal_challenges(device_id) values(remembered.id) returning nonce into raw;
   return jsonb_build_object('nonce',raw);
  end if;
  -- The Edge Function verifies the signature before forwarding the exact
  -- public key and nonce. Consume that challenge atomically for this device.
  delete from nova_evidence_private.portal_challenges where device_id=remembered.id and nonce=args->>'nonce'
    and remembered.public_key=args->>'deviceKey' and expires_at>now();
  if not found then return '{"error":"invalid_session"}';end if;
  delete from nova_evidence_private.manual_sessions where expires_at<now();
  raw:=encode(extensions.gen_random_bytes(32),'hex');
  expiry:=least(now()+interval '8 hours',remembered.expires_at);
  insert into nova_evidence_private.manual_sessions(hash,account_id,version,expires_at,device_id)
   values(encode(extensions.digest(raw,'sha256'),'hex'),a.account_id,a.version,expiry,remembered.id);
  return jsonb_build_object('token',raw,'expiresAt',expiry,'user',identity,
   'deviceId',remembered.id,'deviceExpiresAt',remembered.expires_at);
 $m$||finish);
 src:=replace(src,issue,$m$delete from nova_evidence_private.portal_devices where expires_at<=now();
  if args->>'deviceKey' ~ '^04[0-9a-f]{128}$' and nullif(identity->>'leaderEmail','') is not null then
   insert into nova_evidence_private.portal_devices(account_id,version,public_key)
    values(a.account_id,a.version,args->>'deviceKey') returning * into remembered;
  end if;
  insert into nova_evidence_private.manual_sessions(hash,account_id,version,expires_at,device_id)
   values(encode(extensions.digest(raw,'sha256'),'hex'),a.account_id,a.version,expiry,remembered.id);
  if remembered.id is not null then
   return jsonb_build_object('token',raw,'expiresAt',expiry,'user',identity,
    'deviceId',remembered.id,'deviceExpiresAt',remembered.expires_at);
  end if;$m$);
 execute replace(src,logout,$m$if action='logout' then
   delete from nova_evidence_private.portal_devices where id=(select device_id from nova_evidence_private.manual_sessions where hash=k);
   delete from nova_evidence_private.manual_sessions where hash=k;$m$);
end $patch$;
commit;
