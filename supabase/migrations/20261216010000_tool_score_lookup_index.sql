-- Fix for 20261215220000: a list with several players whose portal key is not their game uid still hit the 3 s
-- upload timeout (57014). For each of them the fallback lookup by payload->>'sourceUid' was planned on the
-- partial index portal_vs_active_player_identity and filtered all ~24,000 player records (about 0.3 s each).
-- The fallback now uses that index's own expression, coalesce(nullif(sourceUid,''),key), which finds the
-- same players in milliseconds. Nothing else changes. A timed-out upload stored nothing, so there is nothing
-- to publish again: the tool simply uploads the list again.
begin;

create or replace function nova_evidence_private.inbox_publish_scores(item_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 it nova_evidence_private.data_inbox; ctx jsonb; exported timestamptz; server_day date; monday date;
 metric_ text; period_ text; start_ date; ref_ text; tag_ text; server_ text; day_ integer; batch_ text;
 b nova_evidence_private.batches; r jsonb; p transfer_private.portal_records; s nova_evidence_private.published_scores;
 uid_ text; score_ bigint; rank_ integer;
 ins jsonb:='[]'; upd jsonb:='[]'; seen text[]:='{}';
 added integer:=0; changed integer:=0; same integer:=0; kept integer:=0; unmatched integer:=0; skipped integer:=0;
 result jsonb;
begin
 select * into it from nova_evidence_private.data_inbox where id=item_id and state='pending' for update;
 if it.id is null or it.kind not in ('daily_rank','donation_weekly_rank') then return null;end if;
 ctx:=case when jsonb_typeof(it.payload->'context')='object' then it.payload->'context' else '{}' end;
 if coalesce(it.payload->>'exported_at','') !~ '^\d{4}-\d{2}-\d{2}T' then raise exception 'Missing exported_at';end if;
 exported:=(it.payload->>'exported_at')::timestamptz;
 server_day:=((exported at time zone 'UTC')-interval '2 hours')::date;
 monday:=server_day-(extract(isodow from server_day)::integer-1);
 tag_:=nova_evidence_private.canonical_alliance_tag(coalesce(ctx->'alliance'->>'alliance_abbr',it.payload->>'tag'));
 if coalesce(tag_,'')='' then raise exception 'Missing alliance';end if;

 if it.kind='daily_rank' then
  day_:=case when coalesce(ctx->>'day',it.payload->>'day','') ~ '^[1-6]$' then coalesce(ctx->>'day',it.payload->>'day')::integer end;
  if day_ is null then raise exception 'VS day must be 1 to 6';end if;
  start_:=monday+day_-1;
  if start_>server_day then start_:=start_-7;end if;
  metric_:='vs';period_:='day';
  ref_:='VSD'||(array['MON','TUE','WED','THU','FRI','SAT'])[day_]||'-'||to_char(start_,'YYYYMMDD');
 else
  if tag_<>'NvSP' then raise exception 'Donations are limited to NvSP';end if;
  start_:=monday;metric_:='donations';period_:='week';ref_:='DNW-'||to_char(start_,'YYYYMMDD');
 end if;

 -- Alliance server: NvSP is 1616; otherwise the most common current server of the matched players,
 -- else the server last saved for this alliance.
 if tag_='NvSP' then server_:='1616';
 else
  select x.payload->>'server' into server_ from jsonb_array_elements(it.payload->'records') e(v)
   join transfer_private.portal_records x on x.kind='players' and x.payload->>'sourceUid'=e.v->>'uid'
   where nova_evidence_private.canonical_alliance_tag(x.payload->>'alliance')=tag_ and x.payload->>'server' ~ '^[0-9]{1,6}$'
   group by 1 order by count(*) desc limit 1;
  if server_ is null then
   select server into server_ from nova_evidence_private.published_scores where alliance=tag_ and server ~ '^[0-9]{1,6}$' order by period_start desc,published_at desc limit 1;
  end if;
  if server_ is null then raise exception 'Unknown alliance server';end if;
 end if;

 perform pg_advisory_xact_lock(hashtextextended(ref_,0));
 batch_:='tool-'||metric_||'-'||period_||'-'||start_::text||'-'||tag_;
 select * into b from nova_evidence_private.batches where id=batch_ for update;
 if b.id is not null and (b.notes->>'exportedAt')::timestamptz>exported then
  result:=jsonb_build_object('batchId',batch_,'metric',metric_,'period',period_,'periodStart',start_,'alliance',tag_,'stale',true);
  update nova_evidence_private.data_inbox set state='applied',handled_by='auto',handled_at=now(),target=result where id=it.id;
  return result;
 end if;
 if b.id is null then
  insert into nova_evidence_private.batches(id,bounty_reference,game_date,provenance,state,notes,manifest,reviewed_by,reviewed_at,points_awarded)
  values(batch_,ref_,start_,'manual_score_entry','approved',
   jsonb_build_object('toolUpload',true,'staffEmail',it.uploaded_by,'source',it.source,'inboxId',it.id,'exportedAt',exported),'[]',it.uploaded_by,now(),0);
 else
  update nova_evidence_private.batches set notes=coalesce(notes,'{}')||jsonb_build_object('staffEmail',it.uploaded_by,'source',it.source,'inboxId',it.id,'exportedAt',exported),
   reviewed_by=it.uploaded_by,reviewed_at=now() where id=batch_;
 end if;

 for r in select value from jsonb_array_elements(it.payload->'records') loop
  uid_:=r->>'uid';
  if coalesce(uid_,'') !~ '^[0-9]{6,20}$' or coalesce(r->>'score','') !~ '^[0-9]{1,12}$' then skipped:=skipped+1;continue;end if;
  score_:=(r->>'score')::bigint;
  rank_:=case when coalesce(r->>'rank','') ~ '^[0-9]{1,5}$' and (r->>'rank')::integer between 1 and 10000 then (r->>'rank')::integer end;
  -- Portal player key first, then the source uid. The fallback is written like the index
  -- portal_vs_active_player_identity, so the planner can use it (a plain sourceUid filter made it
  -- scan every player for each list row: about 0.3 s per player whose key is not the game uid).
  select * into p from transfer_private.portal_records where kind='players' and key=uid_
   and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null and coalesce(payload->>'status','')<>'deleted';
  if p.key is null then
   select * into p from transfer_private.portal_records where kind='players' and coalesce(nullif(payload->>'sourceUid',''),key)=uid_
    and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null and coalesce(payload->>'status','')<>'deleted'
   limit 1;
  end if;
  if p.key is null or (metric_='donations' and (nova_evidence_private.canonical_alliance_tag(p.payload->>'alliance') is distinct from 'NvSP' or p.payload->>'server' is distinct from '1616')) then
   unmatched:=unmatched+1;continue;
  end if;
  -- Same player twice in one list: the first (higher ranked) row counts.
  if p.key=any(seen) then same:=same+1;continue;end if;
  seen:=seen||p.key;
  select * into s from nova_evidence_private.published_scores where player_key=p.key and metric=metric_ and period_type=period_ and period_start=start_ for update;
  if s.id is null then
   ins:=ins||jsonb_build_object('k',p.key,'n',coalesce(nullif(p.payload->>'name',''),r->>'player_name'),'score',score_,'rank',rank_);
   added:=added+1;
  elsif s.batch_id=batch_ or s.batch_id like 'tool-%' or score_>s.score then
   if s.score=score_ and s.batch_id=batch_ and s.source_rank is not distinct from rank_ then same:=same+1;continue;end if;
   if s.score=score_ then same:=same+1;else changed:=changed+1;end if;
   upd:=upd||jsonb_build_object('id',s.id,'score',score_,'rank',rank_);
  elsif score_=s.score then same:=same+1;
  else kept:=kept+1;
  end if;
 end loop;

 -- One insert and one update for the whole list: the statement triggers on published_scores
 -- (train hold sync for VS days) then run once instead of once per player.
 if jsonb_array_length(ins)>0 then
  insert into nova_evidence_private.published_scores(batch_id,player_key,player_name,alliance,server,metric,period_type,period_start,score,source_rank,reviewed_by)
  select batch_,x.k,x.n,tag_,server_,metric_,period_,start_,x.score,x.rank,it.uploaded_by
  from jsonb_to_recordset(ins) x(k text,n text,score bigint,rank integer);
 end if;
 if jsonb_array_length(upd)>0 then
  update nova_evidence_private.published_scores ps set batch_id=batch_,alliance=tag_,server=server_,score=x.score,source_rank=x.rank,
   reviewed_by=it.uploaded_by,published_at=clock_timestamp()
  from jsonb_to_recordset(upd) x(id bigint,score bigint,rank integer) where ps.id=x.id;
 end if;

 result:=jsonb_build_object('batchId',batch_,'metric',metric_,'period',period_,'periodStart',start_,'alliance',tag_,'server',server_,
  'added',added,'changed',changed,'same',same,'keptHigher',kept,'unmatched',unmatched,'skipped',skipped);
 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
  values(it.uploaded_by,'tool-score-import',batch_,result||jsonb_build_object('inboxId',it.id,'source',it.source,'exportedAt',exported));
 update nova_evidence_private.data_inbox set state='applied',handled_by='auto',handled_at=now(),target=result where id=it.id;
 return result;
end $$;

revoke all on function nova_evidence_private.inbox_publish_scores(uuid) from public, anon, authenticated;

commit;
