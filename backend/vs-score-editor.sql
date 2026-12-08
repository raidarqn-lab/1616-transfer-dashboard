begin;
create table if not exists nova_evidence_private.vs_daily_finals(
 game_date date not null,server text not null,alliance text not null,score bigint check(score between 0 and 999999999999),
 revision bigint not null default 1,updated_by text not null,updated_at timestamptz not null default now(),
 primary key(game_date,server,alliance)
);
create table if not exists nova_evidence_private.vs_score_changes(
 id bigint generated always as identity primary key,game_date date not null,server text not null,alliance text not null,
 player_key text,previous_score bigint,next_score bigint,reason text not null default '',actor text not null,changed_at timestamptz not null default now()
);
alter table nova_evidence_private.vs_daily_finals enable row level security;
alter table nova_evidence_private.vs_score_changes enable row level security;
revoke all on nova_evidence_private.vs_daily_finals,nova_evidence_private.vs_score_changes from public,anon,authenticated;

create or replace function nova_evidence_private.vs_score_editor(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor text:=lower(args->>'staffEmail');op text:=args->>'operation';day_ date;w date;tag_ text:=trim(args->>'alliance');server_ text:=args->>'server';k text:=args->>'playerKey';
 p transfer_private.portal_records;s nova_evidence_private.published_scores;b nova_evidence_private.batches;d nova_evidence_private.review_drafts;t nova_evidence_private.vs_daily_finals;
 version_ text;value_ bigint;source_ jsonb;row_ jsonb;page_rows jsonb;result jsonb;old_value bigint;batch_ text;code_ text;reason_ text:=trim(coalesce(args->>'reason',''));
begin
 if not exists(select 1 from nova_evidence_private.hub_staff where email=actor and status='active' and(role='master' or alliances ? 'NvSP')) then raise exception 'Access denied';end if;
 if action not in ('hub-content-list','hub-content-save') or op not in ('week','player','save-player','save-total') or (action='hub-content-list')<>(op in ('week','player')) then return jsonb_build_object('error','Unknown score operation.');end if;
 if coalesce(args->>'date',args->>'week','')!~'^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' then return jsonb_build_object('error','Choose a valid score date.');end if;
 day_:=coalesce(args->>'date',args->>'week')::date;w:=date_trunc('week',day_)::date;
 if extract(isodow from day_)>6 then return jsonb_build_object('error','VS daily scores run Monday to Saturday.');end if;
 if op='week' then
  select coalesce(jsonb_agg(jsonb_build_object('date',game_date,'server',server,'alliance',alliance,'score',score,'revision',revision,'updatedAt',updated_at,'updatedBy',nova_evidence_private.admin_name(updated_by))),'[]') into result from nova_evidence_private.vs_daily_finals where game_date between w and w+5;
  return jsonb_build_object('week',w,'finals',result);
 end if;
 if not ((tag_='NvSP' and server_='1616') or exists(select 1 from nova_evidence_private.vs_opponents where week=w and server::text=server_ and lower(tag_)=lower(vs_opponents.tag))) then return jsonb_build_object('error','This alliance is not part of the selected VS week.');end if;
 -- Use the saved spelling so one alliance cannot acquire separate totals through case changes.
 if not(tag_='NvSP' and server_='1616') then select v.tag into tag_ from nova_evidence_private.vs_opponents v where v.week=w;end if;
 if op='save-total' then
  if length(reason_)>500 then return jsonb_build_object('error','Keep the note within 500 characters.');end if;
  if args->>'score' is not null and args->>'score'!~'^[0-9]{1,12}$' then return jsonb_build_object('error','Enter a whole score from 0 to 999,999,999,999.');end if;
  value_:=(args->>'score')::bigint;
  perform pg_advisory_xact_lock(hashtextextended('vs-final:'||day_::text||':'||server_||':'||tag_,0));
  select * into t from nova_evidence_private.vs_daily_finals where game_date=day_ and server=server_ and alliance=tag_ for update;
  if coalesce(args->>'revision','')!~'^[0-9]+$' or coalesce(t.revision,0)<>(args->>'revision')::bigint then return jsonb_build_object('error','This daily total changed. Reopen it before saving.');end if;
  if t.game_date is not null and t.score is not distinct from value_ then return jsonb_build_object('ok',true,'revision',t.revision);end if;
  insert into nova_evidence_private.vs_daily_finals(game_date,server,alliance,score,revision,updated_by)values(day_,server_,tag_,value_,coalesce(t.revision,0)+1,actor)
  on conflict(game_date,server,alliance)do update set score=excluded.score,revision=excluded.revision,updated_by=actor,updated_at=now();
  insert into nova_evidence_private.vs_score_changes(game_date,server,alliance,previous_score,next_score,reason,actor)values(day_,server_,tag_,t.score,value_,reason_,actor);
  return jsonb_build_object('ok',true,'revision',coalesce(t.revision,0)+1);
 end if;
 select * into p from transfer_private.portal_records where kind='players' and key=k and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;
 if p.key is null then return jsonb_build_object('error','The player record is unavailable.');end if;
 select ps.* into s from nova_evidence_private.published_scores ps join nova_evidence_private.batches bs on bs.id=ps.batch_id where ps.player_key=k and ps.metric='vs' and ps.period_type='day' and ps.period_start=day_ and (bs.state='approved' or(bs.state='pending_review' and bs.notes->>'autoScoreSync'='1')) order by ps.published_at desc limit 1;
 if s.id is not null and (lower(s.alliance)<>lower(tag_) or s.server<>server_) then return jsonb_build_object('error','This score belongs to another alliance. Open the correct weekly roster.');end if;
 if s.id is null and not (
  (tag_='NvSP' and server_='1616' and (regexp_replace(lower(coalesce(p.payload->>'alliance','')),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire') or exists(select 1 from nova_evidence_private.published_scores ps where ps.player_key=k and ps.metric='vs' and ps.alliance='NvSP' and ps.server='1616' and ps.period_start between w and w+6)))
  or exists(select 1 from jsonb_array_elements(nova_evidence_private.vs_opponent_result(w)->'members') m where m->>'contactKey'=k and tag_<>'NvSP')
 ) then return jsonb_build_object('error','This player is not on the selected weekly roster.');end if;
 if s.batch_id is not null then select * into b from nova_evidence_private.batches where id=s.batch_id;select * into d from nova_evidence_private.review_drafts where batch_id=s.batch_id;end if;
 version_:=md5(jsonb_build_array(s.id,s.score,s.published_at,d.revision)::text);
 if op='save-player' then
  if coalesce(args->>'score','')!~'^[0-9]{1,12}$' or length(reason_)>500 then return jsonb_build_object('error','Enter a whole score from 0 to 999,999,999,999 and a note within 500 characters.');end if;
  value_:=(args->>'score')::bigint;
  if s.batch_id is not null then perform 1 from nova_evidence_private.batches where id=s.batch_id for update;end if;
  code_:='VSD'||(array['MON','TUE','WED','THU','FRI','SAT'])[extract(isodow from day_)::integer]||'-'||to_char(day_,'YYYYMMDD');
  perform pg_advisory_xact_lock(hashtextextended(code_,0));
  select ps.* into s from nova_evidence_private.published_scores ps where ps.player_key=k and ps.metric='vs' and ps.period_type='day' and ps.period_start=day_ order by ps.published_at desc limit 1 for update;
  if s.batch_id is not null then select * into d from nova_evidence_private.review_drafts where batch_id=s.batch_id for update;end if;
  if args->>'version' is distinct from md5(jsonb_build_array(s.id,s.score,s.published_at,d.revision)::text) then return jsonb_build_object('error','This score changed. Reopen it before saving.');end if;
  if s.id is not null and s.score=value_ then return jsonb_build_object('ok',true,'score',value_);end if;
  old_value:=s.score;batch_:=s.batch_id;
  if batch_ is null then
   batch_:='manual-vs-'||day_::text||'-'||md5(k);
   insert into nova_evidence_private.batches(id,bounty_reference,game_date,provenance,state,notes,manifest,reviewed_by,reviewed_at)
   values(batch_,code_,day_,'manual_score_entry','approved',jsonb_build_object('manualScoreEntry',true,'staffEmail',actor),'[]',actor,now());
   insert into nova_evidence_private.published_scores(batch_id,player_key,player_name,alliance,server,metric,period_type,period_start,score,reviewed_by)
   values(batch_,k,p.payload->>'name',tag_,server_,'vs','day',day_,value_,actor);
  else
   update nova_evidence_private.published_scores set score=value_,reviewed_by=actor,published_at=clock_timestamp() where id=s.id;
   -- Keep the source review in sync. Its version prevents a stale review from undoing this correction.
   if d.batch_id is not null then
    update nova_evidence_private.review_drafts set rows=(select jsonb_agg(case when x->>'playerKey'=k and x->>'excluded' is distinct from 'true' then x||jsonb_build_object('score',value_::text,'scoreChecked',true,'scoreResolved',true,'manualScore',true,'originalScore',coalesce(x->>'originalScore',x->>'score')) else x end order by ord) from jsonb_array_elements(d.rows) with ordinality e(x,ord)),revision=d.revision+1,updated_by=actor,updated_at=now() where batch_id=d.batch_id;
   end if;
  end if;
  insert into nova_evidence_private.vs_score_changes(game_date,server,alliance,player_key,previous_score,next_score,reason,actor)values(day_,server_,tag_,k,old_value,value_,reason_,actor);
  return jsonb_build_object('ok',true,'score',value_);
 end if;
 if d.batch_id is not null then
  select x into row_ from jsonb_array_elements(d.rows) x where x->>'playerKey'=k and x->>'excluded' is distinct from 'true' limit 1;
  if row_ is not null then select jsonb_agg(x) into page_rows from jsonb_array_elements(d.rows) x where x->>'page'=row_->>'page';source_:=jsonb_build_object('batchId',s.batch_id,'row',row_,'rows',page_rows);end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('from',previous_score,'to',next_score,'at',changed_at,'by',nova_evidence_private.admin_name(changes.actor),'note',reason) order by changed_at desc),'[]') into result from (select * from nova_evidence_private.vs_score_changes where game_date=day_ and player_key=k order by changed_at desc limit 10) changes;
 return jsonb_build_object('playerKey',k,'name',p.payload->>'name','date',day_,'alliance',tag_,'server',server_,'score',s.score,'version',version_,'source',source_,'changes',result);
end;$$;
revoke all on function nova_evidence_private.vs_score_editor(text,jsonb) from public,anon,authenticated;
-- Reuse the authenticated Hub endpoint. No access grants change.
do $$declare definition text;patched text;begin
 definition:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('nova_evidence_private.vs_score_editor' in definition)=0 then
  patched:=regexp_replace(definition,'\mbegin\M',E'begin\nif action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''vs-score-editor'' then return nova_evidence_private.vs_score_editor(action,args);end if;','i');
  if patched=definition then raise exception 'Unexpected Hub endpoint';end if;execute patched;
 end if;
 definition:=pg_get_functiondef('nova_evidence_private.queue_drive_archive()'::regprocedure);
 if position('manual_score_entry' in definition)=0 then
  patched:=replace(definition,'if new.state=''approved'' and','if new.provenance<>''manual_score_entry'' and new.state=''approved'' and');
  if patched=definition then raise exception 'Unexpected archive trigger';end if;execute patched;
 end if;
end $$;
commit;
