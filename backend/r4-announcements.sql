begin;
-- Private leadership posts are never stored in the member-site content table.
create table if not exists nova_evidence_private.r4_announcements (
 id uuid primary key,
 title text not null check(length(title) between 1 and 120),
 body text not null check(length(body) between 1 and 8000),
 priority text not null check(priority in ('normal','important','urgent')),
 pinned boolean not null default false,
 archived boolean not null default false,
 revision bigint not null default 1,
 created_at timestamptz not null default clock_timestamp(),
 created_by text not null,
 updated_at timestamptz not null default clock_timestamp(),
 updated_by text not null
);
alter table nova_evidence_private.r4_announcements enable row level security;
revoke all on nova_evidence_private.r4_announcements from public,anon,authenticated;

create or replace function nova_evidence_private.r4_announcement_json(p nova_evidence_private.r4_announcements,actor text,manage boolean) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'title',p.title,'body',p.body,'priority',p.priority,'pinned',p.pinned,'archived',p.archived,'revision',p.revision,
 'createdAt',p.created_at,'updatedAt',p.updated_at,'author',nova_evidence_private.admin_name(p.created_by),
 'updatedBy',nova_evidence_private.admin_name(p.updated_by),'canEdit',manage or p.created_by=actor)
$$;
revoke all on function nova_evidence_private.r4_announcement_json(nova_evidence_private.r4_announcements,text,boolean) from public,anon,authenticated;

create or replace function nova_evidence_private.r4_announcements_store(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail'); me nova_evidence_private.hub_staff;
 manage boolean; post_id uuid; expected bigint; op text:=args->>'operation';
 current_row nova_evidence_private.r4_announcements; saved nova_evidence_private.r4_announcements;
 title_ text; body_ text; priority_ text; pinned_ boolean; result jsonb;
begin
 select * into me from nova_evidence_private.hub_staff where email=actor and status='active' for share;
 if me.email is null or not(me.role='master' or me.alliances ? 'NvSP') then return jsonb_build_object('error','NvSP leadership access is required.');end if;
 if args->>'alliance' is distinct from 'NvSP' then return jsonb_build_object('error','These announcements are for NvSP leadership.');end if;
 manage:=me.role='master' or coalesce(me.announcements,false);
 if action='hub-content-list' then
  select coalesce(jsonb_agg(nova_evidence_private.r4_announcement_json(p,actor,manage) order by p.created_at desc),'[]'::jsonb)
  into result from nova_evidence_private.r4_announcements p;
  return jsonb_build_object('kind','r4-announcements','posts',result,'canPost',true);
 end if;
 if action is distinct from 'hub-content-save' or op is null or op not in ('save','archive','restore') then return jsonb_build_object('error','Unknown announcement action.');end if;
 if coalesce(args->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('error','Reopen the announcement editor.');end if;
 if coalesce(args->>'revision','') !~ '^[0-9]{1,15}$' then return jsonb_build_object('error','Reload announcements before saving.');end if;
 post_id:=(args->>'id')::uuid; expected:=(args->>'revision')::bigint;
 perform pg_advisory_xact_lock(hashtextextended('r4-announcement:'||post_id,0));
 select * into current_row from nova_evidence_private.r4_announcements where id=post_id for update;
 if current_row.id is not null and not(manage or current_row.created_by=actor) then return jsonb_build_object('error','Only the author or an announcements manager can change this post.');end if;
 if op='save' then
  if jsonb_typeof(args->'title') is distinct from 'string' or jsonb_typeof(args->'body') is distinct from 'string' or jsonb_typeof(args->'pinned') is distinct from 'boolean' then return jsonb_build_object('error','Enter a title and message.');end if;
  title_:=trim(args->>'title'); body_:=trim(args->>'body'); priority_:=args->>'priority'; pinned_:=(args->>'pinned')::boolean;
  if length(title_) not between 1 and 120 or length(body_) not between 1 and 8000 or priority_ is null or priority_ not in ('normal','important','urgent') then return jsonb_build_object('error','Use a title up to 120 characters, a message up to 8,000 characters and a valid priority.');end if;
  -- A retry after an uncertain first response must not create a duplicate post.
  if expected=0 and current_row.created_by=actor and current_row.revision=1 and not current_row.archived
   and current_row.title=title_ and current_row.body=body_ and current_row.priority=priority_ and current_row.pinned=pinned_ then
   return jsonb_build_object('ok',true,'post',nova_evidence_private.r4_announcement_json(current_row,actor,manage));
  end if;
 end if;
 if coalesce(current_row.revision,0)<>expected then return jsonb_build_object('error','This announcement changed. Copy your draft, then refresh before editing again.');end if;
 if op<>'save' and current_row.id is null then return jsonb_build_object('error','This announcement is no longer available.');end if;
 if op='save' then
  insert into nova_evidence_private.r4_announcements(id,title,body,priority,pinned,created_by,updated_by)
  values(post_id,title_,body_,priority_,pinned_,actor,actor)
  on conflict(id) do update set title=excluded.title,body=excluded.body,priority=excluded.priority,pinned=excluded.pinned,
   revision=current_row.revision+1,updated_at=clock_timestamp(),updated_by=actor returning * into saved;
 else
  update nova_evidence_private.r4_announcements set archived=(op='archive'),revision=revision+1,updated_at=clock_timestamp(),updated_by=actor where id=post_id returning * into saved;
 end if;
 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
 values(actor,'r4-announcement-'||op,post_id::text,jsonb_build_object('previous',case when current_row.id is not null then to_jsonb(current_row) end,'next',to_jsonb(saved)));
 return jsonb_build_object('ok',true,'post',nova_evidence_private.r4_announcement_json(saved,actor,manage));
end;
$$;
revoke all on function nova_evidence_private.r4_announcements_store(text,jsonb) from public,anon,authenticated;

do $$
declare definition text;patched text;
begin
 definition:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('r4_announcements_store' in definition)=0 then
  patched:=regexp_replace(definition,'\mbegin\M',E'begin\nif action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''r4-announcements'' then return nova_evidence_private.r4_announcements_store(action,args);end if;','i');
  if patched=definition then raise exception 'Unexpected hub store definition; migration stopped';end if;
  execute patched;
 end if;
end;
$$;
commit;
