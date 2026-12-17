-- Single-member actions. Only the authenticated Hub owner can request a job.
begin;
alter table nova_evidence_private.family_accounts add column nickname text,add column global_name text;
create table nova_evidence_private.family_jobs (
 id uuid primary key default gen_random_uuid(), ticket uuid unique default gen_random_uuid(),
 actor text not null, subject text, command text not null check(command in ('rescan','rename','clear_nick','apply')),
 details jsonb not null, expires timestamptz not null default now()+interval '30 seconds',
 started boolean not null default false, outcome text
);
alter table nova_evidence_private.family_jobs enable row level security;
revoke all on nova_evidence_private.family_jobs from public,anon,authenticated;

create function nova_evidence_private.family_cleanup(args jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare cfg nova_evidence_private.family_config; a nova_evidence_private.family_accounts;
 job nova_evidence_private.family_jobs; cmd text:=args->>'command'; actor_email text:=lower(args->>'staffEmail');
 body jsonb:=args->'value'; entry jsonb;
begin
 if args->>'report' is distinct from 'discord-admin' or not exists(select from nova_evidence_private.hub_staff
  where email=actor_email and role='master' and status='active' and accounts_manage) then return '{"allowed":false}';end if;
 if cmd='progress' then
  select * into job from nova_evidence_private.family_jobs where id=(body->>'job')::uuid and actor=actor_email;
  return jsonb_build_object('outcome',coalesce(job.outcome,case when job.expires>now() then 'waiting' else 'expired' end));
 end if;
 select * into strict cfg from nova_evidence_private.family_config where singleton for update;
 if cfg.revision is distinct from (body->>'config')::int then return '{"conflict":true}';end if;
 if cmd<>'rescan' then
  select * into a from nova_evidence_private.family_accounts where id=args->>'id' for update;
  if not found or a.protected or a.state='left' or a.revision is distinct from (args->>'revision')::int
   then return '{"conflict":true}';end if;
  if a.player_key is not null then
   select value into entry from jsonb_array_elements(nova_evidence_private.family_players()||nova_evidence_private.family_departures())
    where value->>'key'=a.player_key;
   if entry is null or entry->>'version' is distinct from body->>'version' then return '{"conflict":true}';end if;
  end if;
  if jsonb_typeof(body->'change') is distinct from 'object' or length((body->'change')::text)>2048 or
    (cmd='rename' and (entry->>'name' is null or entry->>'name' is distinct from body->'change'->>'nick')) or
    (cmd='clear_nick' and a.nickname is null) then return '{"invalid":true}';end if;
 end if;
 delete from nova_evidence_private.family_jobs where expires<now()-interval '1 day';
 if exists(select from nova_evidence_private.family_jobs where expires>now() and outcome is null)
  then return '{"inProgress":true}';end if;
 insert into nova_evidence_private.family_jobs(actor,subject,command,details) values(actor_email,a.id,cmd,
  jsonb_build_object('revision',a.revision,'config',cfg.revision,'version',entry->>'version','change',body->'change'))
  returning * into job;
 insert into nova_evidence_private.family_log(actor,subject,event,detail) values(actor_email,a.id,cmd,job.details);
 perform net.http_post(url:='https://dycbjythqwumyzseskfh.supabase.co/functions/v1/nova-family',
  body:=jsonb_build_object('cleanup',job.ticket),timeout_milliseconds:=30000);
 return jsonb_build_object('queued',job.id);
end $$;
revoke all on function nova_evidence_private.family_cleanup(jsonb) from public,anon,authenticated;

-- The ticket never leaves the private database / worker connection. The public
-- job reference only lets the same owner see the outcome.
create function nova_evidence_private.family_job_service(op text,args jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare job nova_evidence_private.family_jobs; message text;
begin
 if op='take' then
  update nova_evidence_private.family_jobs set ticket=null where ticket=(args->>'cleanup')::uuid and expires>now()
   returning * into job;
  if not found then return '{"ok":false}';end if;
  return job.details||jsonb_build_object('ok',true,'job',job.id,'id',job.subject,'command',job.command);
 end if;
 select * into job from nova_evidence_private.family_jobs where id=(args->>'job')::uuid and ticket is null and outcome is null for update;
 if not found then return '{"ok":false}';end if;
 if op='authorize' then
  if job.started or job.expires<=clock_timestamp() or job.command='rescan' or not exists(
   select from nova_evidence_private.family_accounts a cross join nova_evidence_private.family_config c
    join nova_evidence_private.hub_staff h on h.email=job.actor
   where h.role='master' and h.status='active' and h.accounts_manage and c.singleton
    and c.revision=(job.details->>'config')::int and a.id=job.subject and not a.protected and a.state<>'left'
    and a.revision=(job.details->>'revision')::int and (a.player_key is null or exists(
     select from transfer_private.portal_records where kind='players' and key=a.player_key and revision::text=job.details->>'version')))
   then return '{"ok":false}';end if;
  update nova_evidence_private.family_jobs set started=true where id=job.id;
 elsif op='finish' then
  message:=args->>'outcome';
  if message is null or message not in ('done','stale','failed','unconfirmed') then return '{"ok":false}';end if;
  update nova_evidence_private.family_jobs set outcome=message where id=job.id;
  insert into nova_evidence_private.family_log(actor,subject,event,detail) values(job.actor,job.subject,message,jsonb_build_object('action',job.command));
 end if;
 return '{"ok":true}';
end $$;
revoke all on function nova_evidence_private.family_job_service(text,jsonb) from public,anon,authenticated;

-- Preserve existing dispatcher signatures, grants, review checks and scheduled jobs.
do $patch$
declare adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 a text:=$m$if cmd='check' then$m$; s text:=$m$if op='submit' then$m$;
 mark text:=$m$  end loop;
  update nova_evidence_private.family_accounts f set state='left'$m$;
begin
 if array_length(string_to_array(adm,a),1)<>2 or array_length(string_to_array(svc,s),1)<>2
   or array_length(string_to_array(svc,mark),1)<>2 then raise exception 'Review Nova Family dispatcher';end if;
 execute replace(adm,a,$m$if cmd in ('rename','clear_nick','apply','rescan','progress') then
  return nova_evidence_private.family_cleanup(args);
 end if;
 $m$||a);
 svc:=replace(svc,s,$m$if op in ('take','authorize','finish') then
  return nova_evidence_private.family_job_service(op,args);
 end if;
 $m$||s);
 execute replace(svc,mark,$m$   update nova_evidence_private.family_accounts set nickname=m->>'nickname',global_name=m->>'global_name',revision=revision+1
    where id=m->>'id' and (nickname,global_name) is distinct from (m->>'nickname',m->>'global_name');
$m$||mark);
end $patch$;
commit;
