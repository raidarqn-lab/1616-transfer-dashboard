-- Tool uploads (NOVA Tracker) for PvE events go straight into the Events history, like VS and donations:
--   marshall -> event_mail 'mg'     (Marshall's Guard mail; rank 1 is the MVP, as in the existing mails)
--   zombie   -> event_mail 'siege'  (Zombie Siege mail; waves, power, level)
--   boss_NN  -> event_standings 'boss' (server ranking of Code Boss 39/64/87, NvSP rows only)
-- Mails go through import_event_mail, so its checks (ranks, totals, MVP) apply unchanged.
-- A mail that is already saved (same mail time to the second, or the same mail id) is not saved twice.
-- Code Boss: one tool snapshot per code and server day; a newer upload replaces an older one of the same day.
-- Street Rush and Meteorite: the tool has no structured lists yet, so nothing changes there.
begin;

create or replace function nova_evidence_private.inbox_publish_events(item_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 it nova_evidence_private.data_inbox; ctx jsonb; exported timestamptz; day_ date; tag_ text; ev text;
 rows_ jsonb; n integer; total_ bigint; sh integer; sh_assumed boolean:=false; code_ text; mail_ text;
 existing text; prev timestamptz; listed integer; result jsonb;
begin
 select * into it from nova_evidence_private.data_inbox where id=item_id and state='pending' for update;
 if it.id is null or it.kind not in ('marshall','zombie','boss_39','boss_64','boss_87') then return null;end if;
 ctx:=case when jsonb_typeof(it.payload->'context')='object' then it.payload->'context' else '{}' end;
 if coalesce(it.payload->>'exported_at','') !~ '^\d{4}-\d{2}-\d{2}T' then raise exception 'Missing exported_at';end if;
 exported:=(it.payload->>'exported_at')::timestamptz;
 day_:=(exported at time zone 'Etc/GMT+2')::date;
 if jsonb_typeof(it.payload->'records') is distinct from 'array' or jsonb_array_length(it.payload->'records')=0 then
  raise exception 'No records';
 end if;
 if exists(select from jsonb_array_elements(it.payload->'records') r
   where coalesce(r->>'uid','') !~ '^[0-9]{6,20}$' or coalesce(r->>'rank','') !~ '^[0-9]{1,5}$'
      or coalesce(r->>'score','') !~ '^[0-9]{1,15}$' or nullif(btrim(r->>'player_name'),'') is null) then
  raise exception 'Every row needs uid, player_name, rank and score';
 end if;
 perform pg_advisory_xact_lock(1616,227);

 if it.kind in ('marshall','zombie') then
  ev:=case it.kind when 'marshall' then 'mg' else 'siege' end;
  tag_:=nova_evidence_private.canonical_alliance_tag(coalesce(ctx->'alliance'->>'alliance_abbr',it.payload->>'tag'));
  if tag_ is distinct from 'NvSP' then raise exception 'Only NvSP mails';end if;
  select mail into existing from nova_evidence_private.event_mail
   where kind=ev and (mail=ctx->>'mail_uid' or date_trunc('second',received)=date_trunc('second',exported)) limit 1;
  if existing is not null then
   result:=jsonb_build_object('event',ev,'day',day_,'saved',false,'reason','already saved');
  else
   mail_:=case when coalesce(ctx->>'mail_uid','') ~ '^[0-9a-f]{32}$' then ctx->>'mail_uid'
     else md5('nova-tool:'||ev||':'||(it.payload->>'exported_at')) end;
   if ev='siege' then
    -- The stronghold level is in the mail but not in the tool list yet: use the tool value when sent,
    -- otherwise the level of the latest saved Siege mail.
    if coalesce(ctx->>'stronghold',it.payload->>'stronghold','') ~ '^[0-9]{1,2}$' then
     sh:=coalesce(ctx->>'stronghold',it.payload->>'stronghold')::integer;
    else
     select stronghold into sh from nova_evidence_private.event_mail where kind='siege' order by received desc limit 1;
     sh_assumed:=true;
    end if;
    if coalesce(sh,0)<1 then raise exception 'Missing stronghold level';end if;
   end if;
   select jsonb_agg(jsonb_build_object('player_uid',r->>'uid','player_name',btrim(r->>'player_name'),
     'source_rank',(r->>'rank')::integer,
     'damage',case when ev='mg' then (r->>'score')::bigint end,
     'attacks',case when ev='mg' then (r->>'attacks')::integer end,
     'mvp',case when ev='mg' then case when (r->>'rank')::integer=1 then 1 else 0 end end,
     'wave',case when ev='siege' then (r->>'score')::integer end,
     'power',case when ev='siege' then (r->>'power')::bigint end,
     'level',case when ev='siege' then (r->>'level')::integer end) order by (r->>'rank')::integer),
     count(*),sum((r->>'score')::bigint)
    into rows_,n,total_ from jsonb_array_elements(it.payload->'records') r;
   perform nova_evidence_private.import_event_mail(jsonb_build_array(jsonb_build_object(
    'mail',mail_,'kind',ev,'received',exported,'day',day_,'count',n,'total',total_,
    'stronghold',case when ev='siege' then sh end,'rows',rows_)));
   result:=jsonb_build_object('event',ev,'day',day_,'saved',true,'players',n)
    ||case when ev='siege' then jsonb_build_object('stronghold',sh,'strongholdAssumed',sh_assumed) else '{}' end;
  end if;

 else
  code_:=substr(it.kind,6);
  if coalesce(ctx->>'boss_code',code_)<>code_ then raise exception 'Code Boss does not match the list';end if;
  if coalesce(ctx->>'server_id','1616')<>'1616' then raise exception 'Only server 1616';end if;
  listed:=jsonb_array_length(it.payload->'records');
  select jsonb_agg(jsonb_build_object('uid',r->>'uid','name',btrim(r->>'player_name'),'tag','NvSP',
     'rank',(r->>'rank')::integer,'score',(r->>'score')::bigint) order by (r->>'rank')::integer),count(*)
   into rows_,n from jsonb_array_elements(it.payload->'records') r
   where nova_evidence_private.canonical_alliance_tag(r->>'alliance_tag')='NvSP';
  if coalesce(n,0)=0 then
   result:=jsonb_build_object('event','boss','code',code_::integer,'day',day_,'saved',false,'reason','no NvSP players');
  else
   mail_:=md5('nova-tool:boss:'||code_||':'||day_::text);
   select received into prev from nova_evidence_private.event_standings where mail=mail_;
   if prev is not null and prev>exported then
    result:=jsonb_build_object('event','boss','code',code_::integer,'day',day_,'saved',false,'reason','newer list saved');
   else
    insert into nova_evidence_private.event_standings(mail,kind,received,day,meta,rows)
    values(mail_,'boss',exported,day_,
     jsonb_build_object('code',code_::integer,'source','tool','scope','server','listed',listed),rows_)
    on conflict(mail) do update set received=excluded.received,meta=excluded.meta,rows=excluded.rows;
    result:=jsonb_build_object('event','boss','code',code_::integer,'day',day_,'saved',true,'players',n,'replaced',prev is not null);
   end if;
  end if;
 end if;

 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
  values(it.uploaded_by,'tool-event-import',it.kind||' '||day_::text,result||jsonb_build_object('inboxId',it.id,'source',it.source,'exportedAt',exported));
 update nova_evidence_private.data_inbox set state='applied',handled_by='auto',handled_at=now(),target=result where id=it.id;
 return result;
end $$;
revoke all on function nova_evidence_private.inbox_publish_events(uuid) from public,anon,authenticated;

create or replace function nova_evidence_private.inbox_publish_auto(item_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare k text;
begin
 select kind into k from nova_evidence_private.data_inbox where id=item_id;
 if k in ('daily_rank','donation_weekly_rank') then return nova_evidence_private.inbox_publish_scores(item_id);end if;
 return nova_evidence_private.inbox_publish_events(item_id);
end $$;
revoke all on function nova_evidence_private.inbox_publish_auto(uuid) from public,anon,authenticated;

-- Upload: publish the event kinds right after storing them, like the score lists.
do $patch$
declare
 src text:=pg_get_functiondef('public.data_inbox_upload(text,jsonb)'::regprocedure);
 old_kinds text:=$m$if kind_ in ('daily_rank','donation_weekly_rank') then$m$;
 old_call text:=$m$pub:=nova_evidence_private.inbox_publish_scores(new_id);$m$;
begin
 if position('inbox_publish_auto(' in src)>0 then return;end if;
 if (length(src)-length(replace(src,old_kinds,'')))/length(old_kinds)<>1
  or (length(src)-length(replace(src,old_call,'')))/length(old_call)<>1 then
  raise exception 'Review data_inbox_upload before patching';
 end if;
 src:=replace(src,old_kinds,$m$if kind_ in ('daily_rank','donation_weekly_rank','marshall','zombie','boss_39','boss_64','boss_87') then$m$);
 src:=replace(src,old_call,$m$pub:=nova_evidence_private.inbox_publish_auto(new_id);$m$);
 execute src;
end $patch$;
revoke all on function public.data_inbox_upload(text,jsonb) from public;
grant execute on function public.data_inbox_upload(text,jsonb) to anon,authenticated;

-- Uploads that arrived before this change.
do $backfill$
declare d record;
begin
 for d in select id from nova_evidence_private.data_inbox
  where state='pending' and kind in ('marshall','zombie','boss_39','boss_64','boss_87') order by uploaded_at,id loop
  begin
   perform nova_evidence_private.inbox_publish_events(d.id);
  exception when others then
   update nova_evidence_private.data_inbox set target=jsonb_build_object('error',left(sqlerrm,200)) where id=d.id;
  end;
 end loop;
end $backfill$;

commit;
