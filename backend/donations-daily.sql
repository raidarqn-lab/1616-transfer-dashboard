begin;
create table if not exists nova_evidence_private.donation_score_changes(
 id bigint generated always as identity primary key,game_date date not null,server text not null,alliance text not null,
 player_key text,previous_score bigint,next_score bigint,reason text not null default '',actor text not null,changed_at timestamptz not null default now()
);
alter table nova_evidence_private.donation_score_changes enable row level security;
revoke all on nova_evidence_private.donation_score_changes from public,anon,authenticated;
-- Guarded, idempotent additions to the existing upload and automatic publication rules.
do $patch$ declare source text;updated text;begin
 source:=pg_get_functiondef('nova_evidence_private.staff_score_upload(text,jsonb)'::regprocedure);
 if position('elsif ref ~ ''^DND-' in source)=0 then
  updated:=replace(source,'  else raise exception ''Invalid score period'';end if;',
   '  elsif ref ~ ''^DND-[0-9]{8}$'' then expected:=''DND-''||to_char(game,''YYYYMMDD'');'||chr(10)||'  else raise exception ''Invalid score period'';end if;');
  if updated=source then raise exception 'Upload validation changed; inspect before applying';end if;execute updated;
 end if;
 source:=pg_get_functiondef('nova_evidence_private.sync_review_scores(jsonb)'::regprocedure);
 if position('|DND)' in source)=0 then
  updated:=replace(source,'|VSW|DNW)-','|VSW|DNW|DND)-');
  if updated=source then raise exception 'Automatic score validation changed; inspect before applying';end if;execute updated;
 end if;
end $patch$;
create or replace function nova_evidence_private.donation_week(args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor text:=lower(args->>'staffEmail');w date;first_day date;last_day date;result jsonb;
begin
 if not nova_evidence_private.hub_reviewer(actor) then raise exception 'Access denied';end if;
 if coalesce(args->>'week','')!~'^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' then raise exception 'Choose a valid week';end if;
 w:=(args->>'week')::date;if extract(isodow from w)<>1 then raise exception 'Choose a Monday';end if;
 first_day:=least(w-7,current_date-29);last_day:=greatest(w+6,current_date);
 select coalesce(jsonb_agg(jsonb_build_object('key',p.key,'days',coalesce(s.days,'{}'::jsonb),'weeklyTotal',s.weekly_total)),'[]') into result
 from transfer_private.portal_records p
 left join lateral (
  select jsonb_object_agg(ps.period_start::text,ps.score) filter(where ps.period_type='day') as days,
   max(ps.score) filter(where ps.period_type='week' and ps.period_start=w) as weekly_total
  from nova_evidence_private.published_scores ps join nova_evidence_private.batches b on b.id=ps.batch_id
  where ps.player_key=p.key and ps.metric='donations' and ps.alliance='NvSP' and ps.server='1616'
   and ((ps.period_type='day' and (ps.period_start between w-7 and w+6 or ps.period_start between current_date-29 and current_date)) or (ps.period_type='week' and ps.period_start=w))
   and (b.state='approved' or(b.state='pending_review' and b.notes->>'autoScoreSync'='1'))
 ) s on true
 where p.kind='players' and coalesce(p.payload->>'deleted','false')<>'true' and nullif(p.payload->>'mergedInto','') is null and coalesce(p.payload->>'status','')<>'deleted'
  and nova_evidence_private.canonical_alliance_tag(p.payload->>'alliance')='NvSP' and p.payload->>'server'='1616';
 return jsonb_build_object('week',w,'today',current_date,'players',result);
end $$;
revoke all on function nova_evidence_private.donation_week(jsonb) from public,anon,authenticated;
create or replace function nova_evidence_private.donation_score_editor(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor text:=lower(args->>'staffEmail');op text:=args->>'operation';day_ date;w date;tag_ text:=trim(args->>'alliance');server_ text:=args->>'server';k text:=args->>'playerKey';
 p transfer_private.portal_records;s nova_evidence_private.published_scores;b nova_evidence_private.batches;d nova_evidence_private.review_drafts;
 version_ text;value_ bigint;source_ jsonb;row_ jsonb;page_rows jsonb;result jsonb;old_value bigint;batch_ text;code_ text;reason_ text:=trim(coalesce(args->>'reason',''));
begin
 if not exists(select 1 from nova_evidence_private.hub_staff where email=actor and status='active' and(role='master' or alliances ? 'NvSP')) then raise exception 'Access denied';end if;
 if action not in ('hub-content-list','hub-content-save') or op not in ('player','save-player') or (action='hub-content-list')<>(op='player') then return jsonb_build_object('error','Unknown score operation.');end if;
 if coalesce(args->>'date',args->>'week','')!~'^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' then return jsonb_build_object('error','Choose a valid score date.');end if;
 day_:=coalesce(args->>'date',args->>'week')::date;w:=date_trunc('week',day_)::date;
 if tag_ is distinct from 'NvSP' or server_ is distinct from '1616' then return jsonb_build_object('error','Donations are limited to NvSP members on 1616.');end if;
 select * into p from transfer_private.portal_records where kind='players' and key=k and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null and coalesce(payload->>'status','')<>'deleted';
 if p.key is null then return jsonb_build_object('error','The player record is unavailable.');end if;
 if nova_evidence_private.canonical_alliance_tag(p.payload->>'alliance') is distinct from 'NvSP' or p.payload->>'server' is distinct from '1616' then return jsonb_build_object('error','Choose a current NvSP member.');end if;
 select ps.* into s from nova_evidence_private.published_scores ps join nova_evidence_private.batches bs on bs.id=ps.batch_id where ps.player_key=k and ps.metric='donations' and ps.period_type='day' and ps.period_start=day_ and (bs.state='approved' or(bs.state='pending_review' and bs.notes->>'autoScoreSync'='1')) order by ps.published_at desc limit 1;
 if s.id is not null and (lower(s.alliance)<>lower(tag_) or s.server<>server_) then return jsonb_build_object('error','This score belongs to another alliance. Open the correct weekly roster.');end if;
 if s.batch_id is not null then select * into b from nova_evidence_private.batches where id=s.batch_id;select * into d from nova_evidence_private.review_drafts where batch_id=s.batch_id;end if;
 version_:=md5(jsonb_build_array(s.id,s.score,s.published_at,d.revision)::text);
 if op='save-player' then
  if coalesce(args->>'score','')!~'^[0-9]{1,12}$' or length(reason_)>500 then return jsonb_build_object('error','Enter a whole score from 0 to 999,999,999,999 and a note within 500 characters.');end if;
  value_:=(args->>'score')::bigint;
  if s.batch_id is not null then perform 1 from nova_evidence_private.batches where id=s.batch_id for update;end if;
  code_:='DND-'||to_char(day_,'YYYYMMDD');
  perform pg_advisory_xact_lock(hashtextextended(code_,0));
  select ps.* into s from nova_evidence_private.published_scores ps where ps.player_key=k and ps.metric='donations' and ps.period_type='day' and ps.period_start=day_ order by ps.published_at desc limit 1 for update;
  if s.batch_id is not null then select * into d from nova_evidence_private.review_drafts where batch_id=s.batch_id for update;end if;
  if args->>'version' is distinct from md5(jsonb_build_array(s.id,s.score,s.published_at,d.revision)::text) then return jsonb_build_object('error','This score changed. Reopen it before saving.');end if;
  if s.id is not null and s.score=value_ then return jsonb_build_object('ok',true,'score',value_);end if;
  old_value:=s.score;batch_:=s.batch_id;
  if batch_ is null then
   batch_:='manual-donations-'||day_::text||'-'||md5(k);
   insert into nova_evidence_private.batches(id,bounty_reference,game_date,provenance,state,notes,manifest,reviewed_by,reviewed_at)
   values(batch_,code_,day_,'manual_score_entry','approved',jsonb_build_object('manualScoreEntry',true,'staffEmail',actor),'[]',actor,now());
   insert into nova_evidence_private.published_scores(batch_id,player_key,player_name,alliance,server,metric,period_type,period_start,score,reviewed_by)
   values(batch_,k,p.payload->>'name',tag_,server_,'donations','day',day_,value_,actor);
  else
   update nova_evidence_private.published_scores set score=value_,reviewed_by=actor,published_at=clock_timestamp() where id=s.id;
   -- Keep the source review in sync. Its version prevents a stale review from undoing this correction.
   if d.batch_id is not null then
    update nova_evidence_private.review_drafts set rows=(select jsonb_agg(case when x->>'playerKey'=k and x->>'excluded' is distinct from 'true' then x||jsonb_build_object('score',value_::text,'scoreChecked',true,'scoreResolved',true,'manualScore',true,'originalScore',coalesce(x->>'originalScore',x->>'score')) else x end order by ord) from jsonb_array_elements(d.rows) with ordinality e(x,ord)),revision=d.revision+1,updated_by=actor,updated_at=now() where batch_id=d.batch_id;
   end if;
  end if;
  insert into nova_evidence_private.donation_score_changes(game_date,server,alliance,player_key,previous_score,next_score,reason,actor)values(day_,server_,tag_,k,old_value,value_,reason_,actor);
  return jsonb_build_object('ok',true,'score',value_);
 end if;
 if d.batch_id is not null then
  select x into row_ from jsonb_array_elements(d.rows) x where x->>'playerKey'=k and x->>'excluded' is distinct from 'true' limit 1;
  if row_ is not null then select jsonb_agg(x) into page_rows from jsonb_array_elements(d.rows) x where x->>'page'=row_->>'page';source_:=jsonb_build_object('batchId',s.batch_id,'row',row_,'rows',page_rows);end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('from',previous_score,'to',next_score,'at',changed_at,'by',nova_evidence_private.admin_name(changes.actor),'note',reason) order by changed_at desc),'[]') into result from (select * from nova_evidence_private.donation_score_changes where game_date=day_ and player_key=k order by changed_at desc limit 10) changes;
 return jsonb_build_object('playerKey',k,'name',p.payload->>'name','date',day_,'alliance',tag_,'server',server_,'score',s.score,'version',version_,'source',source_,'changes',result);
end;$$;
revoke all on function nova_evidence_private.donation_score_editor(text,jsonb) from public,anon,authenticated;

do $patch$ declare source text;updated text;begin
 source:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('nova_evidence_private.donation_score_editor' in source)=0 then
  updated:=regexp_replace(source,'\mbegin\M',E'begin\nif action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''donation-score-editor'' then if action=''hub-content-list'' and args->>''operation''=''week'' then return nova_evidence_private.donation_week(args);end if;return nova_evidence_private.donation_score_editor(action,args);end if;','i');
  if source=updated then raise exception 'Hub endpoint changed; inspect before applying';end if;execute updated;
 end if;
end $patch$;
commit;
