-- Apply after leadership-meeting-history.sql. All times are on the Hub server clock.
-- The date is the start day. Earlier end times roll over to the next day.
begin;
create or replace function nova_evidence_private.leadership_meeting_store(action text,args jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare
 who text:=lower(args->>'staffEmail');
 task text:=args->>'p_id';
 selected text:=args->>'p_meeting';
 draft jsonb:=args->'p_create';
 entry jsonb;
 expected integer;
 token uuid;
 checked boolean;
 note text;
 current_task nova_evidence_private.leadership_meeting_tasks;
 receipt nova_evidence_private.leadership_meeting_events;
 content jsonb;
 result jsonb;
begin
 -- staffEmail is set only by the verified Hub gateway.
 perform 1 from nova_evidence_private.hub_staff h
 where h.email=who and h.status='active' and not coalesce(h.access_suspended,false)
 and (h.role='master' or (h.role='r4' and h.alliances ? 'NvSP')) for share;
 if not found or args->>'alliance' is distinct from 'NvSP'
    or action is null or action not in ('hub-content-list','hub-content-save') then
  return '{"error":"Access denied"}'::jsonb;
 end if;
 if action='hub-content-save' then
  if coalesce(args->>'p_request','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
   return '{"error":"Invalid request identifier."}'::jsonb;
  end if;
  token:=(args->>'p_request')::uuid;
  if draft is not null then
   if task is not null or args->>'p_done' is not null or args->>'p_comment' is not null
      or jsonb_typeof(draft) <> 'object' or octet_length(draft::text)>524288
      or jsonb_typeof(draft->'title') is distinct from 'string'
      or draft->>'title' !~ '[^[:space:]]' or length(draft->>'title')>160
      or coalesce(draft->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or jsonb_typeof(draft->'notes') is distinct from 'array'
      or jsonb_typeof(draft->'items') is distinct from 'array' then
    return '{"error":"Invalid meeting."}'::jsonb;
   end if;
   begin
    perform (draft->>'date')::date;
   exception when datetime_field_overflow or invalid_datetime_format then
    return '{"error":"Invalid meeting date."}'::jsonb;
   end;
   -- Omit both fields on untimed records. Do not invent a midnight timestamp.
   if (draft ? 'start' or draft ? 'end') and (
       coalesce(draft->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(draft->>'end','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or draft->>'start'=draft->>'end') then
    return '{"error":"Enter different start and end times in HH:MM server time."}'::jsonb;
   end if;
   if jsonb_array_length(draft->'notes')>32 or jsonb_array_length(draft->'items')>80
      or (draft->'notes'='[]'::jsonb and draft->'items'='[]'::jsonb) then
    return '{"error":"Invalid number of notes or tasks."}'::jsonb;
   end if;
   for entry in select value from jsonb_array_elements(draft->'notes') loop
    if jsonb_typeof(entry)<>'array' then return '{"error":"Invalid note."}'::jsonb; end if;
    if jsonb_array_length(entry)<>2 or jsonb_typeof(entry->0)<>'string' or jsonb_typeof(entry->1)<>'string'
       or length(entry->>0)>160 or length(entry->>1)>8000 or entry->>1 !~ '[^[:space:]]' then
     return '{"error":"Invalid note."}'::jsonb;
    end if;
   end loop;
   for entry in select value from jsonb_array_elements(draft->'items') loop
    if jsonb_typeof(entry->'title') is distinct from 'string' or entry->>'title' !~ '[^[:space:]]'
       or jsonb_typeof(entry->'owner') is distinct from 'string' or jsonb_typeof(entry->'due') is distinct from 'string'
       or length(entry->>'title')>500 or length(entry->>'owner')>120 or length(entry->>'due')>120 then
     return '{"error":"Invalid assignment."}'::jsonb;
    end if;
   end loop;
   -- Generate stable item IDs on the server. The unique request is claimed in
   -- the same transaction as the record and its tasks, including after a retry.
   selected:=gen_random_uuid()::text;
   select jsonb_build_object('title',draft->>'title','date',draft->>'date','notes',draft->'notes',
    'items',coalesce(jsonb_agg(jsonb_build_object('title',v->>'title','owner',v->>'owner',
       'due',v->>'due','id',selected||'-'||n) order by n),'[]'::jsonb)) into content
    from jsonb_array_elements(draft->'items') with ordinality a(v,n);
   if draft ? 'start' then
    content:=content||jsonb_build_object('start',draft->>'start','end',draft->>'end');
   end if;
   insert into nova_evidence_private.leadership_meeting_content(id,data,created_by,creation_request)
    values(selected,content,who,token) on conflict (created_by,creation_request) do nothing;
   if found then
    insert into nova_evidence_private.leadership_meeting_tasks(id,meeting_id)
     select v->>'id',selected from jsonb_array_elements(content->'items') a(v);
   else
    select id,data into selected,content from nova_evidence_private.leadership_meeting_content
     where created_by=who and creation_request=token;
    if (content-'items')||jsonb_build_object('items',
         (select coalesce(jsonb_agg(v-'id' order by n),'[]'::jsonb)
          from jsonb_array_elements(content->'items') with ordinality a(v,n))) is distinct from draft then
     return '{"error":"Request already used."}'::jsonb;
    end if;
   end if;
  else
   -- Never let an omitted meeting on an old client change a newer meeting.
   selected:=coalesce(selected,'d26');
   if task is null or coalesce(args->>'p_version','') !~ '^[0-9]{1,9}$'
     or coalesce(jsonb_typeof(args->'p_done'),'null') not in ('boolean','null')
     or coalesce(jsonb_typeof(args->'p_comment'),'null') not in ('string','null') then
    return '{"error":"Invalid task update."}'::jsonb;
   end if;
   expected:=(args->>'p_version')::integer;
   checked:=(args->>'p_done')::boolean;
   note:=nullif(btrim(args->>'p_comment',E' \t\r\n'),'');
   if (checked is null)=(note is null) or length(note)>2000 then
    return '{"error":"Choose a status or enter a comment of up to 2000 characters."}'::jsonb;
   end if;
   select * into current_task from nova_evidence_private.leadership_meeting_tasks t
    where t.id=task and t.meeting_id=selected and exists
     (select from nova_evidence_private.leadership_meeting_content where id=selected) for update;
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
  end if;
 elsif selected is null then
  select id into selected from nova_evidence_private.leadership_meeting_content
   order by data->>'date' desc nulls last,data->>'start' desc nulls last,created_at desc,id desc limit 1;
 end if;

 -- Derive the archive and selected checklist from one statement snapshot.
 -- Comments and author resolution are restricted to that checklist.
 select jsonb_build_object('meeting_id',c.id,'meeting',c.data,
  'meetings',(select jsonb_agg(jsonb_build_object('id',m.id,'title',m.data->>'title','date',m.data->>'date',
    'start',m.data->>'start','end',m.data->>'end',
    'total',coalesce(s.total,0),'done',coalesce(s.done,0))
    order by m.data->>'date' desc nulls last,m.data->>'start' desc nulls last,m.created_at desc,m.id desc)
   from nova_evidence_private.leadership_meeting_content m left join
    (select meeting_id,count(*) total,count(*) filter(where done) done
      from nova_evidence_private.leadership_meeting_tasks group by meeting_id) s on s.meeting_id=m.id),
  'tasks',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'done',t.done,'version',t.version,
    'comments',coalesce((select jsonb_agg(jsonb_build_object('author',nova_evidence_private.admin_name(e.actor),
      'body',e.body,'created_at',e.created_at) order by e.version)
      from nova_evidence_private.leadership_meeting_events e
      where e.task_id=t.id and e.body is not null),'[]'::jsonb))
    order by length(t.id),t.id) from nova_evidence_private.leadership_meeting_tasks t
     where t.meeting_id=c.id),'[]'::jsonb)) into result
 from nova_evidence_private.leadership_meeting_content c where c.id=selected;
 return coalesce(result,'{"error":"Meeting unavailable."}'::jsonb);
end;
$$;
revoke all on function nova_evidence_private.leadership_meeting_store(text,jsonb) from public,anon,authenticated;
commit;
