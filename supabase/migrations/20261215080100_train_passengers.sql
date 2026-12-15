-- Passenger manifests are informational only. No train schedule, history union,
-- cooldown, VIP, attendance or rotation function reads these tables.
begin;
select pg_advisory_xact_lock(1616,2727);
create table if not exists nova_evidence_private.passenger_trips (
 train_id text primary key check(train_id ~ '^[0-9]+$'), sent_at timestamptz not null,
 owner_uid text not null, conductor text not null, vip_uid text,
 rider_count integer not null check(rider_count>=0)
);
create table if not exists nova_evidence_private.passenger_rides (
 train_id text references nova_evidence_private.passenger_trips(train_id),
 player_uid text check(player_uid ~ '^[0-9]+$'), carriage smallint not null check(carriage>0),
 primary key(train_id,player_uid)
);
create index if not exists passenger_rides_player on nova_evidence_private.passenger_rides(player_uid);
alter table nova_evidence_private.passenger_trips enable row level security;
alter table nova_evidence_private.passenger_rides enable row level security;
revoke all on nova_evidence_private.passenger_trips,nova_evidence_private.passenger_rides from public,anon,authenticated;

-- One object per completed train. riders contains [UID as text, carriage number] pairs.
create or replace function nova_evidence_private.import_passenger_trips(batch jsonb)
returns int language plpgsql security invoker set search_path='' as $$
declare t jsonb; h nova_evidence_private.passenger_trips%rowtype; saved int:=0;
begin
 perform pg_advisory_xact_lock(1616,2727);
 for t in select value from jsonb_array_elements(batch) loop
  h:=row(t->>'train_id',(t->>'sent_at')::timestamptz,t->>'owner_uid',t->>'conductor',nullif(t->>'vip_uid',''),(t->>'rider_count')::int);
  if jsonb_typeof(t->'train_id') is distinct from 'string' or jsonb_array_length(t->'riders') is distinct from h.rider_count
   or exists(select from jsonb_array_elements(t->'riders') x where jsonb_typeof(x->0) is distinct from 'string'
      or x->>0 in (h.owner_uid,h.vip_uid))
  then raise exception 'Check passenger list, owner and VIP';end if;
  insert into nova_evidence_private.passenger_trips select (h).* on conflict(train_id) do nothing;
  if found then
   insert into nova_evidence_private.passenger_rides select h.train_id,x->>0,(x->>1)::smallint from jsonb_array_elements(t->'riders') x;
   saved:=saved+h.rider_count;
  elsif not exists(select from nova_evidence_private.passenger_trips old where old is not distinct from h)
   or exists((select x->>0,(x->>1)::smallint from jsonb_array_elements(t->'riders') x)
     except all (select player_uid,carriage from nova_evidence_private.passenger_rides where train_id=h.train_id))
  then raise exception 'Conflicting train manifest';end if;
 end loop;
 return saved;
end $$;
revoke all on function nova_evidence_private.import_passenger_trips(jsonb) from public,anon,authenticated;

do $patch$
declare src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 marker text:=$m$if action='train-history' then$m$;
begin
 if position('-- passenger-rides-v1' in src)>0 then return;end if;
 if position('if not can_read then' in src)=0 or position('if not can_read then' in src)>=position(marker in src)
  or (length(src)-length(replace(src,marker,'')))/length(marker)<>1
 then raise exception 'Review train history access checks'; end if;
 execute replace(src,marker,marker||$body$
  -- passenger-rides-v1
  if args->>'report'='passenger-rides' then
   select jsonb_build_object('rides',coalesce(jsonb_agg(jsonb_build_object(
     'date',to_char(t.sent_at at time zone 'Etc/GMT+2','YYYY-MM-DD'),
     'time',to_char(t.sent_at at time zone 'Etc/GMT+2','HH24:MI'),
     'conductor',t.conductor,'carriage',r.carriage) order by t.sent_at desc,t.train_id),'[]'))
    into result from transfer_private.portal_records p
     join nova_evidence_private.passenger_rides r on r.player_uid=p.payload->>'sourceUid'
     join nova_evidence_private.passenger_trips t using(train_id)
    where p.kind='players' and p.key=args->>'playerKey';
   return result;
  end if;
$body$);
end $patch$;
commit;
