CREATE OR REPLACE FUNCTION nova_evidence_private.import_passenger_trips(batch jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
end $function$
;

CREATE OR REPLACE FUNCTION nova_evidence_private.save_train_robbers(trip nova_evidence_private.train_cargo, entries jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if entries is null or entries='[]'::jsonb then return;end if;
 if jsonb_array_length(entries)<>trip.robberies or exists(
    select from jsonb_array_elements(entries) r
     where jsonb_typeof(r->'name') is distinct from 'string'
        or jsonb_typeof(r->'abbr') is distinct from 'string'
        or jsonb_typeof(r->'server') is distinct from 'number'
        or (r->>'server') !~ '^[0-9]{1,9}$'
        or (r - 'name' - 'abbr' - 'server' - 'loot') <> '{}'::jsonb
        or coalesce(jsonb_array_length(r->'loot'),0)=0)
   or (select jsonb_agg(x order by x) from jsonb_array_elements(entries) r,
       jsonb_array_elements(r->'loot') x)
      is distinct from
      (select jsonb_agg(pair order by pair) from (
        select jsonb_build_array(s->0,s->2) pair from jsonb_array_elements(trip.cars) c,
        jsonb_array_elements(c) s where (s->>2)::int>0
      ) lost)
 then raise exception 'Robbery history does not match cargo';end if;
 insert into nova_evidence_private.train_robbers values(trip.train_id,entries) on conflict do nothing;
 if not exists(select from nova_evidence_private.train_robbers
    where train_id=trip.train_id and raids=entries)
 then raise exception 'Conflicting robbery history';end if;
end $function$
;

CREATE OR REPLACE FUNCTION nova_evidence_private.import_train_cargo(batch jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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

  -- train-vip-cars
  if rec->>'vipCars' is not null then
   if not exists(select from nova_evidence_private.passenger_trips where train_id=trip.train_id and vip_uid is not null)
    then raise exception 'No VIP for train';end if;
   insert into nova_evidence_private.train_vip_cars values(trip.train_id,rec->'vipCars') on conflict do nothing;
   if not exists(select from nova_evidence_private.train_vip_cars where train_id=trip.train_id and picks=rec->'vipCars')
    then raise exception 'Conflicting VIP carriages';end if;
  end if;

   perform nova_evidence_private.save_train_robbers(trip,rec->'raids');
  end loop;
 return saved;
end $function$
;

CREATE OR REPLACE FUNCTION nova_evidence_private.inbox_publish_auto(item_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k text;
begin
 select kind into k from nova_evidence_private.data_inbox where id=item_id;
 if k in ('daily_rank','donation_weekly_rank') then return nova_evidence_private.inbox_publish_scores(item_id);end if;
 return nova_evidence_private.inbox_publish_events(item_id);
end $function$
;
