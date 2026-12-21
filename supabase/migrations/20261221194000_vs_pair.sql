begin;
set local lock_timeout='2s';
-- Only reachable after normal personal-key, staff and quota checks.
create or replace function nova_evidence_private.vs_pair_upload(credential text,uploader uuid,spec jsonb,recent integer)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
 denied jsonb:='{"accepted":0,"duplicates":0,"rejected":[{"index":1,"reason":"pair"}]}';
 ok jsonb:='{"accepted":1,"duplicates":0,"rejected":[]}';
 d date:=(spec->>'day')::date;
 w date:=date_trunc('week',d::timestamp)::date;
 o nova_evidence_private.vs_opponents;
 own nova_evidence_private.data_inbox;
 rows_ jsonb:=spec->'records';
 stamp timestamptz;
 members jsonb;
 response jsonb;
 destination text;
 doc jsonb;
 receipt jsonb;
 n integer;
begin
 if d is null or d not between (now() at time zone 'Etc/GMT+2')::date-1 and (now() at time zone 'Etc/GMT+2')::date
 or d-w not between 0 and 5 or recent>=800 then return denied;end if;
 perform pg_advisory_xact_lock(hashtextextended('VSD'||(array['MON','TUE','WED','THU','FRI','SAT'])[d-w+1]||'-'||to_char(d,'YYYYMMDD'),0));
 perform pg_advisory_xact_lock(hashtextextended('vs-opponent:'||w::text,0));
 select * into o from nova_evidence_private.vs_opponents where week=w for update;
 if not found or lower(o.tag)='nvsp' or o.tag !~ '^[A-Za-z0-9]{1,12}$'
 or lower(o.tag) is distinct from lower(spec->>'tag') then return denied;end if;
 select i.* into own from nova_evidence_private.batches b join nova_evidence_private.data_inbox i
 on i.id::text=b.notes->>'inboxId' where b.id='tool-vs-day-'||d::text||'-NvSP'
 and i.id::text=spec->>'revision' and i.key_id=uploader and i.kind='daily_rank' and i.state='applied'
 and i.target->>'batchId'=b.id and i.game_date=d and i.payload#>>'{context,week_start}'=w::text
 and lower(i.payload#>>'{context,vs_opponent_tag}')=lower(o.tag) and i.payload->>'exported_at'=spec->>'at';
 if not found then return denied;end if;
 stamp:=(own.payload->>'exported_at')::timestamptz;
 if (stamp at time zone 'Etc/GMT+2')::date not between d and d+1 then return denied;end if;
 if rows_ is null then
  return ok||jsonb_build_object('pair',jsonb_build_object('tag',o.tag,'server',o.server,'revision',o.revision,'day',d));
 end if;
 if spec->>'server' is distinct from o.server::text or spec->>'rosterRevision' is distinct from o.revision::text
 or jsonb_typeof(rows_)<>'array' or octet_length(rows_::text)>250000 then return denied;end if;
 n:=jsonb_array_length(rows_);
 if n not between 1 and 150 or (select count(distinct r->>'uid') from jsonb_array_elements(rows_) r)<>n
 or exists(select from jsonb_array_elements(rows_) with ordinality t(r,pos)
 where jsonb_typeof(r->'uid') is distinct from 'string' or r->>'uid' !~ '^[0-9]{6,20}$'
 or jsonb_typeof(r->'player_name') is distinct from 'string' or length(trim(r->>'player_name')) not between 1 and 160
 or coalesce(r->>'score','') !~ '^[0-9]{1,12}$' or r->>'rank' is distinct from pos::text
 or r-array['uid','rank','score','player_name']<>'{}'::jsonb
 or exists(select from jsonb_array_elements(own.payload->'records') a where a->>'uid'=r->>'uid')) then return denied;end if;
 -- Never mark players absent just because the game returned fewer rows.
 select jsonb_agg(jsonb_build_object('uid',r->>'uid','name',r->>'player_name')) into members from jsonb_array_elements(rows_) r;
 if exists(select from jsonb_array_elements(members) m where not exists(
 select from jsonb_array_elements(o.roster->'members') a where a->>'uid'=m->>'uid')) then
  select members||coalesce(jsonb_agg(a),'[]') into members from jsonb_array_elements(o.roster->'members') a
   where a->>'rosterMissing' is distinct from 'true' and not exists(select from jsonb_array_elements(members) m where m->>'uid'=a->>'uid');
  response:=nova_evidence_private.vs_opponent_store('hub-content-save',jsonb_build_object('staffEmail',own.uploaded_by,
    'operation','import','week',w,'revision',o.revision,'createMissing',true,
    'roster',jsonb_build_object('vsRoster',1,'wz',o.server,'alliance',o.tag,'at',stamp,'members',members)));
  if response is null or response ? 'error' then raise exception 'Roster review required';end if;
 end if;
 if exists(select from jsonb_array_elements(rows_) r where
  (select count(*) from transfer_private.portal_records p where p.kind='players'
    and (p.key=r->>'uid' or p.payload->>'sourceUid'=r->>'uid')
    and coalesce(p.payload->>'deleted','false')<>'true' and nullif(p.payload->>'mergedInto','') is null
    and coalesce(p.payload->>'status','')<>'deleted')<>1)
 then raise exception 'Ambiguous contact';end if;
 destination:='tool-vs-day-'||d::text||'-'||o.tag;
 doc:=jsonb_build_object('mode','daily_rank','exported_at',spec->>'at','context',jsonb_build_object(
 'day',d-w+1,'week_start',w,'alliance',jsonb_build_object('alliance_abbr',o.tag)),'records',rows_);
 -- The generic score publisher can reassign a player. Refuse collisions and lower scores.
 if exists(select from jsonb_array_elements(rows_) r join transfer_private.portal_records p
 on p.kind='players' and (p.key=r->>'uid' or p.payload->>'sourceUid'=r->>'uid')
 join nova_evidence_private.published_scores s on s.player_key=p.key
 where s.metric='vs' and s.period_type='day' and s.period_start=d and
 (s.alliance is distinct from o.tag or s.server::text is distinct from o.server::text or s.score>(r->>'score')::bigint))
 then raise exception 'Score review required';end if;
 perform public.data_inbox_upload(credential,jsonb_build_array(jsonb_build_object('tool','NOVA Tracker VS','payload',doc)));
 select i.target into receipt from nova_evidence_private.batches b join nova_evidence_private.data_inbox i
 on i.id::text=b.notes->>'inboxId' where b.id=destination and i.key_id=uploader and i.payload=doc and i.state='applied'
 and i.target->>'batchId'=destination and i.target->>'server'=o.server::text and i.target->>'periodStart'=d::text
 and i.target->>'unmatched'='0' and i.target->>'skipped'='0' and i.target->>'keptHigher'='0'
 and (i.target->>'added')::int+(i.target->>'same')::int+(i.target->>'changed')::int=n;
 if not found then raise exception 'Unconfirmed score result';end if;
 update nova_evidence_private.data_inbox i set game_date=d from nova_evidence_private.batches b
 where b.id=destination and i.id::text=b.notes->>'inboxId' and i.game_date is distinct from d;
 return ok||jsonb_build_object('paired',n,'day',d,'tag',o.tag,'server',o.server);
exception when others then return denied;
end $fn$;
revoke all on function nova_evidence_private.vs_pair_upload(text,uuid,jsonb,integer) from public,anon,authenticated,service_role;
do $patch$
declare
 src text:=pg_get_functiondef('public.data_inbox_upload(text,jsonb)'::regprocedure);
 marker text:=$m$if jsonb_array_length(items)=1 and items->0 ? 'vsSync' then$m$;
begin
 if strpos(src,'nova_evidence_private.vs_pair_upload(')>0 then return;end if;
 if array_length(string_to_array(src,marker),1)<>2 then raise exception 'Review upload dispatcher';end if;
 execute replace(src,marker,$m$if jsonb_array_length(items)=1 and items->0 ? 'vsPair' then
  return nova_evidence_private.vs_pair_upload(upload_key,k.id,items->0->'vsPair',recent);
 end if;
 $m$||marker);
end $patch$;
commit;
