begin;
-- The meeting text, names and assignments are inserted privately, outside the website repository.
create table if not exists nova_evidence_private.leadership_meeting_content(
 id text primary key, data jsonb not null check(jsonb_typeof(data)='object')
);
create table if not exists nova_evidence_private.leadership_meeting_tasks(
 id text primary key, done boolean not null default false, version integer not null default 0
);
insert into nova_evidence_private.leadership_meeting_tasks(id)
 select 'd26-'||n from generate_series(1,13) n on conflict do nothing;

-- Append-only history doubles as the receipt for each submitted change.
create table if not exists nova_evidence_private.leadership_meeting_events(
 task_id text references nova_evidence_private.leadership_meeting_tasks(id) not null,
 version integer not null, actor text not null, request_id uuid not null,
 done boolean, body text check(length(body) between 1 and 2000),
 created_at timestamptz not null default clock_timestamp(),
 primary key(task_id,version), unique(actor,task_id,request_id),
 check((done is null) <> (body is null))
);
alter table nova_evidence_private.leadership_meeting_content enable row level security;
alter table nova_evidence_private.leadership_meeting_tasks enable row level security;
alter table nova_evidence_private.leadership_meeting_events enable row level security;
revoke all on nova_evidence_private.leadership_meeting_content,
 nova_evidence_private.leadership_meeting_tasks,nova_evidence_private.leadership_meeting_events
 from public,anon,authenticated;

-- staffEmail comes exclusively from the verified Hub gateway.
create or replace function nova_evidence_private.leadership_meeting_store(action text,args jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare
 who text:=lower(args->>'staffEmail');
 task text:=args->>'p_id';
 expected integer;
 token uuid;
 checked boolean;
 note text;
 current_task nova_evidence_private.leadership_meeting_tasks;
 receipt nova_evidence_private.leadership_meeting_events;
 content jsonb;
 result jsonb;
begin
 perform 1 from nova_evidence_private.hub_staff h
 where h.email=who and h.status='active' and not coalesce(h.access_suspended,false)
 and (h.role='master' or (h.role='r4' and h.alliances ? 'NvSP')) for share;
 if not found or args->>'alliance' is distinct from 'NvSP' then
  return '{"error":"Access denied"}'::jsonb;
 end if;
 select data into content from nova_evidence_private.leadership_meeting_content where id='d26' for share;
 if not found then return '{"error":"Meeting unavailable."}'::jsonb; end if;
 if action='hub-content-save' then
  if task is null or task !~ '^d26-([1-9]|1[0-3])$'
     or coalesce(args->>'p_version','') !~ '^[0-9]{1,9}$'
     or coalesce(args->>'p_request','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
     or coalesce(jsonb_typeof(args->'p_done'),'null') not in ('boolean','null')
     or coalesce(jsonb_typeof(args->'p_comment'),'null') not in ('string','null') then
   return '{"error":"Invalid task update."}'::jsonb;
  end if;
  expected:=(args->>'p_version')::integer;
  token:=(args->>'p_request')::uuid;
  checked:=(args->>'p_done')::boolean;
  note:=nullif(btrim(args->>'p_comment',E' \t\r\n'),'');
  if (checked is null)=(note is null) or length(note)>2000 then
   return '{"error":"Choose a status or enter a comment of up to 2000 characters."}'::jsonb;
  end if;
  select * into current_task from nova_evidence_private.leadership_meeting_tasks where id=task for update;
  if not found then return '{"error":"Unknown task."}'::jsonb; end if;
  select * into receipt from nova_evidence_private.leadership_meeting_events
   where actor=who and task_id=task and request_id=token;
  if found then
   if receipt.done is distinct from checked or receipt.body is distinct from note then
    return '{"error":"Request already used."}'::jsonb;
   end if;
  elsif current_task.version<>expected then
   return '{"error":"This task changed. Refresh and try again."}'::jsonb;
  else
   insert into nova_evidence_private.leadership_meeting_events(task_id,version,actor,request_id,done,body)
   values(task,expected+1,who,token,checked,note);
   update nova_evidence_private.leadership_meeting_tasks
    set version=expected+1,done=coalesce(checked,done) where id=task;
  end if;
 elsif action is distinct from 'hub-content-list' then
  return '{"error":"Access denied"}'::jsonb;
 end if;
 select jsonb_agg(jsonb_build_object('id',t.id,'done',t.done,'version',t.version,
   'comments',coalesce((select jsonb_agg(jsonb_build_object('author',nova_evidence_private.admin_name(e.actor),
     'body',e.body,'created_at',e.created_at) order by e.version)
     from nova_evidence_private.leadership_meeting_events e
     where e.task_id=t.id and e.body is not null),'[]'::jsonb))
   order by length(t.id),t.id) into result
 from nova_evidence_private.leadership_meeting_tasks t where t.id like 'd26-%';
 return jsonb_build_object('meeting',content,'tasks',result);
end;
$$;
revoke all on function nova_evidence_private.leadership_meeting_store(text,jsonb) from public,anon,authenticated;

-- Preserve the existing service-only entry point and unrelated routes.
do $$
declare definition text;patched text;
begin
 if has_function_privilege('anon','public.nova_hub_store(text,jsonb)','execute')
 or has_function_privilege('authenticated','public.nova_hub_store(text,jsonb)','execute') then
  raise exception 'Expected a service-only Hub gateway';
 end if;
 definition:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('leadership_meeting_store' in definition)=0 then
  patched:=regexp_replace(definition,'\mbegin\M',E'begin\n if action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''leadership-meeting'' then return nova_evidence_private.leadership_meeting_store(action,args);end if;','i');
  if patched=definition then raise exception 'Unexpected Hub gateway definition';end if;
  execute patched;
 end if;
end;
$$;
commit;
