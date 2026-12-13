-- The event number is authoritative. A calendar week can be missing or inferred.
create table nova_evidence_private.star_ceremonies(
 event_no integer primary key check(event_no>0),
 week_start date check(isfinite(week_start) and extract(isodow from week_start)=1),
 inferred boolean not null default false check(not inferred or week_start is not null),
 source_hash text not null unique check(source_hash ~ '^[0-9a-f]{64}$'),
 imported_at timestamptz not null default now()
);
create table nova_evidence_private.star_results(
 event_no integer references nova_evidence_private.star_ceremonies,
 award text not null check(award in ('rush','duel','arena','desert','crusher','healer','destroyer','grind','exercise','assist','sponsor','fire','shining','mvp')),
 slot smallint not null check(slot between 1 and 3),
 player_key text not null,
 label text not null check(length(btrim(label)) between 1 and 120),
 result bigint not null check(result between 0 and 9007199254740991),
 at_second numeric(8,2) not null check(at_second between 0 and 86400),
 primary key(event_no,award,slot),unique(event_no,award,player_key)
);
create index star_player_history on nova_evidence_private.star_results(player_key,event_no desc);
alter table nova_evidence_private.star_results enable row level security;
alter table nova_evidence_private.star_ceremonies enable row level security;
revoke all on nova_evidence_private.star_results,nova_evidence_private.star_ceremonies from public,anon,authenticated;

-- Offline operator import after reviewing the recording and resolving player IDs.
-- Slot 1 is the featured star. Other slots are display positions, never inferred ranks.
create function nova_evidence_private.import_stars(n integer, monday date, estimated boolean, digest text, rows_ jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare saved integer;
begin
 if jsonb_typeof(rows_) is distinct from 'array' or jsonb_array_length(rows_) not between 1 and 42 then
  raise exception 'Invalid ceremony';
 end if;
 insert into nova_evidence_private.star_ceremonies(event_no,week_start,inferred,source_hash)
 values(n,monday,estimated,digest);
 insert into nova_evidence_private.star_results(event_no,award,slot,player_key,label,result,at_second)
 select n,r.award,r.slot,r.key,r.label,r.result,r.sec from
 jsonb_to_recordset(rows_) as r(award text,slot smallint,key text,label text,result bigint,sec numeric)
 where exists(select from transfer_private.portal_records p where p.kind='players' and p.key=r.key);
 get diagnostics saved=row_count;
 if saved<>jsonb_array_length(rows_) or exists(
  select from nova_evidence_private.star_results where event_no=n group by award having min(slot)<>1 or max(slot)<>count(*)
 ) then raise exception 'Unmatched player or missing award slot'; end if;
 return saved;
end $$;
revoke all on function nova_evidence_private.import_stars(integer,date,boolean,text,jsonb) from public,anon,authenticated;

create function nova_evidence_private.read_stars(args jsonb) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare who text:=args->>'playerKey'; selected integer;
begin
 if nova_evidence_private.avr_leader(lower(args->>'staffEmail')) is not true then
  return '{"allowed":false}'::jsonb;
 end if;
 select max(event_no) into selected from nova_evidence_private.star_ceremonies
  where args->>'event' is null or event_no::text=args->>'event';
 return jsonb_build_object('allowed',true,'event',selected,
  'events',(select coalesce(jsonb_agg(jsonb_build_object('event',event_no,'week',week_start,'inferred',inferred)
    order by event_no desc),'[]') from nova_evidence_private.star_ceremonies c
    where who is null or exists(select from nova_evidence_private.star_results s
       where s.event_no=c.event_no and s.player_key=who)),
  'results',(select coalesce(jsonb_agg(jsonb_build_object(
    'event',s.event_no,'award',s.award,'slot',s.slot,'key',s.player_key,'name',s.label,'value',s.result,
    'current',p.payload->>'name','avatarUrl',case when s.slot=1 and who is null
       and p.payload->>'avatarUrl' like 'https://lastwar-cdn.akamaized.net/%' then p.payload->>'avatarUrl' end)
    order by s.event_no desc,s.slot),'[]')
    from nova_evidence_private.star_results s left join transfer_private.portal_records p on p.kind='players' and p.key=s.player_key
    where case when who is null then s.event_no=selected else s.player_key=who end));
end $$;
revoke all on function nova_evidence_private.read_stars(jsonb) from public,anon,authenticated;

-- Only the private, authenticated hub route can read this report.
do $route$
declare src text:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure); patched text;
begin
 if has_function_privilege('anon','public.nova_hub_store(text,jsonb)','execute')
 or has_function_privilege('authenticated','public.nova_hub_store(text,jsonb)','execute')
 then raise exception 'Expected service-only dispatch'; end if;
 patched:=regexp_replace(src,'\mbegin\M',$replace$begin
 if action='hub-content-list' and args->>'kind'='nvsp-stars' then
  return nova_evidence_private.read_stars(args);
 end if;$replace$,'i');
 if patched=src then raise exception 'Missing hub dispatcher';end if;
 execute patched;
end $route$;
