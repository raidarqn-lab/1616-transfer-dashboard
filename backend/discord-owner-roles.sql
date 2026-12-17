-- Pin manual administration to the existing sole active account owner.
-- A later grant of accounts_manage cannot transfer this authority.
begin;
alter table nova_evidence_private.family_config add column owner_email text;
do $pin$
declare email_value text;
begin
 select email into strict email_value from nova_evidence_private.hub_staff
 where role='master' and status='active' and accounts_manage;
 update nova_evidence_private.family_config set owner_email=email_value where singleton;
end $pin$;
alter table nova_evidence_private.family_config alter column owner_email set not null;
alter table nova_evidence_private.family_accounts add column role_ids jsonb not null default '[]',add column reachable boolean not null default false;
alter table nova_evidence_private.family_jobs drop constraint family_jobs_command_check,
 add constraint family_jobs_command_check check(command in ('rescan','rename','clear_nick','apply','set_role'));

do $patch$
declare
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 queue text:=pg_get_functiondef('nova_evidence_private.family_cleanup(jsonb)'::regprocedure);
 jobs text:=pg_get_functiondef('nova_evidence_private.family_job_service(text,jsonb)'::regprocedure);
 scan_marker text:=$m$  end loop;
  update nova_evidence_private.family_accounts f set state='left'$m$;
 dispatch text:=$m$if cmd in ('rename','clear_nick','apply','rescan','progress')$m$;
 auth text:=$m$and accounts_manage) into owner_access$m$;
 qauth text:=$m$and accounts_manage) then return$m$;
 jauth text:=$m$and h.accounts_manage and c.singleton$m$;
 lookup text:=$m$if a.player_key is not null then$m$;
 member_check text:=$m$if not found or a.protected or a.state='left'$m$;
 begin_check text:=$m$and a.id=job.subject and not a.protected and a.state<>'left'$m$;
begin
 if array_length(string_to_array(svc,scan_marker),1)<>2 or array_length(string_to_array(adm,dispatch),1)<>2
  or array_length(string_to_array(adm,auth),1)<>2 or array_length(string_to_array(queue,qauth),1)<>2
  or array_length(string_to_array(jobs,jauth),1)<>2 or array_length(string_to_array(queue,lookup),1)<>2
  or array_length(string_to_array(queue,member_check),1)<>2 or array_length(string_to_array(jobs,begin_check),1)<>2
  then raise exception 'Review role administration dispatchers';end if;
 execute replace(svc,scan_marker,$m$   update nova_evidence_private.family_accounts set role_ids=coalesce(m->'role_ids','[]'),
    reachable=coalesce((m->>'reachable')::boolean,false),revision=revision+1
    where id=m->>'id' and (role_ids,reachable) is distinct from (coalesce(m->'role_ids','[]'),coalesce((m->>'reachable')::boolean,false));
$m$||scan_marker);
 adm:=replace(adm,auth,$m$and email=(select owner_email from nova_evidence_private.family_config where singleton) $m$||auth);
 execute replace(adm,dispatch,$m$if cmd in ('set_role','rename','clear_nick','apply','rescan','progress')$m$);
 queue:=replace(queue,qauth,$m$and email=(select owner_email from nova_evidence_private.family_config where singleton) $m$||qauth);
 queue:=replace(queue,member_check,$m$if not found or (a.protected and cmd<>'set_role') or a.state='left'$m$);
 -- Exact IDs and the reviewed permission bits bind a single add or remove.
 -- The five automatic roles keep their grant/deny workflow for ordinary accounts.
 queue:=replace(queue,lookup,$m$if cmd='set_role' then
   if not a.reachable or jsonb_typeof(body->'change'->'grant') is distinct from 'boolean'
    or not exists(select from jsonb_array_elements(cfg.catalog) r where
      r->'ownerAssignable'='true'::jsonb and r->'integration'='false'::jsonb and r->'aboveBot'='false'::jsonb
      and (a.protected or r->'managed'='false'::jsonb)
      and r->>'id'=body->'change'->>'roleId' and r->>'name'=body->'change'->>'name'
      and r->>'permissions'=body->'change'->>'permissions'
      and (r->'privileged'='false'::jsonb or body->'change'->'confirmed'='true'::jsonb)
      and (a.role_ids ? (r->>'id')) is distinct from (body->'change'->>'grant')::boolean)
    then return '{"invalid":true}';end if;
  elsif a.player_key is not null then$m$);
 execute queue;
 jobs:=replace(jobs,jauth,jauth||$m$ and c.owner_email=h.email$m$);
 jobs:=replace(jobs,begin_check,$m$and a.id=job.subject and a.state<>'left'
     and (case when job.command='set_role' then a.reachable else not a.protected end)$m$);
 execute replace(jobs,$m$and (a.player_key is null or exists($m$,$m$and (job.command='set_role' or a.player_key is null or exists($m$);
end $patch$;
commit;
