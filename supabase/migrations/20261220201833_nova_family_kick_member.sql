-- A kick is a single owner job. Never infer permission from the ban list,
-- and never turn a departure into a ban or a recurring rule.
begin;
set local lock_timeout='5s';
alter table nova_evidence_private.family_config add column can_kick boolean not null default false;
alter table nova_evidence_private.family_jobs drop constraint family_jobs_command_check,
 add constraint family_jobs_command_check check(command in ('rescan','rename','clear_nick','apply','set_role','ban','kick'));

-- Preserve the existing owner checks, private tickets, locks, grants and audit log.
do $patch$
declare
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 queue text:=pg_get_functiondef('nova_evidence_private.family_cleanup(jsonb)'::regprocedure);
 jobs text:=pg_get_functiondef('nova_evidence_private.family_job_service(text,jsonb)'::regprocedure);
 scan_at text:=$m$set last_scan=now(),$m$;
 read_at text:=$m$'canBan',cfg.can_ban,$m$;
 route_at text:=$m$if cmd in ('ban','set_role',$m$;
 queue_at text:=$m$if cmd='ban' then
   if not cfg.can_ban or cfg.bans_at is null or cfg.bans_at<now()-interval '5 minutes' or not a.reachable or a.protected$m$;
 auth_at text:=$m$job.command<>'ban' or (a.reachable and not a.protected and c.can_ban$m$;
 version_at text:=$m$job.command in ('ban','set_role')$m$;
 finish_at text:=$m$update nova_evidence_private.family_jobs set outcome=message where id=job.id;$m$;
begin
 if array_length(string_to_array(svc,scan_at),1) is distinct from 2
  or array_length(string_to_array(adm,read_at),1) is distinct from 2
  or array_length(string_to_array(adm,route_at),1) is distinct from 2
  or array_length(string_to_array(queue,queue_at),1) is distinct from 2
  or array_length(string_to_array(jobs,auth_at),1) is distinct from 2
  or array_length(string_to_array(jobs,version_at),1) is distinct from 2
  or array_length(string_to_array(jobs,finish_at),1) is distinct from 2
 then raise exception 'Review Nova Family scan and owner job dispatchers';end if;
 execute replace(svc,scan_at,scan_at||$m$can_kick=(args->'canKick' is not distinct from 'true'::jsonb),$m$);
 adm:=replace(adm,read_at,read_at||$m$'canKick',cfg.can_kick,$m$);
 execute replace(adm,route_at,$m$if cmd in ('kick','ban','set_role',$m$);
 -- Both actions must match the exact confirmed username and snowflake.
 execute replace(queue,queue_at,$m$if cmd in ('kick','ban') then
   if (cmd='kick' and (not cfg.can_kick or cfg.last_scan is null or cfg.last_scan<now()-interval '5 minutes'))
    or (cmd='ban' and (not cfg.can_ban or cfg.bans_at is null or cfg.bans_at<now()-interval '5 minutes'))
    or not a.reachable or a.protected$m$);
 jobs:=replace(jobs,auth_at,$m$job.command not in ('kick','ban') or (a.reachable and not a.protected
     and (case when job.command='kick' then c.can_kick else c.can_ban end)$m$);
 jobs:=replace(jobs,version_at,$m$job.command in ('kick','ban','set_role')$m$);
 -- The worker reports done only after a full scan verifies absence. Apply
 -- ordinary departure cleanup even during the two-minute new-arrival grace
 -- period. A newer join or changed account must never be marked as left.
 execute replace(jobs,finish_at,$m$if job.command='kick' and message='done' then
   if not job.started then return '{"ok":false}';end if;
   update nova_evidence_private.family_accounts f set state='left',player_key=null,revision=revision+1
    where f.id=job.subject and f.state<>'left' and f.revision=(job.details->>'revision')::int;
  end if;
  $m$||finish_at);
end $patch$;
commit;
