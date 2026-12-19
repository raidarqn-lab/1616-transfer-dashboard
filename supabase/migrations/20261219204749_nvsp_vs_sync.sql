-- Opt-in daily VS synchronization through the existing personal upload key.
-- Keep the existing ingestion path, including match rules, audit and role checks.
begin;
set local lock_timeout='2s';

create or replace function nova_evidence_private.vs_sync_upload(
 credential text, uploader uuid, item jsonb, recent integer
) returns jsonb language plpgsql security invoker set search_path='' as $body$
declare
 spec jsonb:=item->'vsSync';
 base text:=spec->>'base';
 doc jsonb:=case when base='' then item->'payload' else item->'snapshot' end;
 observed timestamptz;
 d date;
 current_day date:=(now() at time zone 'Etc/GMT+2')::date;
 prior jsonb;
 receipt jsonb;
 result jsonb;
 blocked jsonb:='{"accepted":0,"duplicates":0,"rejected":[{"index":1,"reason":"sync"}]}';
 ref text;
 batch text;
begin
 if jsonb_typeof(spec) is distinct from 'object' or base is null or
     (base<>'' and base !~ '^[0-9a-f-]{36}$') or
     doc->>'mode' is distinct from 'daily_rank' or
     lower(doc#>>'{context,alliance,alliance_abbr}') is distinct from 'nvsp' or
     coalesce(doc#>>'{context,server_id}','1616') <> '1616' or
     coalesce(doc->>'exported_at','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T.*(Z|[+-][0-9]{2}:[0-9]{2})$' or
     coalesce(spec->>'day','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or
     jsonb_typeof(doc->'records') is distinct from 'array' or doc->'records'='[]'::jsonb then
  return blocked;
 end if;
 observed:=(doc->>'exported_at')::timestamptz;
 d:=(spec->>'day')::date;
 if d not between current_day-1 and current_day or observed>now()+interval '60 seconds'
     or (observed at time zone 'Etc/GMT+2')::date not between d and d+1
     or extract(isodow from d)>6 or doc#>>'{context,day}' is distinct from extract(isodow from d)::int::text
     or doc#>>'{context,week_start}' is distinct from (d-extract(isodow from d)::int+1)::text then
  return blocked||'{"sync":"stale"}'::jsonb;
 end if;
 -- Use the score publisher's lock and batch identity, including across upload keys.
 ref:='VSD'||(array['MON','TUE','WED','THU','FRI','SAT'])[extract(isodow from d)::int]||'-'||to_char(d,'YYYYMMDD');
 perform pg_advisory_xact_lock(hashtextextended(ref,0));
 batch:='tool-vs-day-'||d::text||'-NvSP';
 select notes into prior from nova_evidence_private.batches where id=batch for update;
 if prior is not null then
  -- A lost response may be replayed. Only the exact latest applied document
  -- from this key can recover the receipt without consuming another list.
  select i.target into receipt from nova_evidence_private.data_inbox i
   where i.id=(prior->>'inboxId')::uuid and i.key_id=uploader and i.kind='daily_rank'
     and i.state='applied' and i.payload=doc and i.target->>'batchId'=batch
     and not (i.target ? 'stale' or i.target ? 'error');
  if found then
   return jsonb_build_object('accepted',1,'duplicates',0,'rejected','[]'::jsonb,'recovered',true,
    'revision',prior->>'inboxId','scores',jsonb_build_array(receipt||'{"index":1}'::jsonb));
  end if;
  if (prior->>'exportedAt')::timestamptz>=observed then
   return blocked||'{"sync":"stale"}'::jsonb;
  end if;
 end if;
 if base<>'' and base is distinct from prior->>'inboxId' then
  return blocked||'{"sync":"conflict"}'::jsonb;
 end if;
 if recent>=800 then return blocked||'{"sync":"limit"}'::jsonb;end if;
 -- Strip the envelope before reentering. Exactly one ordinary item is allowed.
 result:=public.data_inbox_upload(credential,jsonb_build_array(jsonb_build_object(
   'tool','NOVA Tracker VS','payload',doc)));
 if result->>'accepted'='1' then
  select notes into prior from nova_evidence_private.batches where id=batch;
  if (prior->>'exportedAt')::timestamptz=observed then
   update nova_evidence_private.data_inbox i set game_date=d
    where i.id=(prior->>'inboxId')::uuid and i.key_id=uploader and i.state='applied'
      and i.payload=doc and i.target->>'batchId'=batch;
   if found then result:=result||jsonb_build_object('revision',prior->>'inboxId');end if;
  end if;
 end if;
 return result;
end $body$;
revoke all on function nova_evidence_private.vs_sync_upload(text,uuid,jsonb,integer)
 from public,anon,authenticated,service_role;

-- The personal-key validation, staff permissions and item limits precede this branch.
do $patch$
declare
 src text:=pg_get_functiondef('public.data_inbox_upload(text,jsonb)'::regprocedure);
 marker text:=$m$if recent+jsonb_array_length(items)>1000 then raise exception 'Daily upload limit reached';end if;$m$;
begin
 if strpos(src,'nova_evidence_private.vs_sync_upload(')>0 then return;end if;
 if array_length(string_to_array(src,marker),1)<>2 or
    strpos(split_part(src,marker,1),'where key_id=k.id and uploaded_at>now()')=0 or
    strpos(split_part(src,marker,1),'k.staff_email')=0 then
  raise exception 'Review upload permission and rate checks before enabling VS sync';
 end if;
 execute replace(src,marker,$m$if jsonb_array_length(items)=1 and items->0 ? 'vsSync' then
  return nova_evidence_private.vs_sync_upload(upload_key,k.id,items->0,recent);
 end if;
 $m$||marker);
end $patch$;

-- Only the dates of the latest processed NvSP tool submission for the requested
-- week. No player, account, key, inbox ID or opponent data is returned.
create or replace function nova_evidence_private.vs_sync_status(args jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $body$
declare w date; stamp jsonb;
begin
 if not exists(select from nova_evidence_private.hub_staff where email=lower(args->>'staffEmail')
   and status='active' and (role='master' or (role='r4' and alliances ? 'NvSP'))) then
  raise exception 'Access denied';
 end if;
 w:=(args->>'week')::date;
 if w is null or extract(isodow from w)<>1 then raise exception 'Choose a Monday';end if;
 select jsonb_build_object('day',b.game_date,'observedAt',(b.notes->>'exportedAt')::timestamptz,
   'importedAt',i.handled_at,'partial',coalesce((i.target->>'skipped')::int,0)
    +coalesce((i.target->>'unmatched')::int,0)+coalesce((i.target->>'keptHigher')::int,0)>0)
 into stamp
 from generate_series(0,5) as days(n)
 join nova_evidence_private.batches b on b.id='tool-vs-day-'||(w+n)::text||'-NvSP'
 join nova_evidence_private.data_inbox i on i.id=(b.notes->>'inboxId')::uuid
 where i.kind='daily_rank' and i.state='applied' and i.target->>'batchId'=b.id
   and i.target->>'alliance'='NvSP' and i.target->>'periodStart'=(w+n)::text
   and i.handled_at is not null and not (i.target ? 'error' or i.target ? 'stale')
 order by i.handled_at desc limit 1;
 return jsonb_build_object('week',w,'latest',stamp);
end $body$;
revoke all on function nova_evidence_private.vs_sync_status(jsonb) from public,anon,authenticated,service_role;

do $route$
declare src text:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure); patched text;
begin
 if has_function_privilege('anon','public.nova_hub_store(text,jsonb)','execute') or
    has_function_privilege('authenticated','public.nova_hub_store(text,jsonb)','execute') then
  raise exception 'Review Hub dispatcher grants';
 end if;
 if strpos(src,'nova_evidence_private.vs_sync_status(')>0 then return;end if;
 patched:=regexp_replace(src,'\mbegin\M',$new$begin
 if action='hub-content-list' and args->>'kind'='vs-sync-status' then
  return nova_evidence_private.vs_sync_status(args);
 end if;$new$,'i');
 if src=patched then raise exception 'Review Hub dispatcher';end if;
 execute patched;
end $route$;
commit;
