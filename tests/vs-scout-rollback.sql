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
 
 -- Keep the latest tagged observation even when another operator submits ordinary JSON.
 -- Bound the lookup by the existing (alliance,state,uploaded_at) inbox index.
 return jsonb_build_object('week',w,'latest',stamp,'observedOpponent',(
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
