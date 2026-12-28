-- Preserve the existing security-invoker ACL and refuse to overwrite unrelated changes.
do $guard$
begin
 if not exists (select from pg_proc where oid='nova_evidence_private.vs_sync_status(jsonb)'::regprocedure
   and not prosecdef and md5(replace(prosrc,chr(13),'')) in ('deac5a12c0a74c088eb575b8cf3e9c37','4c085b7f00b71a797a35264cb0e350bc')) then
   raise exception 'Unexpected VS status definition. Review the active migration first.';
 end if;
end $guard$;
CREATE OR REPLACE FUNCTION nova_evidence_private.vs_sync_status(args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
 w date; stamp jsonb;
 game_day date:=((now() at time zone 'UTC')-interval '2 hours')::date;
 scout_live jsonb:='{}'::jsonb;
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
 
 -- Keep the latest tagged observation even when another operator submits ordinary JSON.
 -- Bound the lookup by the existing (alliance,state,uploaded_at) inbox index.
 -- Only current, unfinished NvSP standings. The signed importer validates the
 -- alliance before storing VS. Final scores and Tracker metadata remain independent.
 if game_day between w and w+5 then
   select coalesce(jsonb_object_agg(t.period_type,jsonb_build_object(
     'date',t.period_start,'observedAt',s.observed_at,'importedAt',s.received_at,
     'scores',(select jsonb_object_agg(r->>'uid',r->'score') from jsonb_array_elements(s.standings) r)
   )),'{}'::jsonb) into scout_live
   from (values ('day',game_day),('week',w)) t(period_type,period_start)
   cross join lateral (
     select b.observed_at,b.received_at,b.standings,b.final_duel,b.receipt
     from nova_scout_private.score_snapshots b
     join nova_scout_private.devices d on d.id=b.device_id and d.enabled
     join nova_scout_private.stats_publishers p on p.device_id=d.id and p.enabled
     where b.metric='vs' and b.server_id=1616
       and b.period_type=t.period_type and b.period_start=t.period_start
       and b.observed_at<=now()
     order by b.observed_at desc,b.received_at desc,b.fingerprint desc limit 1
   ) s
   where not s.final_duel and s.receipt @> '{"live":true,"status":200}'::jsonb
     and jsonb_array_length(s.standings) between 1 and 100;
 end if;
 return jsonb_build_object('week',w,'latest',stamp,'scoutLive',scout_live,'observedOpponent',(
   select i.payload #>> '{context,vs_opponent_tag}'
   from nova_evidence_private.data_inbox i
   where i.alliance='NvSP' and i.state='applied' and i.kind='daily_rank'
     and i.source='NOVA Tracker VS'
     and i.uploaded_at >= (w::timestamp at time zone 'Etc/GMT+2')
     and i.uploaded_at < ((w+7)::timestamp at time zone 'Etc/GMT+2')
     and i.game_date between w and w+5 and i.handled_at is not null
     and i.target->>'batchId'='tool-vs-day-'||i.game_date::text||'-NvSP'
     and i.target->>'alliance'='NvSP' and i.target->>'periodStart'=i.game_date::text
     and not (i.target ? 'error' or i.target ? 'stale')
     and i.payload #>> '{context,week_start}'=w::text
     and i.payload #>> '{context,vs_opponent_tag}' ~ '^[A-Z0-9]{1,12}$'
     and i.payload #>> '{context,vs_opponent_tag}' <> 'NVSP'
   order by i.uploaded_at desc,i.id desc limit 1
 ));

end $function$
;
