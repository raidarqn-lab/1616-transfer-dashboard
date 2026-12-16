-- VIP picks are attached to cargo, not occupied passenger seats.
begin;
select pg_advisory_xact_lock(1616,2727);
create table if not exists nova_evidence_private.train_vip_cars (
 train_id text primary key references nova_evidence_private.train_cargo(train_id),
 picks jsonb not null check (jsonb_typeof(picks)='array' and jsonb_array_length(picks)=2
   and picks->0<>picks->1 and '[1,2,3,4]'::jsonb @> picks)
);
alter table nova_evidence_private.train_vip_cars enable row level security;
revoke all on nova_evidence_private.train_vip_cars from public,anon,authenticated;

-- Reuse the same fingerprint and slot validation for new reports and backfills.
do $patch$
declare
 importer text:=pg_get_functiondef('nova_evidence_private.import_train_cargo(jsonb)'::regprocedure);
 reader text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 marker text:='end loop;';
 slot text:=$m$'cars',c.cars$m$;
begin
 if position('-- train-vip-cars' in importer)>0 and position('train_vip_cars' in reader)>0 then return;end if;
 if position('-- train-cargo-v1' in reader)=0
  or (length(reader)-length(replace(reader,slot,'')))/length(slot)<>1
  or (length(importer)-length(replace(importer,marker,'')))/length(marker)<>1
  or position('Train manifest mismatch' in importer)=0 then raise exception 'Review cargo import version';end if;
 execute replace(importer,marker,$body$
  -- train-vip-cars
  if rec->>'vipCars' is not null then
   if not exists(select from nova_evidence_private.passenger_trips where train_id=trip.train_id and vip_uid is not null)
    then raise exception 'No VIP for train';end if;
   insert into nova_evidence_private.train_vip_cars values(trip.train_id,rec->'vipCars') on conflict do nothing;
   if not exists(select from nova_evidence_private.train_vip_cars where train_id=trip.train_id and picks=rec->'vipCars')
    then raise exception 'Conflicting VIP carriages';end if;
  end if;
  $body$||marker);
 execute replace(reader,slot,slot||$body$,'vipCars',coalesce((select picks
     from nova_evidence_private.train_vip_cars where train_id=t.train_id),'[]'::jsonb)$body$);
end $patch$;
commit;
