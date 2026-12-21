begin;
set local lock_timeout='2s';
-- Extend the authenticated status read only. Keep the existing staff and Monday checks.
do $upgrade$
declare
  f regprocedure := 'nova_evidence_private.vs_sync_status(jsonb)'::regprocedure;
  src text := pg_get_functiondef(f);
  anchor text := $old$return jsonb_build_object('week',w,'latest',stamp);$old$;
  addition text := $new$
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
$new$;
begin
 if strpos(src,'observedOpponent')>0 then return;end if;
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=f) <> 'ff4b85af74717472fa9899ac37cc7537'
    or strpos(src,anchor)=0 or has_function_privilege('anon',f,'execute')
    or has_function_privilege('authenticated',f,'execute') then
  raise exception 'Unexpected VS status implementation or grants. Review before applying.';
 end if;
 execute replace(src,anchor,addition);
end $upgrade$;
commit;
