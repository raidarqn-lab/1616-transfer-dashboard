-- Upload inbox for external tools (e.g. a desktop tracker): personal upload keys, uploads wait for review.
-- Nothing is applied automatically. The planner shows pending uploads; a reviewer checks them and saves the result.
-- Storage: two private tables. Access: one public upload function (the personal key is the credential) and
-- one hub function for the signed-in planner (kind 'nvsp-inbox').
begin;

create table if not exists nova_evidence_private.data_upload_keys (
 id uuid primary key default gen_random_uuid(),
 staff_email text not null,
 label text not null check (char_length(label) between 1 and 60),
 key_hash text not null unique,
 key_hint text not null,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 last_used_at timestamptz
);
alter table nova_evidence_private.data_upload_keys enable row level security;
revoke all on nova_evidence_private.data_upload_keys from public,anon,authenticated;

create table if not exists nova_evidence_private.data_inbox (
 id uuid primary key default gen_random_uuid(),
 alliance text not null default 'NvSP' check (alliance='NvSP'),
 kind text not null check (kind ~ '^[a-z0-9_]{1,40}$'),
 source text not null default '' check (char_length(source)<=80),
 key_id uuid references nova_evidence_private.data_upload_keys(id),
 uploaded_by text not null,
 uploaded_at timestamptz not null default now(),
 game_date date,
 team text check (team in ('A','B')),
 payload jsonb not null,
 payload_hash text not null,
 state text not null default 'pending' check (state in ('pending','applied','dismissed')),
 handled_by text,
 handled_at timestamptz,
 target jsonb,
 unique (alliance,payload_hash)
);
create index if not exists data_inbox_pending on nova_evidence_private.data_inbox(alliance,state,uploaded_at desc);
alter table nova_evidence_private.data_inbox enable row level security;
revoke all on nova_evidence_private.data_inbox from public,anon,authenticated;

-- Tool upload. items = [{ "tool": "NOVA Tracker 0.6.0", "payload": { "mode": ..., "context": ..., "records": [...] } }, ...]
-- (a bare payload object per item is accepted too). Exact duplicates are skipped. Returns counts only.
create or replace function public.data_inbox_upload(upload_key text, items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 k nova_evidence_private.data_upload_keys;
 item jsonb; payload jsonb; ctx jsonb; kind_ text; tool text; gd date; tm text;
 i integer:=0; accepted integer:=0; duplicates integer:=0; rejected jsonb:='[]'; recent integer;
begin
 if upload_key is null or upload_key !~ '^nvsp_[0-9a-f]{64}$' then raise exception 'Invalid upload key';end if;
 select * into k from nova_evidence_private.data_upload_keys
  where key_hash=encode(sha256(convert_to(upload_key,'UTF8')),'hex') for update;
 if k.id is null or k.revoked_at is not null or k.expires_at<now() then raise exception 'Invalid upload key';end if;
 -- The key only works while its owner still has event rights for NvSP.
 perform 1 from nova_evidence_private.hub_staff
  where email=k.staff_email and status='active' and (role='master' or alliances ? 'NvSP') and coalesce(events,false);
 if not found then raise exception 'Invalid upload key';end if;
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 20
    or octet_length(items::text)>4000000 then raise exception 'Send 1 to 20 items, at most 4 MB';end if;
 select count(*) into recent from nova_evidence_private.data_inbox where key_id=k.id and uploaded_at>now()-interval '1 day';
 if recent+jsonb_array_length(items)>300 then raise exception 'Daily upload limit reached';end if;

 for item in select value from jsonb_array_elements(items) loop
  i:=i+1;
  payload:=case when jsonb_typeof(item->'payload')='object' then item->'payload' else item end;
  kind_:=payload->>'mode';
  if jsonb_typeof(payload) is distinct from 'object' or kind_ is null or kind_ !~ '^[a-z0-9_]{1,40}$'
     or jsonb_typeof(payload->'records') is distinct from 'array' or jsonb_array_length(payload->'records')>600
     or octet_length(payload::text)>1000000 then
   rejected:=rejected||jsonb_build_object('index',i,'reason','format');continue;
  end if;
  -- Data minimisation: the recipient account of a mail is not needed.
  payload:=payload #- '{context,to_user}';
  ctx:=case when jsonb_typeof(payload->'context')='object' then payload->'context' else '{}' end;
  tool:=left(coalesce(nullif(trim(item->>'tool'),''),nullif(trim(payload->>'source'),''),''),80);
  tm:=case when upper(ctx->>'team') in ('A','B') then upper(ctx->>'team') end;
  -- Game date in server time (UTC-2); a result mail arrives after the battle, so one more hour back.
  begin
   gd:=case
    when ctx->>'battle_date' ~ '^\d{4}-\d{2}-\d{2}$' then (ctx->>'battle_date')::date
    when payload->>'exported_at' ~ '^\d{4}-\d{2}-\d{2}T' then (((payload->>'exported_at')::timestamptz at time zone 'UTC')-interval '3 hours')::date
   end;
  exception when others then gd:=null;
  end;
  insert into nova_evidence_private.data_inbox(kind,source,key_id,uploaded_by,game_date,team,payload,payload_hash)
   values(kind_,tool,k.id,k.staff_email,gd,tm,payload,encode(sha256(convert_to(payload::text,'UTF8')),'hex'))
   on conflict (alliance,payload_hash) do nothing;
  if found then accepted:=accepted+1;else duplicates:=duplicates+1;end if;
 end loop;
 update nova_evidence_private.data_upload_keys set last_used_at=now() where id=k.id;
 return jsonb_build_object('accepted',accepted,'duplicates',duplicates,'rejected',rejected);
end $$;
revoke all on function public.data_inbox_upload(text,jsonb) from public;
grant execute on function public.data_inbox_upload(text,jsonb) to anon,authenticated;

-- Planner side (through the hub, kind 'nvsp-inbox'). Read: inbox, keys. Write (event right): inbox-mark, key-create, key-revoke.
create or replace function nova_evidence_private.pvp_inbox(action text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail');
 staff nova_evidence_private.hub_staff;
 op text:=args->>'operation';
 raw text; n integer; days integer;
begin
 select * into staff from nova_evidence_private.hub_staff
  where email=actor and status='active' and (role='master' or alliances ? 'NvSP');
 if not found then raise exception 'Access denied';end if;

 if action='hub-content-list' then
  if op='inbox' then
   -- Only staff with event rights see raw uploads (they contain player lists).
   if not coalesce(staff.events,false) then return jsonb_build_object('items','[]'::jsonb);end if;
   return jsonb_build_object('items',coalesce((
    select jsonb_agg(jsonb_build_object('id',d.id,'kind',d.kind,'source',d.source,
      'uploadedBy',coalesce(nova_evidence_private.admin_name(d.uploaded_by),'Staff'),'uploadedAt',d.uploaded_at,
      'gameDate',d.game_date,'team',d.team,'payload',d.payload) order by d.uploaded_at desc)
    from nova_evidence_private.data_inbox d
    where d.alliance='NvSP' and d.state='pending' and d.kind in ('desert_storm_rank','canyon_storm_rank')
   ),'[]'::jsonb));
  end if;
  if op='keys' then
   return jsonb_build_object('keys',coalesce((
    select jsonb_agg(jsonb_build_object('id',x.id,'label',x.label,'hint',x.key_hint,
      'owner',coalesce(nova_evidence_private.admin_name(x.staff_email),'Staff'),'mine',x.staff_email=actor,
      'createdAt',x.created_at,'expiresAt',x.expires_at,'revokedAt',x.revoked_at,'lastUsedAt',x.last_used_at) order by x.created_at desc)
    from nova_evidence_private.data_upload_keys x
    where (x.staff_email=actor or staff.role='master') and x.created_at>now()-interval '400 days'
   ),'[]'::jsonb));
  end if;
  raise exception 'Unknown operation';
 end if;

 if action<>'hub-content-save' or not coalesce(staff.events,false) then raise exception 'Access denied';end if;
 if op='inbox-mark' then
  if args->>'state' not in ('applied','dismissed') or args->>'id' !~ '^[0-9a-f-]{36}$' then raise exception 'Invalid change';end if;
  update nova_evidence_private.data_inbox set state=args->>'state',handled_by=actor,handled_at=now(),
   target=case when jsonb_typeof(args->'target')='object' and octet_length((args->'target')::text)<500 then args->'target' end
   where id=(args->>'id')::uuid and alliance='NvSP' and state='pending';
  get diagnostics n=row_count;
  return jsonb_build_object('ok',n=1);
 end if;
 if op='key-create' then
  if (select count(*) from nova_evidence_private.data_upload_keys
      where staff_email=actor and revoked_at is null and expires_at>now())>=5 then raise exception 'At most 5 active upload keys';end if;
  days:=least(greatest(coalesce(nullif(args->>'days','')::integer,90),1),365);
  raw:='nvsp_'||replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  insert into nova_evidence_private.data_upload_keys(staff_email,label,key_hash,key_hint,expires_at)
   values(actor,coalesce(nullif(left(trim(args->>'label'),60),''),'Tool'),encode(sha256(convert_to(raw,'UTF8')),'hex'),right(raw,4),now()+make_interval(days=>days));
  -- The full key is returned once and never stored.
  return jsonb_build_object('key',raw,'expiresAt',now()+make_interval(days=>days));
 end if;
 if op='key-revoke' then
  if args->>'id' !~ '^[0-9a-f-]{36}$' then raise exception 'Invalid change';end if;
  update nova_evidence_private.data_upload_keys set revoked_at=now()
   where id=(args->>'id')::uuid and revoked_at is null and (staff_email=actor or staff.role='master');
  get diagnostics n=row_count;
  return jsonb_build_object('ok',n=1);
 end if;
 raise exception 'Unknown operation';
end $$;
revoke all on function nova_evidence_private.pvp_inbox(text,jsonb) from public,anon,authenticated;

-- Hook into the hub dispatcher, same pattern as 'nvsp-draft'.
do $dispatch$
declare source text; updated text;
begin
 source:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('nvsp-inbox' in source)=0 then
  updated:=regexp_replace(source,'\mbegin\M',E'begin\nif action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''nvsp-inbox'' then return nova_evidence_private.pvp_inbox(action,args);end if;','i');
  if updated=source then raise exception 'Hub dispatch changed';end if;execute updated;
 end if;
end $dispatch$;

commit;
