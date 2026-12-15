-- Historical reports for the Events page. No writes to live Storm boards, AVR,
-- published scores, attendance, awards or train scheduling.
begin;
select pg_advisory_xact_lock(1616,227);
create table if not exists nova_evidence_private.event_standings (
 mail text primary key check(mail ~ '^[0-9a-f]{32}$'),
 kind text not null check(kind in ('street','server','desert','roster','canyon','meteorite','boss','vs')),
 received timestamptz not null,
 day date not null check(day=(received at time zone 'Etc/GMT+2')::date),
 meta jsonb not null check(jsonb_typeof(meta)='object'),
 rows jsonb not null check(jsonb_typeof(rows)='array' and jsonb_array_length(rows)>0),
 unique(kind,received)
);
alter table nova_evidence_private.event_standings enable row level security;
revoke all on nova_evidence_private.event_standings from public,anon,authenticated;

create or replace function nova_evidence_private.import_standings(batch jsonb)
returns int language plpgsql security invoker set search_path='' as $fn$
declare
 report nova_evidence_private.event_standings%rowtype;
 saved int:=0;
begin
 perform pg_advisory_xact_lock(1616,227);
 if jsonb_typeof(batch) is distinct from 'array' then raise exception 'Expected reports';end if;
 for report in select * from jsonb_populate_recordset(null::nova_evidence_private.event_standings,batch) loop
  if (select count(distinct r->>'uid') from jsonb_array_elements(report.rows) r)<>jsonb_array_length(report.rows)
    or exists(select from jsonb_array_elements(report.rows) with ordinality as x(r,n)
     where jsonb_typeof(r->'uid') is distinct from 'string' or r->>'uid' !~ '^[0-9]+$'
       or nullif(btrim(r->>'name'),'') is null
       or (report.kind in ('street','desert','meteorite') and r->>'tag' is distinct from 'NvSP')
       or (report.kind in ('street','server','desert','meteorite') and (r->>'rank')::int is distinct from n)
       or (report.kind not in ('roster','canyon') and coalesce((r->>'rank')::int,0)<1)
       or (report.kind<>'roster' and coalesce((r->>'score')::bigint,-1)<0)
       or (report.kind='canyon' and (r->>'score')::bigint is distinct from
          (r->>'battle')::bigint+(r->>'cooperation')::bigint+(r->>'tactics')::bigint))
    or (report.kind in ('boss','vs') and jsonb_array_length(report.rows)<>1)
    or (report.kind='boss' and coalesce(report.meta->>'code','') not in ('39','64','87'))
   then raise exception 'Review standings for % %',report.kind,report.day; end if;
  insert into nova_evidence_private.event_standings select (report).* on conflict(mail) do nothing;
  if found then saved:=saved+1;
  elsif not exists(select from nova_evidence_private.event_standings e where e is not distinct from report)
   then raise exception 'Conflicting standings for % %',report.kind,report.day;
  end if;
 end loop;
 return saved;
end $fn$;
revoke all on function nova_evidence_private.import_standings(jsonb) from public,anon,authenticated;

create or replace function nova_evidence_private.read_standings(actor text, category text)
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
begin
 if nova_evidence_private.avr_leader(actor) is not true then return '{"allowed":false}'::jsonb; end if;
 return (
  with chosen as materialized (
   select e.* from nova_evidence_private.event_standings e
   where e.received<=now() and (e.kind=category or (category='street' and e.kind='server')
    or (category='desert' and e.kind='roster'))
  ), candidates as (
   select pr.payload->>'sourceUid' uid, min(pr.key) profile, min(pr.payload->>'name') current_name
   from transfer_private.portal_records pr where pr.kind='players' and nova_evidence_private.is_current_nvsp(pr.payload)
    and pr.payload->>'sourceUid' in (select x->>'uid' from chosen c cross join lateral jsonb_array_elements(c.rows) x)
   group by pr.payload->>'sourceUid' having count(*)=1
  )
  select jsonb_build_object('allowed',true,
   'profiles', coalesce((select jsonb_object_agg(uid,jsonb_build_object('key',profile,'name',current_name)) from candidates),'{}'),
   'reports', coalesce(jsonb_agg(jsonb_build_object('day',day,'time',to_char(received at time zone 'Etc/GMT+2','HH24:MI'),
    'kind',kind,'meta',meta,'rows',rows) order by received desc,kind),'[]')) from chosen
 );
end $fn$;
revoke all on function nova_evidence_private.read_standings(text,text) from public,anon,authenticated;
do $patch$
declare
 src text:=pg_get_functiondef('nova_evidence_private.avr_settings(jsonb)'::regprocedure);
 marker text:=$m$if op='avr-policy' and args->>'report'='event-history' then$m$;
begin
 if position('nova_evidence_private.read_standings(' in src)>0 then return;end if;
 if position('avr_leader(actor)' in src)=0 or position('avr_leader(actor)' in src)>position(marker in src)
  or (length(src)-length(replace(src,marker,'')))/length(marker)<>1 then raise exception 'Review leadership access';end if;
 execute replace(src,marker,$body$if op='avr-policy' and args->>'report' in
   ('standings-street','standings-canyon','standings-desert','standings-meteorite','standings-boss','standings-vs') then
  return nova_evidence_private.read_standings(actor,split_part(args->>'report','-',2));
 end if;
 $body$||marker);
end $patch$;
commit;
