-- Admin > Data Governance: a private, read-only catalog of the Hub database.
-- Adds two small tables of its own. No existing table, row or display is changed.
-- Returns structure, counts and timestamps only. Player data is never returned.
begin;
create table nova_evidence_private.data_catalog(
 singleton boolean primary key default true check(singleton),
 -- Descriptions are supplied separately and never ship with the public site.
 payload jsonb not null check(jsonb_typeof(payload)='object' and payload ?& array['tables','columns','ideas']),
 updated_at timestamptz not null default now()
);
create table nova_evidence_private.data_catalog_reviews(
 subject text primary key check(subject ~ '^(t|c|i):[a-z0-9_.-]{1,150}$'),
 state text not null check(state in ('confirmed','wrong','question','wanted','declined')),
 -- The wording that was reviewed. A later wording needs a new confirmation.
 described text not null default '' check(length(described)<=600),
 note text not null default '' check(length(note)<=600),
 revision bigint not null default 1,
 updated_at timestamptz not null default now(),
 updated_by text not null
);
alter table nova_evidence_private.data_catalog enable row level security;
alter table nova_evidence_private.data_catalog_reviews enable row level security;
revoke all on nova_evidence_private.data_catalog,nova_evidence_private.data_catalog_reviews from public,anon,authenticated,service_role;

create function nova_evidence_private.data_catalog_store(action text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='20s' as $$
declare
 actor text:=lower(args->>'staffEmail');
 areas constant text[]:=array['nova_evidence_private','transfer_private','nova_scout_private','nova_photos_private'];
 item text:=args->>'subject'; wanted text:=args->>'state'; seen bigint; result jsonb; stamps jsonb:='{}'; probe record; stamp timestamptz;
begin
 if not coalesce(nova_evidence_private.is_hub_master(actor),false) then
  raise exception 'Access denied' using errcode='42501';
 end if;

 if action='hub-content-save' then
  if args->>'operation' is distinct from 'review' or item is null or item !~ '^(t|c|i):[a-z0-9_.-]{1,150}$'
   or length(coalesce(args->>'note',''))>600 or length(coalesce(args->>'described',''))>600
   or (wanted is not null and wanted not in ('confirmed','wrong','question','wanted','declined')) then
   return jsonb_build_object('error','Check the entry and try again.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('data-catalog:'||item,0));
  select revision into seen from nova_evidence_private.data_catalog_reviews where subject=item;
  if coalesce(seen,0)<>coalesce((args->>'revision')::bigint,0) then
   return jsonb_build_object('error','Someone else changed this entry. Reload to continue.');
  end if;
  if wanted is null then
   delete from nova_evidence_private.data_catalog_reviews where subject=item;
   return jsonb_build_object('ok',true,'review',null);
  end if;
  insert into nova_evidence_private.data_catalog_reviews as r(subject,state,described,note,updated_by)
   values(item,wanted,coalesce(args->>'described',''),btrim(coalesce(args->>'note','')),actor)
  on conflict(subject) do update set state=excluded.state,described=excluded.described,note=excluded.note,
   revision=r.revision+1,updated_at=now(),updated_by=excluded.updated_by
  returning jsonb_build_object('subject',r.subject,'state',r.state,'described',r.described,'note',r.note,'revision',r.revision,
   'at',r.updated_at,'by',coalesce(nova_evidence_private.admin_name(r.updated_by),'')) into result;
  return jsonb_build_object('ok',true,'review',result);
 end if;

 if action<>'hub-content-list' then return jsonb_build_object('error','Unknown action.'); end if;

 -- Which functions touch a table. Text search, so dynamic SQL can be missed.
 if args->>'operation'='functions' then
  item:=args->>'table';
  if item is null or item !~ '^[a-z0-9_]{1,63}$' then return jsonb_build_object('error','Check the entry and try again.'); end if;
  select jsonb_build_object(
   'write',coalesce(jsonb_agg(distinct proname) filter(where writes),'[]'),
   'read',coalesce(jsonb_agg(distinct proname) filter(where not writes),'[]')) into result
  from (select p.proname,p.prosrc ~* ('(insert\s+into|update|delete\s+from)\s+(only\s+)?[a-z_0-9]+\.'||item||'\M') writes
   from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
   where n.nspname=any(areas||array['public']) and position('.'||item in p.prosrc)>0 and p.prosrc ~ ('\.'||item||'\M')) f;
  return result;
 end if;

 -- Latest delivery per source. A missing table or column is simply left out.
 for probe in select * from (values
  ('nova','nova_evidence_private','data_inbox','uploaded_at'),('scout','nova_scout_private','score_snapshots','received_at'),
  ('lws','nova_evidence_private','nvsp_roster_refreshes','imported_at'),('member','nova_evidence_private','member_intake_history','saved_at'),
  ('shot','nova_evidence_private','batches','submitted_at'),('form','transfer_private','applications','created_at'),
  ('discord','nova_evidence_private','family_config','last_scan')) v(source,area,relation,attribute) loop
  if exists(select from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid=a.attrelid join pg_catalog.pg_namespace n on n.oid=c.relnamespace
   where n.nspname=probe.area and c.relname=probe.relation and a.attname=probe.attribute and a.attnum>0 and not a.attisdropped) then
   execute format('select max(%I) from %I.%I',probe.attribute,probe.area,probe.relation) into stamp;
   stamps:=stamps||jsonb_build_object(probe.source,stamp);
  end if;
 end loop;

 return jsonb_build_object(
  'at',now(),'size',pg_catalog.pg_database_size(pg_catalog.current_database()),'latest',stamps,
  'catalog',(select payload from nova_evidence_private.data_catalog where singleton),
  'tables',(select jsonb_agg(jsonb_build_object('area',n.nspname,'name',c.relname,'view',c.relkind in ('v','m'),
     'rows',greatest(c.reltuples::bigint,coalesce(s.n_live_tup,0)),'bytes',pg_catalog.pg_total_relation_size(c.oid),
     'columns',(select jsonb_agg(jsonb_build_array(a.attname,pg_catalog.format_type(a.atttypid,null)) order by a.attnum)
       from pg_catalog.pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped)) order by c.relname)
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    left join pg_catalog.pg_stat_all_tables s on s.relid=c.oid
    where n.nspname=any(areas) and c.relkind in ('r','p','v','m')),
  'inbox',(select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'state',state,'count',amount,'last',last) order by kind,state),'[]')
    from (select kind,state,count(*) amount,max(uploaded_at) last from nova_evidence_private.data_inbox group by kind,state) i),
  'reviews',(select coalesce(jsonb_agg(jsonb_build_object('subject',r.subject,'state',r.state,'described',r.described,'note',r.note,
     'revision',r.revision,'at',r.updated_at,'by',coalesce(nova_evidence_private.admin_name(r.updated_by),''))),'[]')
    from nova_evidence_private.data_catalog_reviews r));
end $$;
revoke all on function nova_evidence_private.data_catalog_store(text,jsonb) from public,anon,authenticated,service_role;

do $migration$
declare
 dispatcher regprocedure:='public.nova_hub_store(text,jsonb)'::regprocedure;
 definition text:=pg_get_functiondef(dispatcher);
 anchor text:=$anchor$if action='hub-content-list' and args->>'kind'='lw-field-legend' then$anchor$;
 route text:=$route$if action in ('hub-content-list','hub-content-save') and args->>'kind'='data-catalog' then
  return nova_evidence_private.data_catalog_store(action,args);
 end if;
 $route$;
begin
 if has_function_privilege('anon',dispatcher,'execute') or has_function_privilege('authenticated',dispatcher,'execute')
  or not has_function_privilege('service_role',dispatcher,'execute')
  or not exists(select from pg_proc where oid=dispatcher and prosecdef)
  or position('data_catalog_store' in definition)>0
  or cardinality(string_to_array(definition,anchor))<>2 then
  raise exception 'Unexpected Hub dispatcher or privileges';
 end if;
 execute replace(definition,anchor,route||anchor);
end $migration$;
commit;
