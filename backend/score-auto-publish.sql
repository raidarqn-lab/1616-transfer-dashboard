begin;
-- Preserve the current endpoint chain and its grants; new helpers stay private.
do $$ declare source text; begin
 if to_regprocedure('nova_evidence_private.matching_before_auto_scores(text,jsonb)') is null then
  source:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
  execute replace(source,'public.nova_matching_store(', 'nova_evidence_private.matching_before_auto_scores(');
 end if;
end $$;

create or replace function nova_evidence_private.sync_review_scores(args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor text:=lower(args->>'staffEmail');b nova_evidence_private.batches;d nova_evidence_private.review_drafts;
 r jsonb;p transfer_private.portal_records;s nova_evidence_private.published_scores;
 metric_name text;period_name text;period_date date;tag text;problem text;i integer:=0;accepted integer:=0;pending integer:=0;
 kept text[]:='{}';blocked jsonb:='[]';before_scores jsonb;after_scores jsonb;pages integer;complete boolean;
begin
 if not nova_evidence_private.hub_reviewer(actor) then raise exception 'Access denied';end if;
 select * into b from nova_evidence_private.batches where id=args->>'batchId' for update;
 if b.id is null or b.state<>'pending_review' or b.bounty_reference !~ '^(VSD(MON|TUE|WED|THU|FRI|SAT)|VSW|DNW)-[0-9]{8}$' then raise exception 'This upload cannot save scores automatically';end if;
 perform pg_advisory_xact_lock(hashtextextended(b.bounty_reference,0));
 select * into d from nova_evidence_private.review_drafts where batch_id=b.id;
 if d.batch_id is null or jsonb_typeof(d.rows) is distinct from 'array' then raise exception 'Missing review';end if;
 pages:=coalesce(jsonb_array_length(b.manifest),0);
 if pages=0 or (select count(*) from nova_evidence_private.files where batch_id=b.id)<>pages then raise exception 'The screenshot set is incomplete';end if;
 metric_name:=case when left(b.bounty_reference,2)='VS' then 'vs' else 'donations' end;
 period_name:=case when substring(b.bounty_reference,3,1)='W' then 'week' else 'day' end;
 period_date:=case when period_name='week' then b.game_date-extract(isodow from b.game_date)::integer+1 else b.game_date end;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.player_key),'[]') into before_scores from nova_evidence_private.published_scores x where x.batch_id=b.id;
 for r in select value from jsonb_array_elements(d.rows) loop
  i:=i+1;
  if r->>'excluded'='true' then continue;end if;
  if coalesce(r->>'playerKey','')='' or r->>'playerChecked' is distinct from 'true' or r->>'allianceChecked' is distinct from 'true' or r->>'scoreChecked' is distinct from 'true'
    or coalesce(r->>'score','') !~ '^[0-9]{1,12}$'
    or (r->>'ocrScoreConflict'='true' and r->>'scoreResolved' is distinct from 'true')
    or (r->>'ocrRankConflict'='true' and r->>'rankResolved' is distinct from 'true')
    or (r->>'layoutUncertain'='true' and r->>'layoutChecked' is distinct from 'true')
    or (coalesce(r->>'rereadScore','')<>'' and r->>'rereadScore'<>r->>'score' and r->>'scoreResolved' is distinct from 'true') then pending:=pending+1;continue;end if;
  problem:=null;
  if coalesce(r->>'page','') !~ '^[0-9]{1,4}$' or (r->>'page')::integer not between 1 and pages then problem:='Check the source screenshot';end if;
  if (select count(*) from jsonb_array_elements(d.rows) q where q->>'excluded' is distinct from 'true' and (q->>'playerKey'=r->>'playerKey' or (coalesce(r->>'rank','0') ~ '^[1-9][0-9]*$' and q->>'rank'=r->>'rank')))>1 then problem:='Resolve the repeated player or position';end if;
  select * into p from transfer_private.portal_records where kind='players' and key=r->>'playerKey' and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;
  if p.key is null then problem:='Choose an existing player';end if;
  tag:=nova_evidence_private.canonical_alliance_tag(r->>'alliance');
  if coalesce(tag,'')='' or coalesce(r->>'allianceServer','') !~ '^[0-9]{1,6}$' or r->>'allianceSet' is distinct from 'true' then problem:='Check the player alliance';end if;
  if metric_name='donations' and (tag is distinct from 'NvSP' or r->>'allianceServer' is distinct from '1616' or nova_evidence_private.canonical_alliance_tag(p.payload->>'alliance') is distinct from 'NvSP' or p.payload->>'server' is distinct from '1616') then problem:='Choose a current NvSP member for this donation total.';end if;
  select * into s from nova_evidence_private.published_scores where player_key=r->>'playerKey' and metric=metric_name and period_type=period_name and period_start=period_date for update;
  if s.player_key is not null and s.batch_id<>b.id and (s.score<>(r->>'score')::bigint or s.alliance<>tag or s.server<>r->>'allianceServer') then problem:='A different result is already saved for this player on this date';end if;
  if problem is not null then blocked:=blocked||jsonb_build_array(jsonb_build_object('index',i-1,'message',problem));pending:=pending+1;continue;end if;
  kept:=array_append(kept,p.key);accepted:=accepted+1;
  insert into nova_evidence_private.published_scores(batch_id,player_key,player_name,alliance,server,metric,period_type,period_start,score,source_rank,reviewed_by)
  values(b.id,p.key,coalesce(nullif(p.payload->>'name',''),r->>'playerName',r->>'name'),tag,r->>'allianceServer',metric_name,period_name,period_date,(r->>'score')::bigint,case when coalesce(r->>'rank','') ~ '^[1-9][0-9]{0,8}$' then (r->>'rank')::integer end,actor)
  on conflict(player_key,metric,period_type,period_start) do update set player_name=excluded.player_name,alliance=excluded.alliance,server=excluded.server,score=excluded.score,source_rank=excluded.source_rank,reviewed_by=excluded.reviewed_by,published_at=now()
  where published_scores.batch_id=b.id and (published_scores.player_name,published_scores.alliance,published_scores.server,published_scores.score,published_scores.source_rank) is distinct from (excluded.player_name,excluded.alliance,excluded.server,excluded.score,excluded.source_rank);
 end loop;
 -- Edits/undo only reconcile scores owned by this upload. Other uploads are untouched.
 delete from nova_evidence_private.published_scores where batch_id=b.id and not(player_key=any(kept));
 select coalesce(jsonb_agg(to_jsonb(x) order by x.player_key),'[]') into after_scores from nova_evidence_private.published_scores x where x.batch_id=b.id;
 complete:=accepted>0 and pending=0 and not exists(select 1 from generate_series(1,pages) n where not exists(select 1 from jsonb_array_elements(d.rows) q where q->>'page'=n::text));
 update nova_evidence_private.batches set notes=coalesce(notes,'{}')||jsonb_build_object('autoScoreSync','1'),state=case when complete then 'approved' else 'pending_review' end,points_awarded=0,reviewed_by=actor,reviewed_at=now(),review_note=d.review_note where id=b.id;
 if before_scores is distinct from after_scores then
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail) values(actor,'sync-approved-scores',b.id,jsonb_build_object('revision',d.revision,'periodStart',period_date,'before',before_scores,'after',after_scores));
 end if;
 return jsonb_build_object('publishedCount',accepted,'pendingCount',pending,'blocked',blocked,'periodStart',period_date,'metric',metric_name,'state',case when complete then 'approved' else 'pending_review' end);
end $$;

create or replace function public.nova_matching_store(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;sync jsonb;b nova_evidence_private.batches;
begin
 if action='save-review' and args->>'autoPublish'='true' then
  if not nova_evidence_private.hub_reviewer(lower(args->>'staffEmail')) then raise exception 'Access denied';end if;
  select * into b from nova_evidence_private.batches where id=args->>'batchId' for update;
  -- Permit an in-flight edit to an upload that just completed automatically.
  if b.state='approved' and b.notes->>'autoScoreSync'='1' then update nova_evidence_private.batches set state='pending_review' where id=b.id;end if;
  result:=nova_evidence_private.matching_before_auto_scores(action,args);
  sync:=nova_evidence_private.sync_review_scores(args);
  return result||jsonb_build_object('scoreSync',sync);
 end if;
 return nova_evidence_private.matching_before_auto_scores(action,args);
end $$;

-- Published rows are approved independently of the remaining screenshot rows.
-- Only existing score-reading functions with this exact predicate are changed.
do $$ declare f record;source text;needle text:='\m(b|sb)\.state=''approved''';replacement text:='(\1.state=''approved'' or (\1.state=''pending_review'' and \1.notes->>''autoScoreSync''=''1''))';begin
 for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('nova_evidence_private','public') and p.prokind='f' and p.proname in ('player_daily_summary','vs_opponent_result','player_week_summary','bounty_before_hr','nova_matching_store_before_hardsave','matching_before_contact_create','nova_train_store') and p.prosrc like '%nova_evidence_private.published_scores%' and p.prosrc like '%b.state=''approved''%' and p.prosrc not like '%autoScoreSync%' loop
  source:=pg_get_functiondef(f.oid);execute regexp_replace(source,needle,replacement,'g');
 end loop;
end $$;

-- Rejecting unresolved evidence must not silently discard scores already accepted.
do $$ declare source text;begin
 if to_regprocedure('nova_evidence_private.score_before_auto_scores(text,jsonb)') is null then
  source:=pg_get_functiondef('public.nova_score_store(text,jsonb)'::regprocedure);
  execute replace(source,'public.nova_score_store(', 'nova_evidence_private.score_before_auto_scores(');
 end if;
end $$;
create or replace function public.nova_score_store(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if action='approve-review' and exists(select 1 from nova_evidence_private.batches where id=args->>'batchId' and bounty_reference like 'DN%') then
  if not nova_evidence_private.hub_reviewer(lower(args->>'staffEmail')) then raise exception 'Access denied';end if;
  if exists(select 1 from nova_evidence_private.review_drafts d cross join lateral jsonb_array_elements(d.rows) r left join transfer_private.portal_records p on p.kind='players' and p.key=r->>'playerKey' where d.batch_id=args->>'batchId' and r->>'excluded' is distinct from 'true' and (nova_evidence_private.canonical_alliance_tag(r->>'alliance') is distinct from 'NvSP' or r->>'allianceServer' is distinct from '1616' or p.key is null or nova_evidence_private.canonical_alliance_tag(p.payload->>'alliance') is distinct from 'NvSP' or p.payload->>'server' is distinct from '1616' or p.payload->>'deleted'='true' or nullif(p.payload->>'mergedInto','') is not null)) then raise exception 'Donations can only be recorded for current NvSP members. Correct the player matches first.';end if;
 end if;
 if action='reject-review' and exists(select 1 from nova_evidence_private.batches b join nova_evidence_private.published_scores s on s.batch_id=b.id where b.id=args->>'batchId' and b.notes->>'autoScoreSync'='1') then raise exception 'This upload has saved scores. Exclude unwanted rows in the review before rejecting it.';end if;
 return nova_evidence_private.score_before_auto_scores(action,args);
end $$;
revoke all on function nova_evidence_private.matching_before_auto_scores(text,jsonb),nova_evidence_private.score_before_auto_scores(text,jsonb),nova_evidence_private.sync_review_scores(jsonb) from public,anon,authenticated;
commit;
