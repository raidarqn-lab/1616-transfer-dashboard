begin;
-- Identity checks are performed again on each operation. No feedback table is exposed.
create table nova_evidence_private.feedback_reviewers (
 account_id uuid primary key, staff_email text unique not null,
 granted_at timestamptz not null default now(), granted_by text not null
);
create table nova_evidence_private.feedback_reports (
 id bigint generated always as identity primary key,
 interaction_id text unique not null check(interaction_id ~ '^[0-9]{16,20}$'),
 discord_id text not null check(discord_id ~ '^[0-9]{16,20}$'),
 kind text not null check(kind in ('bug','idea')),
 area text not null check(area in ('transfer','passport','hub','frontier','art','other')),
 title text not null check(char_length(btrim(title)) between 1 and 100),
 details text not null check(char_length(btrim(details)) between 1 and 1800),
 context text not null check(char_length(context)<=800),
 device text not null check(char_length(device)<=120),
 status text not null default 'review' check(status in ('review','planned','progress','resolved')),
 assignee uuid, notes text not null default '' check(char_length(notes)<=3000),
 revision integer not null default 1, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index feedback_by_author on nova_evidence_private.feedback_reports(discord_id,created_at);
-- Immutable public values until an explicit publish/update/withdraw action.
create table nova_evidence_private.feedback_publications (
 report_id bigint primary key references nova_evidence_private.feedback_reports(id),
 summary text not null check(char_length(btrim(summary)) between 1 and 400),
 status text not null check(status in ('review','planned','progress','resolved')),
 published_at timestamptz not null default now()
);
create table nova_evidence_private.feedback_events (
 at timestamptz not null default now(), actor text not null, operation text not null,
 report_id bigint, revision integer, target uuid
);
alter table nova_evidence_private.feedback_reviewers enable row level security;
alter table nova_evidence_private.feedback_reports enable row level security;
alter table nova_evidence_private.feedback_publications enable row level security;
alter table nova_evidence_private.feedback_events enable row level security;
revoke all on nova_evidence_private.feedback_reviewers,nova_evidence_private.feedback_reports,
 nova_evidence_private.feedback_publications,nova_evidence_private.feedback_events from public,anon,authenticated;
create view nova_evidence_private.feedback_active as
 select g.account_id,a.display_name as username,g.staff_email
 from nova_evidence_private.feedback_reviewers g
 join nova_evidence_private.admin_identities a on a.id=g.account_id and a.email=g.staff_email
 join nova_evidence_private.hub_staff h on h.email=g.staff_email and h.status='active';
revoke all on nova_evidence_private.feedback_active from public,anon,authenticated;

create function public.feedback_intake(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid text:=payload->>'author'; interaction text:=payload->>'interaction';
 saved nova_evidence_private.feedback_reports;
begin
 if uid is null or uid !~ '^[0-9]{16,20}$' or interaction is null or interaction !~ '^[0-9]{16,20}$'
 then raise exception 'Invalid Discord identifiers'; end if;
 perform pg_advisory_xact_lock(hashtextextended('feedback-'||uid,0));
 select * into saved from nova_evidence_private.feedback_reports where interaction_id=interaction and discord_id=uid;
 if not found then
  if (select count(*) from nova_evidence_private.feedback_reports where discord_id=uid and created_at>now()-interval '10 minutes')>=5
   then return '{"limited":true}'::jsonb; end if;
  insert into nova_evidence_private.feedback_reports(interaction_id,discord_id,kind,area,title,details,context,device)
  values(interaction,uid,payload->>'kind',payload->>'area',btrim(payload->>'title'),btrim(payload->>'details'),
   coalesce(payload->>'context',''),coalesce(payload->>'device','')) returning * into saved;
 end if;
 return jsonb_build_object('reference',upper(saved.kind)||'-'||saved.id);
end $$;
revoke all on function public.feedback_intake(jsonb) from public,anon,authenticated;
grant execute on function public.feedback_intake(jsonb) to service_role;

create function public.published_feedback() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'reference',upper(r.kind)||'-'||r.id,'kind',r.kind,'area',r.area,
  'summary',p.summary,'status',p.status,'updated',p.published_at)
  order by p.published_at desc,p.report_id desc),'[]'::jsonb)
 from nova_evidence_private.feedback_publications p
 join nova_evidence_private.feedback_reports r on r.id=p.report_id
$$;
revoke all on function public.published_feedback() from public;
grant execute on function public.published_feedback() to anon,authenticated,service_role;

create function nova_evidence_private.feedback_store(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail'); op text:=args->>'operation';
 manager boolean:=false; permitted boolean; account uuid; target_email text;
 entry nova_evidence_private.feedback_reports; summary text:=btrim(args->>'summary');
 candidates jsonb; reviewers jsonb; reports jsonb; grants jsonb; total int; page_no int;
begin
 select role='master' and accounts_manage into manager from nova_evidence_private.hub_staff
 where email=actor and status='active' for share;
 manager:=coalesce(manager,false);
 select exists(select from nova_evidence_private.feedback_active where staff_email=actor) into permitted;
 if action='hub-content-list' and op='access' then
  return jsonb_build_object('allowed',permitted,'manager',manager);
 end if;
 if action='hub-content-save' and op in ('grant','revoke') and manager then
  if op='grant' then
   select a.id,a.email into account,target_email from nova_evidence_private.admin_identities a
   join nova_evidence_private.hub_staff h on a.email=h.email
   where h.status='active' and a.id::text=args->>'account' and a.display_name is not null for share of a,h;
   if account is null then return '{"invalid":true}'::jsonb; end if;
   insert into nova_evidence_private.feedback_reviewers(account_id,staff_email,granted_by)
    values(account,target_email,actor) on conflict do nothing;
  else
   delete from nova_evidence_private.feedback_reviewers where account_id::text=args->>'account' returning account_id into account;
  end if;
  if not found then return '{"conflict":true}'::jsonb; end if;
  insert into nova_evidence_private.feedback_events(actor,operation,target) values(actor,op,account);
  return '{"saved":true}'::jsonb;
 end if;
 if action='hub-content-list' and op='list' and (permitted or manager) then
  if manager then
   select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'name',i.display_name,'role',h.role)
    order by lower(i.display_name),i.id),'[]') into candidates
   from nova_evidence_private.admin_identities i join nova_evidence_private.hub_staff h on i.email=h.email
   where h.status='active' and i.display_name is not null and not exists
    (select from nova_evidence_private.feedback_reviewers g where g.account_id=i.id);
   select coalesce(jsonb_agg(jsonb_build_object('id',g.account_id,'name',coalesce(a.display_name,g.account_id::text),
    'active',v.account_id is not null) order by a.display_name),'[]') into grants
   from nova_evidence_private.feedback_reviewers g left join nova_evidence_private.admin_identities a on a.id=g.account_id
   left join nova_evidence_private.feedback_active v on v.account_id=g.account_id;
  end if;
  if not permitted then return jsonb_build_object('allowed',false,'manager',true,'grants',grants,'candidates',candidates);end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',account_id,'name',username) order by username),'[]')
   into reviewers from nova_evidence_private.feedback_active;
  page_no:=greatest(0,least(coalesce((args->>'page')::integer,0),100000));
  with matches as (
   select r.id from nova_evidence_private.feedback_reports r
   where (nullif(args->>'area','') is null or r.area=args->>'area')
   and (nullif(args->>'status','') is null or r.status=args->>'status')
  ), paged as (select id from matches order by id desc limit 25 offset page_no*25)
  select (select count(*) from matches),coalesce(jsonb_agg(jsonb_build_object(
   'id',r.id,'reference',upper(r.kind)||'-'||r.id,'area',r.area,'title',r.title,'details',r.details,
   'context',r.context,'device',r.device,'author',r.discord_id,'created',r.created_at,
   'status',r.status,'assignee',r.assignee,'notes',r.notes,'revision',r.revision,
   'published',case when p.report_id is not null then jsonb_build_object('summary',p.summary,'status',p.status) end
   ) order by r.id desc),'[]') into total,reports
  from paged join nova_evidence_private.feedback_reports r using(id)
  left join nova_evidence_private.feedback_publications p on p.report_id=r.id;
  return jsonb_build_object('allowed',true,'manager',manager,'grants',grants,'candidates',candidates,'reviewers',reviewers,'reports',reports,'total',total);
 end if;
 if not permitted or action is distinct from 'hub-content-save' or op is null or op not in ('save','publish','withdraw')
 then return '{"allowed":false}'::jsonb;end if;
 select * into entry from nova_evidence_private.feedback_reports where id=(args->>'id')::bigint for update;
 if not found or entry.revision is distinct from (args->>'revision')::int then return '{"conflict":true}'::jsonb;end if;
 if op='save' then
  if coalesce(args->>'status','') not in ('review','planned','progress','resolved') or
    length(args->>'notes')>3000 or not (args ?& array['assignee','notes']) then return '{"invalid":true}'::jsonb;end if;
  account:=nullif(args->>'assignee','')::uuid;
  if account is not null and not exists(select from nova_evidence_private.feedback_active where account_id=account)
   then return '{"invalid":true}'::jsonb; end if;
  update nova_evidence_private.feedback_reports set assignee=account,status=args->>'status',notes=coalesce(args->>'notes','') where id=entry.id;
 elsif op='publish' then
  if summary is null or length(summary) not between 1 and 400 or args->>'status' is distinct from entry.status
    then return '{"invalid":true}'::jsonb;end if;
  insert into nova_evidence_private.feedback_publications(report_id,summary,status) values(entry.id,summary,entry.status)
  on conflict(report_id) do update set summary=excluded.summary,status=excluded.status,published_at=now();
 else
  delete from nova_evidence_private.feedback_publications where report_id=entry.id;
  if not found then return '{"conflict":true}'::jsonb;end if;
 end if;
 update nova_evidence_private.feedback_reports set revision=revision+1,updated_at=now() where id=entry.id;
 insert into nova_evidence_private.feedback_events(actor,operation,report_id,revision,target)
 values(actor,op,entry.id,entry.revision+1,account);
 return jsonb_build_object('saved',true,'revision',entry.revision+1);
end $$;
revoke all on function nova_evidence_private.feedback_store(text,jsonb) from public,anon,authenticated;

-- Same dispatch convention as season-review. Abort if the identity boundary has changed.
do $route$
declare fn regprocedure:='public.nova_hub_store(text,jsonb)'::regprocedure;
 src text:=pg_get_functiondef(fn); patched text;
begin
 if has_function_privilege('anon',fn,'execute') or has_function_privilege('authenticated',fn,'execute')
  or not has_function_privilege('service_role',fn,'execute') or
  not exists(select from pg_proc where oid=fn and proargnames[1:2]=array['action','args'] and prosecdef)
 then raise exception 'Verify Hub routing and privileges before installing feedback';end if;
 patched:=regexp_replace(src,'\mbegin\M',$branch$begin
 if action in ('hub-content-list','hub-content-save') and args->>'kind'='development-desk' then
  return nova_evidence_private.feedback_store(action,args);
 end if;
 $branch$,'i');
 if patched=src then raise exception 'Hub dispatch unavailable';end if;
 execute patched;
end $route$;
notify pgrst,'reload schema';
commit;
