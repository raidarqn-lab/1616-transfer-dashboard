-- Completed mail 60306. Engine then cars 1 to 4, six original slots each.
-- Slot = [item ID, original, robbed, retained]. No mailbox or player data.
begin;
select pg_advisory_xact_lock(1616,2727);
create table if not exists nova_evidence_private.train_cargo (
 train_id text primary key references nova_evidence_private.passenger_trips(train_id),
 paid boolean not null, robberies integer not null check(robberies>=0),
 cars jsonb not null check(jsonb_array_length(cars)=5)
);
alter table nova_evidence_private.train_cargo enable row level security;
revoke all on nova_evidence_private.train_cargo from public,anon,authenticated;

create or replace function nova_evidence_private.import_train_cargo(batch jsonb)
returns integer language plpgsql security invoker set search_path='' as $cargo$
declare
 rec jsonb; trip nova_evidence_private.train_cargo%rowtype;
 fingerprint text; saved integer:=0;
begin
 perform pg_advisory_xact_lock(1616,2727);
 for rec in select value from jsonb_array_elements(batch) loop
  trip:=row(rec->>'id',(rec->>'paid')::boolean,(rec->>'robberies')::int,rec->'cars');
  select encode(sha256(convert_to(concat_ws('|',t.train_id,
    (extract(epoch from t.sent_at)*1000)::bigint,t.owner_uid,coalesce(t.vip_uid,''),
    coalesce((select string_agg(r.player_uid||':'||r.carriage,',' order by (r.player_uid||':'||r.carriage) collate "C")
       from nova_evidence_private.passenger_rides r where r.train_id=t.train_id),'')),'UTF8')),'hex')
    into fingerprint from nova_evidence_private.passenger_trips t where t.train_id=trip.train_id;
  if fingerprint is null or fingerprint is distinct from rec->>'manifest' then
   raise exception 'Train manifest mismatch';
  end if;
  if jsonb_typeof(rec->'paid') is distinct from 'boolean'
    or jsonb_typeof(rec->'robberies') is distinct from 'number'
    or exists(select from jsonb_array_elements(trip.cars) c where jsonb_array_length(c)<>6)
    or exists(select from jsonb_array_elements(trip.cars) c,jsonb_array_elements(c) s
      where jsonb_array_length(s)<>4
       or exists(select from jsonb_array_elements(s) v where jsonb_typeof(v)<>'number' or v::text !~ '^[0-9]{1,9}$')
       or (s->>0)::int<=0 or (s->>1)::int<=0 or (s->>1)::int<>(s->>2)::int+(s->>3)::int)
    or (trip.robberies>0) is distinct from exists(select from jsonb_array_elements(trip.cars) c,
       jsonb_array_elements(c) s where (s->>2)::int>0)
  then raise exception 'Invalid train cargo'; end if;
  insert into nova_evidence_private.train_cargo select (trip).* on conflict(train_id) do nothing;
  if found then saved:=saved+1;
  elsif not exists(select from nova_evidence_private.train_cargo old where old is not distinct from trip)
   then raise exception 'Conflicting train cargo';
  end if;
 end loop;
 return saved;
end $cargo$;
revoke all on function nova_evidence_private.import_train_cargo(jsonb) from public,anon,authenticated;

-- Only the existing, leadership-only report can return cargo. Older rides
-- without a completed cargo capture retain their original representation.
do $patch$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 marker text:=$m$'riders',g.riders)$m$;
 guard text:=$m$if not can_edit then raise exception 'Access denied';end if;$m$;
begin
 if position('-- train-cargo-v1' in src)>0 then return;end if;
 if position('-- alliance-passenger-manifest-v1' in src)=0
  or position(guard in split_part(split_part(src,'-- alliance-passenger-manifest-v1',2),marker,1))=0
  or (length(src)-length(replace(src,marker,'')))/length(marker)<>1
 then raise exception 'Review manifest access and version';end if;
 execute replace(src,marker,marker||$body$
     -- train-cargo-v1
     ||coalesce((select jsonb_build_object('cargo',jsonb_build_object(
        'paid',c.paid,'robberies',c.robberies,'cars',c.cars))
       from nova_evidence_private.train_cargo c where c.train_id=t.train_id),'{}'::jsonb)
$body$);
end $patch$;
commit;
