-- Alliance train uploads from the tool (NOVA Tracker, kind 'alliance_train') go straight into the train history,
-- like VS scores and PvE events. One upload = one completed NvSP train from the game mail (mailId 60306).
--
-- Upload format (context.train is new, the rest is what the tool already sends):
--   context.train_id            game train uuid (digits)
--   context.train.send_time_ms  trainObj.sendTime, epoch milliseconds (required for a new train)
--   context.train.cargo         optional, the same object deployment/train_cargo.py decode() returns without id/manifest:
--                               {paid, robberies, cars, vipCars, raids}
--   records[]                   {uid, player_name, role: conductor|guardian|passenger, carriage}
--
-- New train: import_passenger_trips (same checks as the manual import). Cargo: import_train_cargo with the manifest
-- fingerprint computed here from the saved trip, so VIP cars and robbers are checked as before.
-- A train that is already saved is not changed; the upload must agree with it (conductor, VIP, riders, send time).
-- Cargo can be added later to a saved train. Other pending uploads of the same train are closed with it.
begin;
select pg_advisory_xact_lock(1616,2727);

create or replace function nova_evidence_private.inbox_publish_train(item_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 it nova_evidence_private.data_inbox; ctx jsonb; tr jsonb; tid text; ms bigint; recs jsonb;
 owner_uid_ text; owner_name text; vip_ text; riders jsonb; n_conductors integer; n_vips integer;
 old nova_evidence_private.passenger_trips; fp text; trip_saved boolean:=false;
 cargo_state text:='none'; cargo_error text; result jsonb; closed integer;
begin
 select * into it from nova_evidence_private.data_inbox where id=item_id and state='pending' for update;
 if it.id is null or it.kind<>'alliance_train' then return null;end if;
 ctx:=case when jsonb_typeof(it.payload->'context')='object' then it.payload->'context' else '{}' end;
 tr:=case when jsonb_typeof(ctx->'train')='object' then ctx->'train' else '{}' end;
 tid:=ctx->>'train_id';
 if coalesce(tid,'') !~ '^[0-9]{1,30}$' then raise exception 'Missing train_id';end if;
 if lower(coalesce(ctx->'alliance'->>'alliance_abbr',it.payload->>'tag','')) <> 'nvsp' then raise exception 'Only NvSP trains';end if;
 if ctx ? 'arrived' and ctx->'arrived' is distinct from 'true'::jsonb then raise exception 'Train has not arrived';end if;

 recs:=it.payload->'records';
 if jsonb_typeof(recs) is distinct from 'array' or jsonb_array_length(recs)=0 or jsonb_array_length(recs)>40
  or exists(select from jsonb_array_elements(recs) r
   where coalesce(r->>'uid','') !~ '^[0-9]{1,20}$'
      or coalesce(r->>'role','') not in ('conductor','guardian','passenger')
      or (r->>'role'='passenger' and coalesce(r->>'carriage','') !~ '^[1-4]$'))
 then raise exception 'Every row needs uid and role; passengers need carriage 1 to 4';end if;
 select count(*) filter (where r->>'role'='conductor'), count(*) filter (where r->>'role'='guardian'),
   max(r->>'uid') filter (where r->>'role'='conductor'), max(btrim(r->>'player_name')) filter (where r->>'role'='conductor'),
   max(r->>'uid') filter (where r->>'role'='guardian'),
   coalesce(jsonb_agg(jsonb_build_array(r->>'uid',(r->>'carriage')::int) order by r->>'uid') filter (where r->>'role'='passenger'),'[]')
  into n_conductors,n_vips,owner_uid_,owner_name,vip_,riders from jsonb_array_elements(recs) r;
 if n_conductors<>1 or n_vips>1 or nullif(owner_name,'') is null then raise exception 'One conductor with name, at most one VIP';end if;
 if (select count(distinct r->>'uid') from jsonb_array_elements(recs) r)<>jsonb_array_length(recs) then raise exception 'Duplicate player in train';end if;

 if tr->>'send_time_ms' is not null then
  if tr->>'send_time_ms' !~ '^[0-9]{12,14}$' then raise exception 'Invalid send_time_ms';end if;
  ms:=(tr->>'send_time_ms')::bigint;
 end if;

 perform pg_advisory_xact_lock(1616,2727);
 select * into old from nova_evidence_private.passenger_trips where train_id=tid;
 if old.train_id is null then
  if ms is null then raise exception 'Missing send_time_ms';end if;
  perform nova_evidence_private.import_passenger_trips(jsonb_build_array(jsonb_build_object(
   'train_id',tid,'sent_at',to_timestamp(ms/1000.0)::text,'owner_uid',owner_uid_,'conductor',owner_name,
   'vip_uid',coalesce(vip_,''),'rider_count',jsonb_array_length(riders),'riders',riders)));
  trip_saved:=true;
 else
  -- Saved before (manual import or earlier upload): never change it, the upload has to agree.
  if old.owner_uid<>owner_uid_ or old.vip_uid is distinct from vip_
   or (ms is not null and (extract(epoch from old.sent_at)*1000)::bigint<>ms)
   or riders is distinct from coalesce((select jsonb_agg(jsonb_build_array(player_uid,carriage::int) order by player_uid)
       from nova_evidence_private.passenger_rides where train_id=tid),'[]')
  then raise exception 'Upload differs from the saved train';end if;
 end if;

 if jsonb_typeof(tr->'cargo')='object' then
  if exists(select from nova_evidence_private.train_cargo where train_id=tid) then
   cargo_state:='already saved';
  else
   select encode(sha256(convert_to(concat_ws('|',t.train_id,
     (extract(epoch from t.sent_at)*1000)::bigint,t.owner_uid,coalesce(t.vip_uid,''),
     coalesce((select string_agg(r.player_uid||':'||r.carriage,',' order by (r.player_uid||':'||r.carriage) collate "C")
        from nova_evidence_private.passenger_rides r where r.train_id=t.train_id),'')),'UTF8')),'hex')
    into fp from nova_evidence_private.passenger_trips t where t.train_id=tid;
   begin
    perform nova_evidence_private.import_train_cargo(jsonb_build_array(
     jsonb_strip_nulls(jsonb_build_object('paid',tr->'cargo'->'paid','robberies',tr->'cargo'->'robberies',
      'cars',tr->'cargo'->'cars','vipCars',tr->'cargo'->'vipCars','raids',tr->'cargo'->'raids'))
     ||jsonb_build_object('id',tid,'manifest',fp)));
    cargo_state:='saved';
   exception when others then
    cargo_state:='error';cargo_error:=left(sqlerrm,200);
   end;
  end if;
 end if;

 result:=jsonb_build_object('event','train','trainId',tid,'saved',trip_saved,'riders',jsonb_array_length(riders),
   'cargo',cargo_state)||case when cargo_error is not null then jsonb_build_object('cargoError',cargo_error) else '{}' end
   ||case when not trip_saved then jsonb_build_object('reason','already saved') else '{}' end;
 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
  values(it.uploaded_by,'tool-train-import','train '||tid,result||jsonb_build_object('inboxId',it.id,'source',it.source));
 update nova_evidence_private.data_inbox set state='applied',handled_by='auto',handled_at=now(),target=result where id=it.id;
 -- Earlier uploads of the same train: nothing left to do with them.
 update nova_evidence_private.data_inbox set state='applied',handled_by='auto',handled_at=now(),
   target=jsonb_build_object('event','train','trainId',tid,'saved',false,'reason','newer upload','inboxId',it.id)
  where alliance=it.alliance and kind='alliance_train' and state='pending' and id<>it.id and payload->'context'->>'train_id'=tid
   -- keep an older upload that still carries cargo this train does not have yet
   and (exists(select from nova_evidence_private.train_cargo where train_id=tid)
        or jsonb_typeof(payload->'context'->'train'->'cargo') is distinct from 'object');
 get diagnostics closed=row_count;
 return result||case when closed>0 then jsonb_build_object('closed',closed) else '{}' end;
end $$;
revoke all on function nova_evidence_private.inbox_publish_train(uuid) from public,anon,authenticated;

do $patch$
declare
 auto text:=pg_get_functiondef('nova_evidence_private.inbox_publish_auto(uuid)'::regprocedure);
 auto_old text:=$m$ if k in ('daily_rank','donation_weekly_rank') then return nova_evidence_private.inbox_publish_scores(item_id);end if;$m$;
 up text:=pg_get_functiondef('public.data_inbox_upload(text,jsonb)'::regprocedure);
 up_old text:=$m$'boss_39','boss_64','boss_87') then$m$;
begin
 if position('inbox_publish_train' in auto)=0 then
  if (length(auto)-length(replace(auto,auto_old,'')))/length(auto_old)<>1 then raise exception 'Review inbox_publish_auto before patching';end if;
  execute replace(auto,auto_old,auto_old||$m$
 if k='alliance_train' then return nova_evidence_private.inbox_publish_train(item_id);end if;$m$);
 end if;
 if position('''alliance_train'') then' in up)=0 then
  if (length(up)-length(replace(up,up_old,'')))/length(up_old)<>1 then raise exception 'Review data_inbox_upload before patching';end if;
  execute replace(up,up_old,$m$'boss_39','boss_64','boss_87','alliance_train') then$m$);
 end if;
end $patch$;
revoke all on function nova_evidence_private.inbox_publish_auto(uuid) from public,anon,authenticated;
revoke all on function public.data_inbox_upload(text,jsonb) from public;
grant execute on function public.data_inbox_upload(text,jsonb) to anon,authenticated;

-- Uploads that arrived before this change: trains already saved are closed, new ones without send time stay pending
-- with the reason in target until the tool sends them again with context.train.send_time_ms.
do $backfill$
declare d record;
begin
 for d in select id from nova_evidence_private.data_inbox
  where state='pending' and kind='alliance_train' order by uploaded_at,id loop
  begin
   perform nova_evidence_private.inbox_publish_train(d.id);
  exception when others then
   update nova_evidence_private.data_inbox set target=jsonb_build_object('error',left(sqlerrm,200)) where id=d.id;
  end;
 end loop;
end $backfill$;

commit;
