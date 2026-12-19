-- History is independent of portal edits, profile truncation and season rollovers.
-- No network work inside a player transaction. See deployment/player-photos.md.
begin;
set local lock_timeout='3s';
create schema nova_photos_private;
revoke all on schema nova_photos_private from public,anon,authenticated;
grant usage on schema nova_photos_private to service_role;

create table nova_photos_private.assets (
 id uuid primary key default gen_random_uuid(),
 uid text not null check(uid ~ '^[0-9]{1,32}$'),
 url text not null check(length(url)<=2048 and url ~ '^https://lastwar-cdn[.]akamaized[.]net/[a-zA-Z0-9/_.?=%&+-]+$'),
 created_at timestamptz not null default now(),
 tries integer not null default 0, due timestamptz default now(),
 archived_at timestamptz, failure text,
 unique(uid,url), unique(uid,id)
);
create index photo_queue on nova_photos_private.assets(due,created_at) where due is not null;
create table nova_photos_private.timeline (
 id bigint generated always as identity primary key,
 player_key text not null, uid text not null, slot smallint not null default 1 check(slot between 1 and 4),
 asset uuid not null, recorded_at timestamptz, replaced_at timestamptz, current_photo boolean not null,
 check(not current_photo or replaced_at is null),
 name text, alliance text, server text,
 foreign key(uid,asset) references nova_photos_private.assets(uid,id)
);
create index photo_history on nova_photos_private.timeline(player_key,uid,id desc);
create index photo_asset_links on nova_photos_private.timeline(uid,asset);
create unique index photo_open on nova_photos_private.timeline(player_key,uid,slot) where current_photo;
alter table nova_photos_private.assets enable row level security;
alter table nova_photos_private.timeline enable row level security;
revoke all on all tables in schema nova_photos_private from public,anon,authenticated,service_role;
grant select,insert,update on all tables in schema nova_photos_private to service_role;
grant usage on all sequences in schema nova_photos_private to service_role;

create function nova_photos_private.game_url(p jsonb) returns text
language sql immutable set search_path='' as $$
 select case when p->>'photoSource' is distinct from 'manual'
  and length(p->>'avatarUrl')<=2048 and p->>'avatarUrl' ~ '^https://lastwar-cdn[.]akamaized[.]net/[a-zA-Z0-9/_.?=%&+-]+$'
  then p->>'avatarUrl' end
$$;
create function nova_photos_private.stamp(v text) returns timestamptz
language plpgsql stable set search_path='' as $$
begin
 if v ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' then return v::timestamptz; end if;
 return null;
exception when invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value then return null;
end $$;

-- A -> B -> A keeps all three periods and reuses the same immutable copy of A.
create function nova_photos_private.observe(k text,u text,p jsonb,seen timestamptz,ended timestamptz,live boolean default false,slot_ smallint default 1)
returns void language plpgsql set search_path='' as $$
declare src text:=nova_photos_private.game_url(p); a uuid;
begin
 if src is null or u is null or u !~ '^[0-9]{1,32}$' then return; end if;
 insert into nova_photos_private.assets(uid,url) values(u,src)
 on conflict(uid,url) do nothing returning id into a;
 if a is null then select id into strict a from nova_photos_private.assets where uid=u and url=src; end if;
 insert into nova_photos_private.timeline(player_key,uid,slot,asset,recorded_at,replaced_at,current_photo,name,alliance,server)
 values(k,u,slot_,a,seen,ended,live,left(nullif(p->>'name',''),300),left(nullif(p->>'alliance',''),120),left(nullif(p->>'server',''),10));
end $$;

-- Import known before/after pairs in chronological order. A replacement date is
-- not a first-seen date. Never fill missing prior identity fields from today.
create function nova_photos_private.seed(k text,p jsonb,first_seen timestamptz default null) returns void
language plpgsql set search_path='' as $$
declare u text:=p->>'sourceUid'; e jsonb; older jsonb; newer jsonb;
 prior jsonb; started timestamptz; changed timestamptz; boundary bigint;
begin
 if u is null or u !~ '^[0-9]{1,32}$' or p->>'deleted'='true' or nullif(p->>'mergedInto','') is not null
   or exists(select from nova_photos_private.timeline where player_key=k) then return; end if;
 if jsonb_typeof(p->'history')='array' then
  -- Do not cross a recorded switch to a different game UID.
  select min(n) into boundary from jsonb_array_elements(p->'history') with ordinality h(v,n)
   where nullif(v#>>'{previousValues,sourceUid}','') is not null and v#>>'{previousValues,sourceUid}'<>u;
  for e in select v from jsonb_array_elements(p->'history') with ordinality h(v,n)
   where (boundary is null or n<boundary) and v->>'source' in ('LWServers','LW Toolkit','LWServers roster import','LWToolkit directory refresh')
    and (v->'previousValues' ? 'avatarUrl' or v->'updatedValues' ? 'avatarUrl')
   order by n desc loop
   older:=e->'previousValues'; newer:=e->'updatedValues'; changed:=nova_photos_private.stamp(e->>'when');
   if nullif(newer->>'sourceUid','') is not null and newer->>'sourceUid'<>u then continue;end if;
   if nova_photos_private.game_url(older) is not distinct from nova_photos_private.game_url(newer) then continue; end if;
   if nova_photos_private.game_url(prior)=nova_photos_private.game_url(older) then
    perform nova_photos_private.observe(k,u,prior,started,changed);
   else
    -- Keep the intervening photo even when the next entry has no matching
    -- before value. Its replacement time is unknown.
    perform nova_photos_private.observe(k,u,prior,started,null);
    perform nova_photos_private.observe(k,u,older,null,changed);
   end if;
   prior:=newer; started:=changed;
  end loop;
 end if;
 if nova_photos_private.game_url(prior) is distinct from nova_photos_private.game_url(p) then
  perform nova_photos_private.observe(k,u,prior,started,null);
  started:=null;
 end if;
 perform nova_photos_private.observe(k,u,p,coalesce(started,nova_photos_private.stamp(p#>>'{fieldSources,avatarUrl,observedAt}'),first_seen),null,true);
end $$;

create function nova_photos_private.capture() returns trigger language plpgsql set search_path='' as $$
declare stamp_ timestamptz:=clock_timestamp(); before_ jsonb; u text:=new.payload->>'sourceUid';
begin
 if tg_op='UPDATE' then
  before_:=old.payload;
  if old.kind='players' then
   perform nova_photos_private.seed(old.key,before_);
   update nova_photos_private.timeline set
    replaced_at=case when new.payload->>'avatarUrl' is distinct from before_->>'avatarUrl'
      and before_->>'sourceUid'=u then stamp_ end,current_photo=false
    where player_key=old.key and uid=before_->>'sourceUid' and slot=1 and current_photo;
  end if;
 end if;
 if new.payload->>'deleted'='true' or nullif(new.payload->>'mergedInto','') is not null then return new;end if;
 -- A UID repair can carry forward the old account's picture. Wait for
 -- a new photo observation for that UID before displaying anything.
 if tg_op='UPDATE' and before_->>'sourceUid' is distinct from u
   and before_->>'avatarUrl' is not distinct from new.payload->>'avatarUrl' then return new;end if;
 if tg_op='INSERT' or before_->>'deleted'='true' then
  perform nova_photos_private.seed(new.key,new.payload,stamp_);
  if exists(select from nova_photos_private.timeline where player_key=new.key and uid=u and slot=1 and current_photo) then return new;end if;
 end if;
 perform nova_photos_private.observe(new.key,u,new.payload,stamp_,null,true);
 return new;
end $$;
create trigger photo_insert after insert on transfer_private.portal_records
 for each row when(new.kind='players') execute function nova_photos_private.capture();
create trigger photo_update after update of payload on transfer_private.portal_records
 for each row when(new.kind='players' and (
   (old.payload->>'avatarUrl') is distinct from (new.payload->>'avatarUrl')
   or (old.payload->>'sourceUid') is distinct from (new.payload->>'sourceUid')
   or coalesce(old.payload->>'deleted'='true',false) is distinct from coalesce(new.payload->>'deleted'='true',false)
   or coalesce(old.payload->>'photoSource'='manual',false) is distinct from coalesce(new.payload->>'photoSource'='manual',false)
   or nullif(old.payload->>'mergedInto','') is distinct from nullif(new.payload->>'mergedInto','')))
 execute function nova_photos_private.capture();

-- Operator-only, keyset-paged bootstrap. Lock individual source records to
-- serialize the seed with any concurrent refresh. Run outside the DDL transaction.
create function nova_photos_private.backfill(after_key text default '', batch_size int default 250)
returns text language plpgsql set search_path='' as $$
declare p record; last_key text;
begin
 for p in select key,payload from transfer_private.portal_records where kind='players' and key>after_key
   order by key limit greatest(1,least(batch_size,500)) for update loop
  perform nova_photos_private.seed(p.key,p.payload);
  last_key:=p.key;
 end loop;
 return last_key;
end $$;

-- Limited service-only API for the archive worker. A lease survives worker crashes.
-- Authenticate scheduled work with a single-use ticket, never a shared service key.
create table nova_photos_private.tickets (
 ticket uuid primary key default gen_random_uuid(), expires timestamptz not null default now()+interval '90 seconds'
);
alter table nova_photos_private.tickets enable row level security;
revoke all on nova_photos_private.tickets from public,anon,authenticated,service_role;
grant select,delete on nova_photos_private.tickets to service_role;

create function nova_photos_private.dispatch(endpoint text) returns bigint
language plpgsql security invoker set search_path='' as $$
declare t uuid;
begin
 if endpoint !~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/player-photos$' then raise exception 'Invalid photo endpoint';end if;
 delete from nova_photos_private.tickets where expires<=now();
 if not exists(select from nova_photos_private.assets where due<=now()) then return null; end if;
 insert into nova_photos_private.tickets default values returning ticket into t;
 return net.http_post(url:=endpoint,headers:=jsonb_build_object('Content-Type','application/json','x-photo-worker',t::text),
  body:='{}'::jsonb,timeout_milliseconds:=120000);
end $$;

create function public.nova_photo_claim(worker_ticket uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare batch jsonb;
begin
 delete from nova_photos_private.tickets where ticket=worker_ticket and expires>now();
 if not found then return null;end if;
 with jobs as (select id from nova_photos_private.assets where due<=now()
  order by due,created_at limit 12 for update skip locked),
 claimed as (update nova_photos_private.assets a set due=now()+interval '5 minutes',tries=tries+1
  from jobs j where a.id=j.id returning a.id,a.url,a.tries)
 select coalesce(jsonb_agg(to_jsonb(c)),'[]'::jsonb) into batch from claimed c;
 return batch;
end $$;
create function public.nova_photo_finish(job uuid,attempt integer,problem text)
returns void language sql security invoker set search_path='' as $$
 update nova_photos_private.assets set
  archived_at=case when problem is null then now() end, failure=left(problem,40),
  due=case when problem is not null and tries<5 then now()+interval '5 minutes'*power(3,tries-1) end
 where id=job and tries=attempt and archived_at is null
$$;
revoke all on function public.nova_photo_claim(uuid), public.nova_photo_finish(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.nova_photo_claim(uuid), public.nova_photo_finish(uuid,integer,text) to service_role;

-- The existing profile dispatcher has already verified the caller and player.
-- Re-check leadership here. No photos are attached to list, member or edit APIs.
create function nova_photos_private.history(actor text,k text) returns jsonb
language plpgsql stable set search_path='' as $$
declare u text; rows_ jsonb;
begin
 if not exists(select from nova_evidence_private.hub_staff h where h.email=lower(actor)
  and h.status='active' and h.role in ('master','alliance_admin','r4')) then return '{}'::jsonb; end if;
 select payload->>'sourceUid' into u from transfer_private.portal_records where kind='players'
  and key=k and (payload->>'sourceUid') ~ '^[0-9]{1,32}$' and coalesce(payload->>'deleted','false')<>'true'
  and nullif(payload->>'mergedInto','') is null;
 if u is null then return '{}'::jsonb; end if;
 select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'url',a.url,'asset',case when a.archived_at is not null then a.id end,'slot',t.slot,
   'current',t.current_photo,'recorded',t.recorded_at,'replaced',t.replaced_at,
   'name',t.name,'alliance',t.alliance,'server',t.server))
   order by (t.current_photo) desc,t.id desc),'[]'::jsonb) into rows_
 from nova_photos_private.timeline t join nova_photos_private.assets a on (a.uid,a.id)=(t.uid,t.asset)
 where t.player_key=k and t.uid=u;
 return jsonb_build_object('key',k,'photoHistory',rows_);
end $$;
revoke all on all functions in schema nova_photos_private from public,anon,authenticated,service_role;
grant execute on function nova_photos_private.seed(text,jsonb,timestamptz),nova_photos_private.observe(text,text,jsonb,timestamptz,timestamptz,boolean,smallint),
 nova_photos_private.game_url(jsonb),nova_photos_private.stamp(text) to service_role;

do $migration$
declare src text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 marker text:=E' return result;\n'; pos integer;
begin
 if position('full_profile_directory_rank_v1' in src)=0 or src !~ E' return result;\n[[:space:]]*end [\\$]function[\\$]'
 or has_function_privilege('anon','public.nova_bounty_store(text,jsonb)','execute')
 or has_function_privilege('authenticated','public.nova_bounty_store(text,jsonb)','execute') then
  raise exception 'Review current profile dispatcher and permissions';
 end if;
 pos:=length(src)-strpos(reverse(src),reverse(marker))-length(marker)+2;
 execute overlay(src placing $change$
 if action='profile' and args->'photoHistoryOnly'='true'::jsonb
   and nullif(args->>'profileOperation','') is null and nullif(args->>'hrOperation','') is null
   and jsonb_typeof(result->'details')='object' and not (result ? 'error')
   and result->>'ok' is distinct from 'false' and result->>'key'=args->>'playerKey' then
  return nova_photos_private.history(args->>'staffEmail',result->>'key');
 end if;
$change$ from pos for 0);
end $migration$;
commit;
