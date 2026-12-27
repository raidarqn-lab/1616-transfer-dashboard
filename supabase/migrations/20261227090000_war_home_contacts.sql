-- Estimates only. Leave profile keys and the original event unchanged.
set local lock_timeout='3s';
CREATE OR REPLACE FUNCTION nova_scout_private.war_origin(k text, label text, tag_ text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare p jsonb; zone text; title text; hint text; how text;
begin
 if k is not null then
  select payload into p from transfer_private.portal_records where kind='players' and key=k;
  how:='profile';
 else
  select case when count(*)=1 then (array_agg(payload))[1] end into p
  from transfer_private.portal_records where kind='players'
   and lower(trim(payload->>'name'))=lower(trim(label))
   and nullif(payload->>'mergedInto','') is null
   and coalesce(payload->>'deleted','false')<>'true'
   and coalesce(payload->>'status','') not in ('retired','deleted')
   and coalesce(payload->>'historicalOnly','')<>'true';
  how:='name';
  if tag_='NvSP' and p->>'server' is distinct from '1616' then p:=null;end if;
  if tag_<>'' and coalesce(p->>'alliance','') not in ('','Unknown',tag_) then p:=null;end if;
 end if;
 if nullif(p->>'mergedInto','') is not null or p->>'deleted'='true'
    or p->>'status' in ('retired','deleted') or p->>'historicalOnly'='true' then p:=null;end if;
 -- Guard the candidate against duplicate records for the same game UID.
 -- A directory UID alone cannot prove who appeared in a name-only event.
 if coalesce(p->>'sourceUid','')~'^[1-9][0-9]*$' then
  select case when count(distinct d.payload->>'server')=1 then min(d.payload->>'server') end
   into zone from transfer_private.portal_records d
   where d.kind='players' and d.payload->>'sourceUid'=p->>'sourceUid'
    and nullif(d.payload->>'mergedInto','') is null
    and coalesce(d.payload->>'deleted','false')<>'true'
    and coalesce(d.payload->>'status','') not in ('retired','deleted')
    and coalesce(d.payload->>'historicalOnly','')<>'true';
  if zone is distinct from p->>'server' then zone:=null; end if;
 end if;
 if zone is null and coalesce(tag_,'')<>'' and tag_ not in ('Unknown','Untagged','Tagless') then
  -- A collision on another server should not erase a well-attested tag.
  -- Require a unique zone, or at least ten independent IDs with 95% agreement.
  with counts as (
    select payload->>'server' as s,count(distinct payload->>'sourceUid') n
    from transfer_private.portal_records
    where kind='players' and payload->>'alliance'=tag_
     and nullif(payload->>'mergedInto','') is null
     and coalesce(payload->>'deleted','false')<>'true'
     and coalesce(payload->>'status','') not in ('retired','deleted')
     and coalesce(payload->>'historicalOnly','')<>'true'
     and payload->>'sourceUid'~'^[1-9][0-9]*$' and payload->>'server'~'^[1-9][0-9]{0,5}$'
    group by 1
  ), ranked as (
    select s,n,sum(n) over () total from counts order by n desc limit 1
  )
  select s,case when n=1 then 'tag' else 'alliance' end into zone,how
   from ranked where n=total or (n>=10 and 100*n>=95*total);
  if zone is null then
   select min(server) into zone from nova_scout_private.war_alliance_names where tag=tag_ having count(*)=1;
   how:='tag';
  end if;
  if tag_='NvSP' and zone<>'1616' then zone:=null;end if;
 end if;
 hint:=case when tag_<>'' then tag_ when p->>'alliance' not in ('','Unknown','Untagged','Tagless') then p->>'alliance' end;
 if zone is null or zone!~'^[1-9][0-9]{0,5}$' then
  if hint is null then return null;end if;
  return jsonb_build_object('tag',hint);
 end if;
 if zone='1616' then
  select name into title from nova_scout_private.alliance_labels where tag=hint;
 end if;
 if title is null then
  select name into title from nova_scout_private.war_alliance_names where server=zone and tag=hint;
 end if;
 return jsonb_strip_nulls(jsonb_build_object('server',zone,'source',how,'allianceName',title,'tag',hint,
   'currentTag',case when how='profile' and p->>'alliance' not in ('','Unknown','Untagged','Tagless',hint) then p->>'alliance' end));
end $function$
;
