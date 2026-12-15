-- Automatic score import from tool uploads (Alliance Duel days and weekly donations).
-- Lists uploaded into nova_evidence_private.data_inbox with exact player IDs are published at once, no review step.
-- Screenshot import and the score editors stay unchanged. Rules:
--  * daily_rank -> vs/day (VS day 1-6 = Monday-Saturday of the upload week, server time UTC-2),
--    donation_weekly_rank -> donations/week (Monday), NvSP 1616 members only.
--  * Players are matched by uid (portal player key or sourceUid). Unknown uids are skipped and counted.
--  * One batch per period and alliance (tool-...). A newer upload of the same list replaces older tool values.
--  * A score saved by screenshot or editor is replaced only by a higher tool value (scores only grow during a
--    period, so a lower value is an earlier reading). The row then belongs to the tool batch, so a later
--    screenshot review reports a conflict instead of undoing it.
--  * Batches use provenance 'manual_score_entry' (like the editors: no screenshots, no Drive archive);
--    notes.toolUpload marks them.
begin;

create or replace function nova_evidence_private.inbox_publish_scores(item_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 it nova_evidence_private.data_inbox; ctx jsonb; exported timestamptz; server_day date; monday date;
 metric_ text; period_ text; start_ date; ref_ text; tag_ text; server_ text; day_ integer; batch_ text;
 b nova_evidence_private.batches; r jsonb; p transfer_private.portal_records; s nova_evidence_private.published_scores;
 uid_ text; score_ bigint; rank_ integer;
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
  select * into p from transfer_private.portal_records where kind='players' and (key=uid_ or payload->>'sourceUid'=uid_)
   and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null and coalesce(payload->>'status','')<>'deleted'
   order by (key=uid_) desc limit 1;
  if p.key is null or (metric_='donations' and (nova_evidence_private.canonical_alliance_tag(p.payload->>'alliance') is distinct from 'NvSP' or p.payload->>'server' is distinct from '1616')) then
   unmatched:=unmatched+1;continue;
  end if;
  select * into s from nova_evidence_private.published_scores where player_key=p.key and metric=metric_ and period_type=period_ and period_start=start_ for update;
  if s.id is null then
   insert into nova_evidence_private.published_scores(batch_id,player_key,player_name,alliance,server,metric,period_type,period_start,score,source_rank,reviewed_by)
   values(batch_,p.key,coalesce(nullif(p.payload->>'name',''),r->>'player_name'),tag_,server_,metric_,period_,start_,score_,rank_,it.uploaded_by);
   added:=added+1;
  elsif s.batch_id=batch_ or s.batch_id like 'tool-%' or score_>s.score then
   if s.score=score_ and s.batch_id=batch_ and s.source_rank is not distinct from rank_ then same:=same+1;continue;end if;
   if s.score=score_ then same:=same+1;else changed:=changed+1;end if;
   update nova_evidence_private.published_scores set batch_id=batch_,alliance=tag_,server=server_,score=score_,source_rank=rank_,
    reviewed_by=it.uploaded_by,published_at=clock_timestamp() where id=s.id;
  elsif score_=s.score then same:=same+1;
  else kept:=kept+1;
  end if;
 end loop;

 result:=jsonb_build_object('batchId',batch_,'metric',metric_,'period',period_,'periodStart',start_,'alliance',tag_,'server',server_,
  'added',added,'changed',changed,'same',same,'keptHigher',kept,'unmatched',unmatched,'skipped',skipped);
 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
  values(it.uploaded_by,'tool-score-import',batch_,result||jsonb_build_object('inboxId',it.id,'source',it.source,'exportedAt',exported));
 update nova_evidence_private.data_inbox set state='applied',handled_by='auto',handled_at=now(),target=result where id=it.id;
 return result;
end $$;
revoke all on function nova_evidence_private.inbox_publish_scores(uuid) from public,anon,authenticated;

-- Upload: same checks as before; score lists are published right after they are stored.
-- The answer lists per item what happened ('scores'); a failed publish leaves the upload pending with the error.
create or replace function public.data_inbox_upload(upload_key text, items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 k nova_evidence_private.data_upload_keys;
 item jsonb; payload jsonb; ctx jsonb; kind_ text; tool text; gd date; tm text; new_id uuid; pub jsonb;
 i integer:=0; accepted integer:=0; duplicates integer:=0; rejected jsonb:='[]'; scores jsonb:='[]'; recent integer;
begin
 if upload_key is null or upload_key !~ '^nvsp_[0-9a-f]{64}$' then raise exception 'Invalid upload key';end if;
 select * into k from nova_evidence_private.data_upload_keys
  where key_hash=encode(sha256(convert_to(upload_key,'UTF8')),'hex') for update;
 if k.id is null or k.revoked_at is not null or k.expires_at<now() then raise exception 'Invalid upload key';end if;
 perform 1 from nova_evidence_private.hub_staff
  where email=k.staff_email and status='active' and (role='master' or alliances ? 'NvSP') and coalesce(events,false);
 if not found then raise exception 'Invalid upload key';end if;
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 20
    or octet_length(items::text)>4000000 then raise exception 'Send 1 to 20 items, at most 4 MB';end if;
 select count(*) into recent from nova_evidence_private.data_inbox where key_id=k.id and uploaded_at>now()-interval '1 day';
 if recent+jsonb_array_length(items)>300 then raise exception 'Daily upload limit reached';end if;

 for item in select value from jsonb_array_elements(items) loop
  i:=i+1;
  payload:=case when jsonb_typeof(item->'payload')='object' then item->'payload' else item end;
  kind_:=payload->>'mode';
  if jsonb_typeof(payload) is distinct from 'object' or kind_ is null or kind_ !~ '^[a-z0-9_]{1,40}$'
     or jsonb_typeof(payload->'records') is distinct from 'array' or jsonb_array_length(payload->'records')>600
     or octet_length(payload::text)>1000000 then
   rejected:=rejected||jsonb_build_object('index',i,'reason','format');continue;
  end if;
  payload:=payload #- '{context,to_user}';
  ctx:=case when jsonb_typeof(payload->'context')='object' then payload->'context' else '{}' end;
  tool:=left(coalesce(nullif(trim(item->>'tool'),''),nullif(trim(payload->>'source'),''),''),80);
  tm:=case when upper(ctx->>'team') in ('A','B') then upper(ctx->>'team') end;
  begin
   gd:=case
    when ctx->>'battle_date' ~ '^\d{4}-\d{2}-\d{2}$' then (ctx->>'battle_date')::date
    when payload->>'exported_at' ~ '^\d{4}-\d{2}-\d{2}T' then (((payload->>'exported_at')::timestamptz at time zone 'UTC')-interval '3 hours')::date
   end;
  exception when others then gd:=null;
  end;
  new_id:=null;
  insert into nova_evidence_private.data_inbox(kind,source,key_id,uploaded_by,game_date,team,payload,payload_hash)
   values(kind_,tool,k.id,k.staff_email,gd,tm,payload,encode(sha256(convert_to(payload::text,'UTF8')),'hex'))
   on conflict (alliance,payload_hash) do nothing returning id into new_id;
  if new_id is null then duplicates:=duplicates+1;continue;end if;
  accepted:=accepted+1;
  if kind_ in ('daily_rank','donation_weekly_rank') then
   begin
    pub:=nova_evidence_private.inbox_publish_scores(new_id);
    scores:=scores||jsonb_build_object('index',i)||coalesce(pub,'{}');
   exception when others then
    update nova_evidence_private.data_inbox set target=jsonb_build_object('error',left(sqlerrm,200)) where id=new_id;
    scores:=scores||jsonb_build_object('index',i,'error',left(sqlerrm,200));
   end;
  end if;
 end loop;
 update nova_evidence_private.data_upload_keys set last_used_at=now() where id=k.id;
 return jsonb_build_object('accepted',accepted,'duplicates',duplicates,'rejected',rejected,'scores',scores);
end $$;
revoke all on function public.data_inbox_upload(text,jsonb) from public;
grant execute on function public.data_inbox_upload(text,jsonb) to anon,authenticated;

commit;
