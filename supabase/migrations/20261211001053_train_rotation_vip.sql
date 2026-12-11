begin;
alter table nova_evidence_private.train_settings add column if not exists default_vip_player_key text;
alter table nova_evidence_private.train_settings add column if not exists rotation_order jsonb not null default '[]';
alter table nova_evidence_private.train_settings add column if not exists rotation_start date not null default date '2026-12-07';
alter table nova_evidence_private.train_settings add column if not exists r4_awards_only_keys jsonb not null default '[]';

-- Weekly screenshots take priority for Win Weeks; Save Weeks require all six daily scores.
create or replace function nova_evidence_private.train_previous_scores(w date)
returns table(player_key text,vs numeric,donations numeric,vs_days jsonb)
language sql stable set search_path='' as $$
 with readings as (
  select distinct on(s.player_key,s.metric,s.period_type,s.period_start) s.player_key,s.metric,s.period_type,s.period_start,s.score
  from nova_evidence_private.published_scores s join nova_evidence_private.batches b on b.id=s.batch_id
  where s.metric in ('vs','donations') and s.alliance='NvSP' and s.server='1616'
   and s.period_start between w-7 and w-1
   and (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1'))
  order by s.player_key,s.metric,s.period_type,s.period_start,s.published_at desc,s.id desc
 ) select r.player_key,
 coalesce(max(score) filter(where metric='vs' and period_type='week' and period_start=w-7),case when count(*) filter(where metric='vs' and period_type='day' and period_start<=w-2)=6 then sum(score) filter(where metric='vs' and period_type='day' and period_start<=w-2) end),
 coalesce(max(score) filter(where metric='donations' and period_type='week' and period_start=w-7),case when count(*) filter(where metric='donations' and period_type='day')=7 then sum(score) filter(where metric='donations' and period_type='day') end),
 coalesce(jsonb_object_agg(period_start::text,score) filter(where metric='vs' and period_type='day' and period_start<=w-2),'{}'::jsonb)
 from readings r group by r.player_key
$$;
revoke all on function nova_evidence_private.train_previous_scores(date) from public,anon,authenticated;

-- Preserve explicit VIP choices (including an empty seat) and older clients' saves.
create or replace function nova_evidence_private.train_with_vips(doc jsonb, prior jsonb, use_default boolean)
returns jsonb language plpgsql set search_path='' as $$
declare r jsonb; previous_row jsonb; result jsonb:='[]'; vip text; vip_name text; default_vip text;
begin
 if jsonb_typeof(doc->'rows') is distinct from 'array' then return doc;end if;
 select s.default_vip_player_key into default_vip from nova_evidence_private.train_settings s
 join transfer_private.portal_records p on p.kind='players' and p.key=s.default_vip_player_key
 where s.id and nova_evidence_private.is_current_nvsp(p.payload);
 for r in select value from jsonb_array_elements(doc->'rows') loop
  select x into previous_row from jsonb_array_elements(coalesce(prior->'rows','[]')) x
   where x->'day'=r->'day' and coalesce(x->'slot','1'::jsonb)=coalesce(r->'slot','1'::jsonb);
  if r ? 'vipPlayerKey' then
   if jsonb_typeof(r->'vipPlayerKey') not in ('string','null') then raise exception 'Choose a valid VIP';end if;
   vip:=nullif(r->>'vipPlayerKey','');
  elsif previous_row ? 'vipPlayerKey' then vip:=nullif(previous_row->>'vipPlayerKey','');
  else vip:=case when use_default then default_vip end;end if;
  vip_name:=null;
  if vip is not null then
   select payload->>'name' into vip_name from transfer_private.portal_records where kind='players' and key=vip and nova_evidence_private.is_current_nvsp(payload);
   if vip_name is null then
    if previous_row->>'vipPlayerKey'=vip then vip_name:=previous_row->>'vipName';
    else raise exception 'Choose a current NvSP member as VIP';end if;
   end if;
  end if;
  result:=result||jsonb_build_array(r||jsonb_build_object('vipPlayerKey',coalesce(vip,''),'vipName',vip_name));
 end loop;
 return jsonb_set(doc,'{rows}',result);
end $$;
revoke all on function nova_evidence_private.train_with_vips(jsonb,jsonb,boolean) from public,anon,authenticated;

-- Patch the inspected hosted handler, retaining imported history and access checks.
do $patch$
declare definition text; pair text[];
begin
 definition:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 if position('-- train-rotation-vip-v1' in definition)=0 then
  foreach pair slice 1 in array array[
   array[$old$begin
 can_edit:=$old$,$new$begin
 -- train-rotation-vip-v1
 can_edit:=$new$],
   array[$old$where p.kind='players' and lower(p.payload->>'alliance')='nvsp' and coalesce(p.payload->>'deleted','false')<>'true';$old$,$new$where p.kind='players' and nova_evidence_private.is_current_nvsp(p.payload);$new$],
   array[$old$  with scores as (select distinct on(s.player_key,s.metric,s.period_type,s.period_start) s.* from nova_evidence_private.published_scores s join nova_evidence_private.batches b on b.id=s.batch_id where (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1')) and s.period_start between w-7 and w-2 order by s.player_key,s.metric,s.period_type,s.period_start,s.published_at desc,s.id desc), totals as (
   select player_key,coalesce(max(score) filter(where metric='vs' and period_type='week' and period_start=w-7),case when count(*) filter(where metric='vs' and period_type='day')=6 then sum(score) filter(where metric='vs' and period_type='day') end) vs,max(score) filter(where metric='donations' and period_type='week' and period_start=w-7) donations from scores group by player_key
  )$old$,$new$  with totals as (select * from nova_evidence_private.train_previous_scores(w))$new$],
   array[$old$'donations',s.donations,'lastTrain'$old$,$new$'donations',s.donations,'vsDays',s.vs_days,'lastTrain'$new$],
   array[$old$   if idx=0 and action='train-publish' and d->>'mode'='hold' then
    with readings as (select distinct on(s.period_type,s.period_start) s.* from nova_evidence_private.published_scores s join nova_evidence_private.batches b on b.id=s.batch_id where s.player_key=k and s.metric='vs' and (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1')) and s.period_start between w-7 and w-2 order by s.period_type,s.period_start,s.published_at desc,s.id desc)
    select coalesce(max(score) filter(where period_type='week' and period_start=w-7),case when count(*) filter(where period_type='day')=6 then sum(score) filter(where period_type='day') end) into vs_total from readings;
    if vs_total is null or vs_total<43200000 then raise exception 'Hold-week VS requires a confirmed previous-week total of at least 43,200,000';end if;
   end if;
$old$,$new$   if idx=0 and action='train-publish' and d->>'mode'='hold' and not (pd<today and exists(select 1 from jsonb_array_elements(coalesce(rec.published->'rows','[]')) old_row where (old_row->>'day')::int=0 and coalesce((old_row->>'slot')::int,1)=1 and old_row->>'playerKey'=k)) then
    select s.vs_days into p from nova_evidence_private.train_previous_scores(w) s where s.player_key=k;
    if p is null or (select count(*) from jsonb_each(p))<>6 or exists(select 1 from jsonb_each(p) x where (x.value#>>'{}')::numeric is null or (x.value#>>'{}')::numeric<7200000) then raise exception 'Save Week VS requires at least 7,200,000 on each of the six previous-week VS days';end if;
    select payload into p from transfer_private.portal_records where kind='players' and key=k;
   end if;
$new$],
   array[$old$'trainSlots',2,$old$,$new$'trainSlots',2,'vipSupported',true,'defaultVipPlayerKey',(select default_vip_player_key from nova_evidence_private.train_settings where id),'rotationOrder',(select rotation_order from nova_evidence_private.train_settings where id),'rotationStart',(select rotation_start from nova_evidence_private.train_settings where id),'r4AwardsOnlyKeys',(select r4_awards_only_keys from nova_evidence_private.train_settings where id),$new$],
   array[$old$ d:=args->'draft';$old$,$new$ d:=nova_evidence_private.train_with_vips(args->'draft',rec.draft,w>=(select rotation_start from nova_evidence_private.train_settings where id));$new$],
   array[$old$   if p is null then raise exception 'Choose an active NvSP player';end if;$old$,$new$   if p is null or not nova_evidence_private.is_current_nvsp(p) then raise exception 'Choose an active NvSP player';end if;
   if sl=2 and p->>'allianceRank'='R4' and not (pd<today and exists(
    select 1 from jsonb_array_elements(coalesce(rec.published->'rows','[]')) old_row
    where (old_row->>'day')::int=day_idx and coalesce((old_row->>'slot')::int,1)=2 and old_row->>'playerKey'=k
   )) then raise exception 'Current R4s cannot conduct the Alliance Rotation Train';end if;
   if sl=1 and day_idx<5 and p->>'allianceRank'='R4' and (select r4_awards_only_keys ? k from nova_evidence_private.train_settings where id) and not (pd<today and exists(
    select 1 from jsonb_array_elements(coalesce(rec.published->'rows','[]')) old_row where (old_row->>'day')::int=day_idx and coalesce((old_row->>'slot')::int,1)=1 and old_row->>'playerKey'=k
   )) then raise exception 'This member conducts through the weekend R4 Awards rotation';end if;$new$],
   array[$old$  update nova_evidence_private.train_settings set cooldown_days=new_cd,revision=revision+1 where id=true;$old$,$new$  if args->'settings' ? 'defaultVipPlayerKey' then
   if jsonb_typeof(args#>'{settings,defaultVipPlayerKey}') not in ('string','null') then raise exception 'Choose a valid default VIP';end if;
   if nullif(args#>>'{settings,defaultVipPlayerKey}','') is not null and not exists(select 1 from transfer_private.portal_records where kind='players' and key=args#>>'{settings,defaultVipPlayerKey}' and nova_evidence_private.is_current_nvsp(payload)) then raise exception 'Choose a current NvSP member as default VIP';end if;
   update nova_evidence_private.train_settings set default_vip_player_key=nullif(args#>>'{settings,defaultVipPlayerKey}','') where id;
  end if;
  update nova_evidence_private.train_settings set cooldown_days=new_cd,revision=revision+1 where id=true;$new$],
   array[$old$jsonb_build_object('before',cd,'after',new_cd)$old$,$new$jsonb_build_object('before',cd,'after',new_cd,'defaultVipPlayerKey',(select default_vip_player_key from nova_evidence_private.train_settings where id))$new$],
   array[$old$'settingsRevision',settings_revision+1);$old$,$new$'settingsRevision',settings_revision+1,'defaultVipPlayerKey',(select default_vip_player_key from nova_evidence_private.train_settings where id));$new$]
  ] loop
   if (length(definition)-length(replace(definition,pair[1],'')))/length(pair[1])<>1 then raise exception 'Train handler changed; inspect before applying';end if;
   definition:=replace(definition,pair[1],pair[2]);
  end loop;
  execute definition;
 end if;
end $patch$;
commit;
