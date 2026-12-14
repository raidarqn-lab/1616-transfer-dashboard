-- The 12 Dec launch roster was seeded in bulk. Treat that first interval as
-- already active so existing members keep their pre-launch score history.
create or replace function nova_evidence_private.score_service(k text)
returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('start',nullif(started,date '2026-12-12'),'end',ended)
  order by started),'[]'::jsonb)
 from nova_evidence_private.avr_service where player_key=k
$$;
create or replace function nova_evidence_private.score_in_service(k text,d date,metric text,points numeric)
returns boolean language sql stable set search_path='' as $$
 select not exists(select from nova_evidence_private.avr_service where player_key=k)
 or exists(
  select from nova_evidence_private.avr_service s where s.player_key=k
   and (s.started=date '2026-12-12' or s.started<=d)
   and (s.ended is null or s.ended>d+case when metric='donations' then 6 else 0 end)
   and not (metric='vs' and points=0 and s.started=d and d>date '2026-12-12' and extract(isodow from d)>1)
 )
$$;
revoke all on function nova_evidence_private.score_service(text),
 nova_evidence_private.score_in_service(text,date,text,numeric) from public,anon,authenticated;

-- Apply eligibility after selecting the newest reading, so a corrected zero
-- never resurrects an older score. The score store and published ranks stay intact.
do $guard$
declare
 src text:=pg_get_functiondef('nova_evidence_private.avr_compute(date,text,boolean,jsonb)'::regprocedure);
 anchor text:=$old$ ), weeks as ($old$;
begin
 if strpos(src,'score_in_service(')>0 then return;end if;
 if array_length(string_to_array(src,anchor),1)<>2 or strpos(src,'), scores as (')=0 then
  raise exception 'Review the AVR score source before adding membership periods';
 end if;
 src:=replace(src,'), scores as (','), latest_member_scores as (');
 execute replace(src,anchor,$new$ ), scores as (
  select * from latest_member_scores where nova_evidence_private.score_in_service(k,d,metric,v)
 ), weeks as ($new$);
end $guard$;

-- Only the authenticated NvSP roster needs service periods for local flags.
do $directory$
declare
 src text:=pg_get_functiondef('nova_evidence_private.nova_matching_store_before_hardsave(text,jsonb)'::regprocedure);
 anchor text:=$old$'totalCount',count(*) over(),'membershipEvents',$old$;
begin
 if strpos(src,'''scoreService''')>0 then return;end if;
 if array_length(string_to_array(src,anchor),1)<>2 then raise exception 'Review the NvSP roster projection';end if;
 execute replace(src,anchor,$new$'scoreService',case when lower(args->>'alliance')='nvsp' then nova_evidence_private.score_service(key) end,'totalCount',count(*) over(),'membershipEvents',$new$);
end $directory$;

-- The staff profile also opens from train history and player search, without
-- going through the roster. Use the same service periods in its reports.
do $profile$
declare
 src text:=pg_get_functiondef('nova_evidence_private.bounty_before_overview(text,jsonb)'::regprocedure);
 anchor text:=$old$return result||jsonb_build_object('hr',history);$old$;
begin
 if strpos(src,'''scoreService''')>0 then return;end if;
 if array_length(string_to_array(src,anchor),1)<>2 then raise exception 'Review the leadership profile response';end if;
 execute replace(src,anchor,$new$return result||jsonb_build_object('hr',history,'scoreService',
   nova_evidence_private.score_service(args->>'playerKey'));$new$);
end $profile$;
