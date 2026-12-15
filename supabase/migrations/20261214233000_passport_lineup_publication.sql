-- One replaceable snapshot per Storm. Never write into the planner or copy its private fields.
create table if not exists nova_evidence_private.passport_lineups (
 mode text primary key check (mode in ('canyon','desert')),
 week_start date not null,
 slots jsonb not null,
 version uuid not null default gen_random_uuid(),
 published_at timestamptz not null default now()
);
alter table nova_evidence_private.passport_lineups enable row level security;
revoke all on nova_evidence_private.passport_lineups from public,anon,authenticated;

create or replace function nova_evidence_private.lineup_week()
returns date language sql stable security invoker set search_path='' as $$
 select date_trunc('week', now() at time zone 'Etc/GMT+2')::date
$$;
revoke all on function nova_evidence_private.lineup_week() from public,anon,authenticated;

-- Keep the existing contract for cached Passports. Standings can refer to a previous
-- week and use a DST-sensitive date. Publication always uses the fixed game clock.
create or replace function nova_evidence_private.passport_storms(today date)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(slot order by l.mode,slot->>'team'),'[]'::jsonb)
 from nova_evidence_private.passport_lineups l cross join lateral jsonb_array_elements(l.slots) x(slot)
 where week_start=nova_evidence_private.lineup_week()
$$;
revoke all on function nova_evidence_private.passport_storms(date) from public,anon,authenticated;

-- Build the preview and publication from the same saved assignments. Omit empty
-- slots, withdrawn and demo players, and ambiguous seats. Preserve planner order.
create or replace function nova_evidence_private.lineup_preview(e jsonb, players jsonb)
returns jsonb language sql immutable security invoker set search_path='' as $$
 with teams as (
  select team from (values ('A'),('B')) v(team)
  where coalesce(e->'teamIds','["A","B"]'::jsonb) ? team
 ), seats as (
  select team,kind,uid,pos,count(*) over(partition by uid) assignments
  from teams cross join (values ('start'),('sub')) k(kind)
  cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e->'teams'->team->kind)='array'
   then e->'teams'->team->kind else '[]'::jsonb end) with ordinality s(uid,pos)
  where nullif(uid,'') is not null
 ), visible as (
  select team,kind,pos,players->uid->>'name' as name from seats
  where assignments=1 and jsonb_typeof(players->uid->'name')='string' and nullif(btrim(players->uid->>'name'),'') is not null
   and coalesce(players->uid->>'demo','false')<>'true'
   and coalesce(e->'absences'->uid->>'kind','')<>'withdrew'
 )
 select coalesce(jsonb_agg(jsonb_build_object('mode',e->>'mode','date',e->>'date','team',t.team,
  'time',case when e->'times'->>t.team ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then e->'times'->>t.team end,
  'finished',false,'provisional',false,'published',true,
  'signups',(select jsonb_agg(jsonb_build_object('name',name,'seat',case kind when 'start' then 'starter' else 'sub' end)
   order by kind,pos) from visible v where v.team=t.team)) order by t.team),'[]'::jsonb)
 from teams t where exists(select from visible v where v.team=t.team)
$$;
revoke all on function nova_evidence_private.lineup_preview(jsonb,jsonb) from public,anon,authenticated;

create or replace function nova_evidence_private.lineup_store(op text,args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 w date:=nova_evidence_private.lineup_week();
 target text:=args->>'mode';
 live nova_evidence_private.passport_lineups;
 drafts jsonb;
 selected jsonb;
begin
 if not exists(select from nova_evidence_private.hub_staff where email=lower(args->>'staffEmail')
   and status='active' and events is true and (role='master' or alliances ? 'NvSP'))
 then raise exception 'Access denied'; end if;
 if op='hub-content-save' then
  if target is null or target not in ('canyon','desert') then raise exception 'Invalid mode';end if;
  -- Serialize even two first publications when no snapshot row exists yet.
  perform pg_advisory_xact_lock(hashtext('passport-lineup'),hashtext(target));
  select * into live from nova_evidence_private.passport_lineups where mode=target and week_start=w;
  if args->>'week' is distinct from w::text or args->>'version' is distinct from live.version::text
   then return '{"conflict":true}'::jsonb;end if;
  if args->>'operation'='withdraw' and live.version is not null then
   delete from nova_evidence_private.passport_lineups where mode=target;
   return '{"saved":true}'::jsonb;
  end if;
  if args->>'operation' is distinct from 'publish' then raise exception 'Invalid operation';end if;
  perform 1 from nova_evidence_private.pvp_workspace where alliance='NvSP' for share;
 elsif op is distinct from 'hub-content-list' then raise exception 'Invalid request';end if;

 select coalesce(jsonb_agg(jsonb_build_object('id',id,'mode',e->>'mode','slots',slots,
    'digest',encode(sha256(convert_to(slots::text,'UTF8')),'hex')) order by e->>'date',id),'[]')
 into drafts from nova_evidence_private.pvp_workspace p cross join lateral jsonb_each(p.events) ev(id,e)
 cross join lateral (select nova_evidence_private.lineup_preview(e,p.players) as slots offset 0) preview
 where p.alliance='NvSP' and e->>'mode' in ('canyon','desert') and e->>'status' in ('planning','locked')
  and e->>'date' in (select (w+i)::text from generate_series(0,6) days(i))
  and coalesce(e->>'excluded','false')<>'true' and coalesce(e->>'demo','false')<>'true'
  and slots<>'[]'::jsonb;
 if op='hub-content-list' then
  return jsonb_build_object('week',w,'drafts',drafts,'published',coalesce((
   select jsonb_object_agg(mode,jsonb_build_object('slots',slots,'version',version))
   from nova_evidence_private.passport_lineups where week_start=w),'{}'::jsonb));
 end if;
 select value->'slots' into selected from jsonb_array_elements(drafts)
 where value->>'id'=args->>'event' and value->>'mode'=target and value->>'digest'=args->>'digest';
 if selected is null then return '{"conflict":true}'::jsonb;end if;
 insert into nova_evidence_private.passport_lineups(mode,week_start,slots) values(target,w,selected)
 on conflict(mode) do update set week_start=w,slots=excluded.slots,version=excluded.version,published_at=now();
 return '{"saved":true}'::jsonb;
end $$;
revoke all on function nova_evidence_private.lineup_store(text,jsonb) from public,anon,authenticated;

do $route$
declare src text:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure); patched text;
begin
 if has_function_privilege('anon','public.nova_hub_store(text,jsonb)','execute')
 or has_function_privilege('authenticated','public.nova_hub_store(text,jsonb)','execute')
 then raise exception 'Expected service-only dispatch';end if;
 if position('nova_evidence_private.lineup_store(' in src)>0 then return;end if;
 patched:=regexp_replace(src,'\mbegin\M',$replace$begin
 if action in ('hub-content-list','hub-content-save') and args->>'kind'='passport-lineup' then
  return nova_evidence_private.lineup_store(action,args);
 end if;$replace$,'i');
 if patched=src then raise exception 'Missing hub dispatcher';end if;
 execute patched;
end $route$;
