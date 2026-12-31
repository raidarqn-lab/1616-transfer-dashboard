create function nova_scout_private.contact_scout_ranks(wanted text) returns table(player_key text,rank_value text) language sql stable set search_path='' as $$
with enabled as materialized (
 select d.id from nova_scout_private.devices d join nova_scout_private.stats_publishers g on g.device_id=d.id
 where d.enabled and g.enabled
), lists as materialized (
 select s.server_id zone,s.alliance_id aid,s.observed_at ts,s.received_at,s.fingerprint,s.roster_tag,s.standings
 from nova_scout_private.score_snapshots s join enabled d on d.id=s.device_id
 where s.period_type='roster' and s.metric='members'
), labeled as materialized (
 select l.*,coalesce(l.roster_tag,
  (select t.roster_tag from lists t where t.zone=l.zone and t.aid=l.aid and t.ts<=l.ts
    and t.roster_tag is not null order by t.ts desc,t.received_at desc,t.fingerprint desc limit 1),
  (select a.tag from nova_scout_private.alliance_labels a where l.zone=1616 and a.id=l.aid),
  (select t->>'tag' from nova_scout_private.score_snapshots s join enabled d on d.id=s.device_id
    cross join lateral jsonb_array_elements(s.standings) t
    where s.server_id=l.zone and s.period_type='server' and s.metric in ('alliance_power','alliance_kills')
     and t->>'uid'=l.aid and nullif(t->>'tag','') is not null and s.observed_at<=l.ts
    order by s.observed_at desc,s.received_at desc,s.fingerprint desc limit 1)) tag
 from lists l
), observations as (
 select l.zone,m->>'uid' uid,l.tag,m->'role' office,l.ts,l.received_at,l.fingerprint,false as individual
 from labeled l cross join lateral jsonb_array_elements(l.standings) m
 where wanted is null or m->>'uid'=wanted
 union all
 select s.server,s.uid,case when lower(s.stats->>'tag')='nvsp' then 'NvSP' else s.stats->>'tag' end,
   s.stats->'role',s.observed_at,s.received_at,s.fingerprint,true
 from nova_scout_private.profile_readings s join enabled d on d.id=s.device_id
 where (wanted is null or s.uid=wanted) and nova_evidence_private.move_tag(s.stats->>'tag') is not null
), latest as materialized (
 -- Use the role, not the position in a leaderboard. A full profile wins a tie.
 select distinct on (zone,uid) zone,uid,tag,office,ts
 from observations where jsonb_typeof(office)='number' and office::text ~ '^[1-5]$'
 order by zone,uid,ts desc,individual desc,received_at desc,fingerprint desc
), matched as materialized (
 select o.key,l.* from latest l join nova_evidence_private.owner_directory o
   on o.uid=l.uid and o.server=l.zone::text and o.alliance=l.tag
 where nova_evidence_private.move_tag(l.tag) is not null
)
select m.key,'R'||m.office::text
from matched m join transfer_private.portal_records p on p.kind='players' and p.key=m.key
where jsonb_typeof(p.payload->'sourceUid')='string'
  and nova_evidence_private.player_status(m.key,m.uid) not in ('deleted','stale','quit')
  and not exists(select from nova_evidence_private.player_alliance_log a
   where a.player_key=m.key and a.uid=m.uid and (a.server is null or a.server=m.zone::text)
     and not a.uncertain and a.seen>=m.ts and a.after_tag<>m.tag)
  and not coalesce(p.payload#>>'{fieldSources,sourceAllianceRank,source}'='Nova Scout'
     and p.payload->>'sourceAllianceRank' is null
     and m.ts<nova_evidence_private.move_time(p.payload#>>'{fieldSources,sourceAllianceRank,observedAt}'),false)
$$;
create function nova_evidence_private.nova_matching_store_before_bonus(action text,args jsonb) returns jsonb language plpgsql set search_path='' as $$
declare result jsonb; q text:=lower(trim(coalesce(args->>'query',''))); page_number integer; page_size integer; filter_node jsonb;
  simple_page boolean; has_filter boolean; rank_filter boolean;
begin
 if not nova_evidence_private.hub_reviewer(lower(args->>'staffEmail')) then raise exception 'Access denied';end if;
 if action='player-search' and args->>'directoryView'='true' then
  page_number:=greatest(0,least(100000,coalesce((args->>'page')::integer,0)));page_size:=coalesce((args->>'pageSize')::integer,25);
  if page_size not in (25,50,100) or length(q)>100 then raise exception 'Invalid directory request';end if;
  
 if args->>'sort'='profileFlag' and coalesce(args->>'direction','asc') not in ('asc','desc') then raise exception 'Invalid profile flag sort';end if;
 
 if args->>'sort'='allianceRank' and coalesce(args->>'direction','asc') not in ('asc','desc') then raise exception 'Invalid directory rank sort';end if;
 filter_node:=coalesce(args->'filter','{"mode":"all","children":[]}'::jsonb);
 
 
  if length(filter_node::text)>12000 then raise exception 'Filter too large';end if;
  perform nova_evidence_private.directory_filter_match('{}'::jsonb,filter_node);
  
  -- portal_thin_directory_v1. Validation above also rejects malformed groups.
  has_filter:=coalesce(filter_node->'children' <> '[]'::jsonb,true);
  rank_filter:=jsonb_path_exists(filter_node,'lax $.**.field ? (@ == "allianceRank")'::jsonpath,'{}',true);
  simple_page:=q='' and not has_filter and coalesce(args->>'sort','name')='name';
  with scout_ranks as materialized (select * from nova_scout_private.contact_scout_ranks(null)), flags as materialized (
   select m.player_key,jsonb_build_object('hardSave',bool_or(i.kind='hard_save'),'hardSaveLabel',string_agg(i.name,' · ') filter(where i.kind='hard_save'),'anticipatedExit',bool_or(i.kind='server_exit'),'exitLabel',string_agg(i.name,' · ') filter(where i.kind='server_exit')) as value
   from nova_evidence_private.player_initiatives i join nova_evidence_private.player_initiative_members m on m.initiative_id=i.id
   where m.active and i.enabled and (i.start_date is null or i.start_date<=(now() at time zone 'UTC')::date) and (i.end_date is null or i.end_date>=(now() at time zone 'UTC')::date) group by m.player_key
  ), 
  matched as materialized (
   select p.key,p.nm,
    case args->>'sort' when 'server' then p.fields->>'server' when 'alliance' then p.fields->>'alliance' end as grouping,
    case when args->>'sort'='allianceRank' then coalesce(sr.rank_value,p.fields->>'allianceRank') end as rk,
    case when args->>'sort'='profileFlag' then (nova_evidence_private.profile_flag_display(p.fields->'profileFlag')->>'sort')::integer end as flag_order
   from transfer_private.hub_directory_search p
   left join flags f on has_filter and f.player_key=p.key
   left join scout_ranks sr on (rank_filter or args->>'sort'='allianceRank') and sr.player_key=p.key
   where not simple_page
    and (q='' or strpos(p.nm,q)>0 or strpos(p.translated,q)>0 or strpos(p.alliance,q)>0
     or strpos(p.server,q)>0 or strpos(p.aliases,q)>0 or strpos(p.previous_names,q)>0)
    and case when not has_filter then true else
     nova_evidence_private.directory_filter_match(
      p.fields || coalesce(f.value,'{"hardSave":false,"anticipatedExit":false}'::jsonb)
      || case when rank_filter and sr.rank_value is not null then jsonb_build_object('allianceRank',sr.rank_value) else '{}'::jsonb end,
      filter_node) end
  ), visible as materialized (
   (select key,nm,null::text as grouping,null::text as rk,null::integer as flag_order
    from transfer_private.hub_directory_search where simple_page order by nm,key limit page_size offset page_number*page_size)
   union all
   (select * from matched order by
    case when args->>'direction'='desc' then right(rk,1)::integer end desc nulls last,
    right(rk,1)::integer asc nulls last,
    case when args->>'direction'='desc' then flag_order end desc nulls last,
    flag_order asc nulls last,grouping,nm,key limit page_size offset page_number*page_size)
  ), paged as (
   select p.key,p.payload,
    case when args->>'sort'='allianceRank' then v.rk else coalesce(sr.rank_value,nova_evidence_private.directory_alliance_rank(p.payload)) end as directory_rank,
    coalesce(f.value,'{"hardSave":false,"anticipatedExit":false}'::jsonb) as flags,
    row_number() over(order by
     case when args->>'direction'='desc' then right(v.rk,1)::integer end desc nulls last,
     right(v.rk,1)::integer asc nulls last,
     case when args->>'direction'='desc' then v.flag_order end desc nulls last,
     v.flag_order asc nulls last,v.grouping,v.nm,v.key) as position_
   from visible v join transfer_private.portal_records p on p.kind='players' and p.key=v.key
   left join flags f on f.player_key=v.key left join scout_ranks sr on sr.player_key=v.key
  ) select jsonb_build_object('totalCount',case when simple_page then
  (select count(*) from transfer_private.hub_directory_search)
  else (select count(*) from matched) end,'players',coalesce((select jsonb_agg(jsonb_build_object('key',key,'name',payload->>'name','allianceRank',payload->>'allianceRank',
   'retiredName',case when (select nova_evidence_private.avr_leader(lower(args->>'staffEmail'))) then
    (select h.label from nova_evidence_private.owner_history h
     where h.player_key=paged.key and h.uid=paged.payload->>'sourceUid'
      and h.decision in ('deleted','stale','quit') and h.label<>paged.payload->>'name'
      and h.id=(select max(last.id) from nova_evidence_private.owner_history last
        where last.player_key=h.player_key and last.uid=h.uid and last.decision<>'same')
      and exists(select from nova_evidence_private.owner_directory od where od.key=h.player_key and od.uid=h.uid)
     limit 1) end,'directoryAllianceRank',directory_rank,'alliance',payload->>'alliance','server',payload->>'server','power',payload->>'power','kills',payload->>'kills','profession',payload->>'profession')||flags order by position_) from paged),'[]'::jsonb)) into result;
  return result;
 end if;
 result:=nova_evidence_private.nova_matching_store_before_initiatives(action,args);
 if action='player-search' then select coalesce(jsonb_agg(item||nova_evidence_private.player_plan_flags(item->>'key') order by ord),'[]'::jsonb) into result from jsonb_array_elements(result) with ordinality x(item,ord);end if;
 return result;
end $$;
