-- Preserve the authorized directory reader and its response. Keep full player
-- documents out of the count and sort, including when a page is out of range.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create index if not exists portal_directory_name_v1
 on transfer_private.portal_records (lower(payload->>'name'),key)
 where kind='players' and coalesce(payload->>'deleted','false')<>'true';

do $migration$
declare
 src text:=pg_get_functiondef('nova_evidence_private.nova_matching_store_before_bonus(text,jsonb)'::regprocedure);
 first_ integer:=strpos(src,'matched as materialized (');
 last_ integer:=strpos(src,') select jsonb_build_object(''totalCount'',');
 search_ text:=substring(src from 'and [(]q='''' or strpos.*?previousGameNames.*?,q[)]>0[)]');
begin
 if strpos(src,'portal_thin_directory_v1')>0 then return;end if;
 if first_=0 or last_<=first_ or search_ is null
    or strpos(src,'directory_alliance_rank_v1')=0
    or strpos(src,'perform nova_evidence_private.directory_filter_match(')=0
    or strpos(src,'if not nova_evidence_private.hub_reviewer(')=0 then
  raise exception 'Directory reader changed. Review pagination before applying.';
 end if;
 src:=replace(src,'filter_node jsonb;', $vars$filter_node jsonb;
  simple_page boolean; has_filter boolean; rank_filter boolean;$vars$);
 src:=replace(src,'with flags as materialized (',$vars$
  -- portal_thin_directory_v1. Validation above also rejects malformed groups.
  has_filter:=coalesce(filter_node->'children' <> '[]'::jsonb,true);
  rank_filter:=jsonb_path_exists(filter_node,'lax $.**.field ? (@ == "allianceRank")'::jsonpath,'{}',true);
  simple_page:=q='' and not has_filter and coalesce(args->>'sort','name')='name';
  with flags as materialized ($vars$);
 first_:=strpos(src,'matched as materialized (');
 last_:=strpos(src,') select jsonb_build_object(''totalCount'',');
 src:=left(src,first_-1)||$page$
  matched as materialized (
   select p.key,lower(p.payload->>'name') as nm,
    case args->>'sort' when 'server' then p.payload->>'server' when 'alliance' then p.payload->>'alliance' end as grouping,
    case when args->>'sort'='allianceRank' then nova_evidence_private.directory_alliance_rank(p.payload) end as rk,
    case when args->>'sort'='profileFlag' then (nova_evidence_private.profile_flag_display(p.payload->'profileFlag')->>'sort')::integer end as flag_order
   from transfer_private.portal_records p left join flags f on f.player_key=p.key
   where not simple_page and p.kind='players' and coalesce(p.payload->>'deleted','false')<>'true'
    $page$||search_||$page$
    and case when not has_filter then true else
     nova_evidence_private.directory_filter_match(
      p.payload || coalesce(f.value,'{"hardSave":false,"anticipatedExit":false}'::jsonb)
      || case when rank_filter then jsonb_build_object('allianceRank',nova_evidence_private.directory_alliance_rank(p.payload)) else '{}'::jsonb end,
      filter_node) end
  ), visible as materialized (
   (select key,lower(payload->>'name') as nm,null::text as grouping,null::text as rk,null::integer as flag_order
    from transfer_private.portal_records
    where simple_page and kind='players' and coalesce(payload->>'deleted','false')<>'true'
    order by lower(payload->>'name'),key limit page_size offset page_number*page_size)
   union all
   (select * from matched order by
    case when args->>'direction'='desc' then right(rk,1)::integer end desc nulls last,
    right(rk,1)::integer asc nulls last,
    case when args->>'direction'='desc' then flag_order end desc nulls last,
    flag_order asc nulls last,grouping,nm,key limit page_size offset page_number*page_size)
  ), paged as (
   select p.key,p.payload,
    case when args->>'sort'='allianceRank' then v.rk else nova_evidence_private.directory_alliance_rank(p.payload) end as directory_rank,
    coalesce(f.value,'{"hardSave":false,"anticipatedExit":false}'::jsonb) as flags,
    row_number() over(order by
     case when args->>'direction'='desc' then right(v.rk,1)::integer end desc nulls last,
     right(v.rk,1)::integer asc nulls last,
     case when args->>'direction'='desc' then v.flag_order end desc nulls last,
     v.flag_order asc nulls last,v.grouping,v.nm,v.key) as position_
   from visible v join transfer_private.portal_records p on p.kind='players' and p.key=v.key
   left join flags f on f.player_key=v.key
  $page$||substr(src,last_);
 src:=replace(src,'(select count(*) from matched)',$count$case when simple_page then
  (select count(*) from transfer_private.portal_records where kind='players' and coalesce(payload->>'deleted','false')<>'true')
  else (select count(*) from matched) end$count$);
 src:=replace(src,'||flags) from paged','||flags order by position_) from paged');
 if strpos(src,'||flags order by position_')=0 or strpos(src,'case when simple_page then')=0 then
  raise exception 'Unexpected directory projection';
 end if;
 execute src;
end $migration$;
commit;
