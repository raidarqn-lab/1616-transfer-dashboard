-- Only completed, reconciled hauls. No attacker IDs, mail bodies or battle reports.
begin;
select pg_advisory_xact_lock(1616,2727);
create table if not exists nova_evidence_private.train_robbers (
 train_id text primary key references nova_evidence_private.train_cargo(train_id),
 raids jsonb not null check(jsonb_typeof(raids)='array' and jsonb_array_length(raids)>0)
);
alter table nova_evidence_private.train_robbers enable row level security;
revoke all on nova_evidence_private.train_robbers from public,anon,authenticated;

create or replace function nova_evidence_private.save_train_robbers(
  trip nova_evidence_private.train_cargo, entries jsonb
) returns void language plpgsql security invoker set search_path='' as $save$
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
end $save$;
revoke all on function nova_evidence_private.save_train_robbers(nova_evidence_private.train_cargo,jsonb) from public,anon,authenticated;

-- Extend the same private importer and leadership-only passenger manifest.
do $patch$
declare
 importer text:=pg_get_functiondef('nova_evidence_private.import_train_cargo(jsonb)'::regprocedure);
 reader text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 marker text:='end loop;';
 slot text:=$m$'cars',c.cars$m$;
begin
 if position('save_train_robbers' in importer)>0 and position('train_robbers' in reader)>0 then return;end if;
 if position('-- train-vip-cars' in importer)=0 or position('-- train-cargo-v1' in reader)=0
    or (length(reader)-length(replace(reader,slot,'')))/length(slot)<>1
    or (length(importer)-length(replace(importer,marker,'')))/length(marker)<>1
 then raise exception 'Review train cargo version';end if;
 execute replace(importer,marker,$body$
   perform nova_evidence_private.save_train_robbers(trip,rec->'raids');
  $body$||marker);
 execute replace(reader,slot,slot||$body$,'raids',coalesce((select raids
   from nova_evidence_private.train_robbers where train_id=t.train_id),'[]'::jsonb)$body$);
end $patch$;
commit;
