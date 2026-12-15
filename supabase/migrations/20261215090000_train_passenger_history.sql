-- Read the separate manifests only on an explicit leadership report request.
-- No passenger records enter the assignment history or schedule calculations.
begin;
select pg_advisory_xact_lock(1616,2727);
do $patch$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 marker text:=$m$if action='train-history' then$m$;
begin
 if position('-- alliance-passenger-manifest-v1' in src)>0 then return;end if;
 if position('if not can_read then' in src)=0 or position('if not can_read then' in src)>=position(marker in src)
  or position('-- passenger-rides-v1' in src)=0
  or (length(src)-length(replace(src,marker,'')))/length(marker)<>1
 then raise exception 'Review train history access checks';end if;
 execute replace(src,marker,marker||$body$
  -- alliance-passenger-manifest-v1
  if args->>'report'='passenger-manifest' then
   if not can_edit then raise exception 'Access denied';end if;
   -- A UID may have historical directory duplicates. Prefer a unique current
   -- member, otherwise use only an unambiguous record. Never fan out a ride.
   with wanted(uid) as (
    select player_uid from nova_evidence_private.passenger_rides
    union select owner_uid from nova_evidence_private.passenger_trips
    union select vip_uid from nova_evidence_private.passenger_trips
   ), candidates as (
    select u.uid,pr.key as profile_key,nullif(btrim(pr.payload->>'name'),'') as display_name,
      nova_evidence_private.is_current_nvsp(pr.payload) as active
    from wanted u join transfer_private.portal_records pr on pr.kind='players' and pr.payload->>'sourceUid'=u.uid
   ), directory as (
    select uid,
      case when count(*) filter(where active)=1 then max(display_name) filter(where active)
           when count(*)=1 then max(display_name) end as label,
      case when count(*) filter(where active)=1 then max(profile_key) filter(where active)
           when count(*)=1 then max(profile_key) end as profile_key
    from candidates group by uid
   ), groups_by_train as (
    select rr.train_id,jsonb_agg(jsonb_build_object(
      'uid',rr.player_uid,'name',coalesce(person.label,rr.player_uid),
      'key',person.profile_key,'carriage',rr.carriage)
      order by rr.carriage,lower(person.label),rr.player_uid) as riders
    from nova_evidence_private.passenger_rides rr left join directory person on person.uid=rr.player_uid
    group by rr.train_id
   )
   select jsonb_build_object('trips',coalesce(jsonb_agg(jsonb_build_object(
     'id',t.train_id,'date',to_char(t.sent_at at time zone 'Etc/GMT+2','YYYY-MM-DD'),
     'time',to_char(t.sent_at at time zone 'Etc/GMT+2','HH24:MI'),
     'ownerUid',t.owner_uid,'conductor',t.conductor,'ownerKey',o.profile_key,'ownerName',coalesce(o.label,t.conductor),
     'vipUid',t.vip_uid,'vipKey',v.profile_key,
     'vip',coalesce(v.label,t.vip_uid),'riders',g.riders)
     order by t.sent_at desc,t.train_id),'[]')) into result
   from nova_evidence_private.passenger_trips t join groups_by_train g using(train_id)
   left join directory o on o.uid=t.owner_uid
   left join directory v on v.uid=t.vip_uid;
   return result;
  end if;
$body$);
end $patch$;
commit;
