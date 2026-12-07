-- Two independent alliance trains per day. Existing schedules remain untouched.
-- CREATE OR REPLACE preserves existing service-role-only function grants.
begin;
DO $guard$ begin
 if md5(pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure)) not in ('0a0db6541e094311e4982ba97095b111','11320fa6c08f5e0cf998fee362a32b82','a3e7bd3c45e746aec6608759ae6238c0','f1dab44a6d14cc92c5b1ef94130e7d1c') then raise exception 'Train function changed: inspect before migrating';end if;
 if md5(pg_get_functiondef('nova_evidence_private.train_effective(jsonb,date,date,jsonb)'::regprocedure)) not in ('bae1f343d834eeb4c9c5c2cbca33cc7e','4357b9b2ff07df405f4626248ce88178','a3e7bd3c45e746aec6608759ae6238c0','f1dab44a6d14cc92c5b1ef94130e7d1c') then raise exception 'Train function changed: inspect before migrating';end if;
end $guard$;
CREATE OR REPLACE FUNCTION nova_evidence_private.train_effective(doc jsonb, w date, as_of date, baseline jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select case when doc is null or as_of<w+7 then doc else jsonb_set(doc,'{rows}',coalesce((
 select jsonb_agg(case when x->>'status'='scheduled' and nullif(x->>'playerKey','') is not null
 and (baseline is null or exists(select 1 from jsonb_array_elements(coalesce(baseline->'rows','[]')) b where (b->>'day')::int=(x->>'day')::int and coalesce((b->>'slot')::int,1)=coalesce((x->>'slot')::int,1) and (x-'slot')=(b-'slot')))
 then x||jsonb_build_object('status','completed','attendanceSource','week-end assumption') else x end order by (x->>'day')::int,coalesce((x->>'slot')::int,1))
 from jsonb_array_elements(coalesce(doc->'rows','[]')) x),'[]')) end
$function$
;
CREATE OR REPLACE FUNCTION public.nova_train_store(action text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor text:=lower(args->>'staffEmail');can_edit boolean;can_read boolean;w date;rec nova_evidence_private.train_weeks;d jsonb;r jsonb;p jsonb;result jsonb;roster jsonb;hist jsonb;nm text;author_name text;idx int;day_idx int;sl int;pd date;last_day date;vs_total numeric;used text[]:='{}';k text;cd int;settings_revision int;new_cd int;today date:=((now() at time zone 'America/Los_Angeles')+interval '5 hours')::date;
begin
 can_edit:=exists(select 1 from nova_evidence_private.hub_staff where email=actor and status='active' and (role='master' or alliances ? 'NvSP'));
 can_read:=can_edit or coalesce(transfer_private.nova_portal_reviewer(actor),false);
 if action='member-trains' then
  if not can_edit and not exists(select 1 from nova_evidence_private.member_links where account_id=(args->>'accountId')::uuid and active) then raise exception 'Access denied';end if;
  select coalesce(jsonb_agg(jsonb_build_object('week',week,'rows',nova_evidence_private.train_effective(published,week,today)->'rows') order by week),'[]') into result from nova_evidence_private.train_weeks where published is not null;
  return result;
 end if;
 if not can_read then raise exception 'Access denied';end if;
 if action='train-history' then
  select coalesce(jsonb_agg(x||jsonb_build_object('date',t.week+(x->>'day')::int,'week',t.week,'author',t.author) order by t.week desc,(x->>'day')::int),'[]') into result from nova_evidence_private.train_weeks t cross join lateral jsonb_array_elements(coalesce(nova_evidence_private.train_effective(t.published,t.week,today)->'rows','[]')) x where x->>'playerKey'=args->>'playerKey' or x->>'backupKey'=args->>'playerKey';return result;
 end if;
 if not can_edit then raise exception 'Only NvSP leadership can manage trains';end if;
 if action='train-save' and args ? 'settings' then
  if not exists(select 1 from nova_evidence_private.hub_staff where email=actor and role='master' and status='active') then raise exception 'Only the portal owner can change train settings';end if;
  perform pg_advisory_xact_lock(1616,2727);
  select cooldown_days,revision into cd,settings_revision from nova_evidence_private.train_settings where id=true for update;
  if (args->'settings'->>'revision')::int is distinct from settings_revision then raise exception 'Train settings changed. Reload settings before saving';end if;
  if coalesce(args->'settings'->>'cooldownDays','') !~ '^[0-9]{1,3}$' then raise exception 'Enter a whole number from 0 to 365 days';end if;
  new_cd:=(args->'settings'->>'cooldownDays')::int;if new_cd>365 then raise exception 'Enter a whole number from 0 to 365 days';end if;
  update nova_evidence_private.train_settings set cooldown_days=new_cd,revision=revision+1 where id=true;
  select display_name into author_name from nova_evidence_private.admin_identities where email=actor;
  insert into nova_evidence_private.train_audit(author,operation,details) values(coalesce(author_name,'Leadership'),'settings',jsonb_build_object('before',cd,'after',new_cd));
  return jsonb_build_object('cooldownDays',new_cd,'settingsRevision',settings_revision+1);
 end if;
 select cooldown_days,revision into cd,settings_revision from nova_evidence_private.train_settings where id=true;
 w:=(args->>'week')::date;if w is null or extract(isodow from w)<>1 then raise exception 'Choose a Monday as the start of the schedule';end if;
 select * into rec from nova_evidence_private.train_weeks where week=w;
 if action='train-load' then
  with scores as (select distinct on(s.player_key,s.metric,s.period_type,s.period_start) s.* from nova_evidence_private.published_scores s join nova_evidence_private.batches b on b.id=s.batch_id where b.state='approved' and s.period_start between w-7 and w-2 order by s.player_key,s.metric,s.period_type,s.period_start,s.published_at desc,s.id desc), totals as (
   select player_key,coalesce(max(score) filter(where metric='vs' and period_type='week' and period_start=w-7),case when count(*) filter(where metric='vs' and period_type='day')=6 then sum(score) filter(where metric='vs' and period_type='day') end) vs,max(score) filter(where metric='donations' and period_type='week' and period_start=w-7) donations from scores group by player_key
  ) select coalesce(jsonb_agg(jsonb_build_object('key',p.key,'name',p.payload->>'name','rank',p.payload->>'allianceRank','vs',s.vs,'donations',s.donations,'lastTrain',(select max(t.week+(x->>'day')::int) from nova_evidence_private.train_weeks t cross join lateral jsonb_array_elements(coalesce(nova_evidence_private.train_effective(t.published,t.week,today)->'rows','[]')) x where x->>'playerKey'=p.key and x->>'status'='completed' and coalesce((x->>'slot')::int,1)=1)) order by p.payload->>'name'),'[]') into roster from transfer_private.portal_records p left join totals s on s.player_key=p.key where p.kind='players' and lower(p.payload->>'alliance')='nvsp' and coalesce(p.payload->>'deleted','false')<>'true';
  select coalesce(jsonb_agg(x||jsonb_build_object('date',t.week+(x->>'day')::int,'author',t.author) order by t.week desc,(x->>'day')::int),'[]') into hist from nova_evidence_private.train_weeks t cross join lateral jsonb_array_elements(coalesce(nova_evidence_private.train_effective(t.published,t.week,today)->'rows','[]')) x;
  return jsonb_build_object('revision',coalesce(rec.revision,0),'draft',case when rec.published is null then rec.draft else nova_evidence_private.train_effective(rec.draft,w,today,rec.published) end,'published',nova_evidence_private.train_effective(rec.published,w,today),'players',roster,'history',hist,'cooldownDays',cd,'settingsRevision',settings_revision,'trainSlots',2,'canConfigure',exists(select 1 from nova_evidence_private.hub_staff where email=actor and role='master' and status='active'));
 end if;
 if action not in ('train-save','train-publish') then raise exception 'Unknown train action';end if;
 -- Serialize all train mutations, including overlapping weeks/cooldowns.
 perform pg_advisory_xact_lock(1616,2727);
 select cooldown_days into cd from nova_evidence_private.train_settings where id=true;
 select * into rec from nova_evidence_private.train_weeks where week=w for update;
 if coalesce((args->>'revision')::int,-1)<>coalesce(rec.revision,0) then raise exception 'Another leader updated this week. Reload before saving';end if;
 d:=args->'draft';
 if coalesce(d->>'mode','') not in ('hold','win','manual') or coalesce(jsonb_typeof(d->'rows'),'')<>'array' or jsonb_array_length(d->'rows')<>14 or coalesce(d->>'schemaVersion','')<>'2' then raise exception 'Reload the Hub: both Awards and Rotation trains are required for all seven days';end if;
 result:='[]';
 for idx in 0..13 loop
  r:=d->'rows'->idx;day_idx:=idx/2;sl:=idx%2+1;pd:=w+day_idx;k:=nullif(r->>'playerKey','');
  if (r->>'day')::int is distinct from day_idx or (r->>'slot')::int is distinct from sl or coalesce(r->>'status','') not in ('scheduled','completed','excused','no-show') or length(coalesce(r->>'reason',''))>1000 or coalesce(r->>'award','')='' or length(r->>'award')>80 then raise exception 'Invalid train row';end if;
  if k is not null then
   select payload into p from transfer_private.portal_records where kind='players' and key=k and lower(payload->>'alliance')='nvsp' and coalesce(payload->>'deleted','false')<>'true';
   if p is null then raise exception 'Choose an active NvSP player';end if;
   if idx=0 and action='train-publish' and d->>'mode'='hold' then
    with readings as (select distinct on(s.period_type,s.period_start) s.* from nova_evidence_private.published_scores s join nova_evidence_private.batches b on b.id=s.batch_id where s.player_key=k and s.metric='vs' and b.state='approved' and s.period_start between w-7 and w-2 order by s.period_type,s.period_start,s.published_at desc,s.id desc)
    select coalesce(max(score) filter(where period_type='week' and period_start=w-7),case when count(*) filter(where period_type='day')=6 then sum(score) filter(where period_type='day') end) into vs_total from readings;
    if vs_total is null or vs_total<43200000 then raise exception 'Hold-week VS requires a confirmed previous-week total of at least 43,200,000';end if;
   end if;
   if sl=1 and day_idx>=5 and p->>'allianceRank' is distinct from 'R4' and (select x->>'playerKey' from jsonb_array_elements(coalesce(rec.published->'rows','[]')) x where (x->>'day')::int=day_idx and coalesce((x->>'slot')::int,1)=sl limit 1) is distinct from k then raise exception 'Weekend Awards trains require an R4';end if;
   if sl=1 then if k=any(used) then raise exception 'A player can only conduct one Awards train in this schedule';end if;used:=array_append(used,k);end if;
   if sl=1 and exists(select 1 from nova_evidence_private.train_weeks t cross join lateral jsonb_array_elements(coalesce(nova_evidence_private.train_effective(t.published,t.week,today)->'rows','[]')) x where t.week<>w and coalesce((x->>'slot')::int,1)=1 and x->>'playerKey'=k and x->>'status' in ('scheduled','completed') and abs((t.week+(x->>'day')::int)-pd)<cd) then raise exception 'This player has another train within the %-day cooldown',cd;end if;
   if action='train-publish' and btrim(coalesce(r->>'reason',''))='' then raise exception 'Add an award reason for each assigned conductor';end if;
   r:=r||jsonb_build_object('name',p->>'name');
  else r:=r||jsonb_build_object('name',null);if r->>'status'<>'scheduled' then raise exception 'Select a conductor before recording attendance';end if;end if;
  if r->>'status'='completed' and pd>((now() at time zone 'America/Los_Angeles')+interval '5 hours')::date then raise exception 'Future trains cannot be marked completed';end if;
  if nullif(r->>'backupKey','') is not null then
   select payload->>'name' into nm from transfer_private.portal_records where kind='players' and key=r->>'backupKey' and lower(payload->>'alliance')='nvsp';
   if nm is null or r->>'backupKey'=k then raise exception 'Choose a different NvSP member as backup';end if;r:=r||jsonb_build_object('backupName',nm);
  else r:=r||jsonb_build_object('backupName',null);end if;
  result:=result||jsonb_build_array(r);
 end loop;
 d:=jsonb_build_object('schemaVersion',2,'mode',d->>'mode','rows',result);
 select display_name into author_name from nova_evidence_private.admin_identities where email=actor;author_name:=coalesce(author_name,'Leadership');
 insert into nova_evidence_private.train_weeks(week,revision,draft,published,author) values(w,1,d,case when action='train-publish' then d end,author_name)
 on conflict(week) do update set revision=train_weeks.revision+1,draft=d,published=case when action='train-publish' then d else train_weeks.published end,author=author_name,updated_at=now();
 insert into nova_evidence_private.train_audit(week,author,operation,details) values(w,author_name,action,jsonb_build_object('before',to_jsonb(rec),'after',d));
 return jsonb_build_object('revision',coalesce(rec.revision,0)+1,'draft',d);
end $function$
;
commit;
