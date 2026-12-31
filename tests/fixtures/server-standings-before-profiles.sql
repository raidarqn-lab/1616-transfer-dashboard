CREATE OR REPLACE FUNCTION nova_scout_private.server_standings(args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
 zone integer:=1616; servers_ jsonb;
 metric_ text:=args->>'board'; target timestamptz; times_ jsonb;
 active_ nova_scout_private.score_snapshots%rowtype;
 prior_ nova_scout_private.score_snapshots%rowtype;
 results_ jsonb; alliances_ jsonb; aid text:=args->>'allianceId'; period_ text:='server';
begin
 if not exists(select from nova_evidence_private.hub_staff h where h.email=lower(args->>'staffEmail')
    and h.status='active' and (h.role='master' or
      (h.role in ('r4','alliance_admin') and h.alliances @> '["NvSP"]'::jsonb)))
 then return '{"allowed":false}';end if;
 if args ? 'server' then
  if (jsonb_typeof(args->'server')='number' and args->>'server' ~ '^[1-9][0-9]{0,5}$') is not true
  then return '{"allowed":false}';end if;
  zone:=(args->>'server')::integer;
 end if;
 select jsonb_agg(id order by id) into servers_ from (
  select 1616 id union select server_id from nova_scout_private.score_snapshots where period_type in ('server','roster')
 ) available;
 if metric_='members' then
  period_:='roster';
  with seen as (
    select distinct on(alliance_id) alliance_id,observed_at latest,standings
    from nova_scout_private.score_snapshots where server_id=zone and period_type='roster'
    order by alliance_id,observed_at desc,received_at desc,fingerprint desc
  ), tagged as (
    -- An untagged refresh must not erase an earlier explicit roster tag.
    select distinct on(alliance_id) alliance_id,roster_tag,observed_at
    from nova_scout_private.score_snapshots where server_id=zone and period_type='roster' and roster_tag is not null
    order by alliance_id,observed_at desc,received_at desc,fingerprint desc
  ), boards as (
    select distinct on(metric) metric,observed_at,standings from nova_scout_private.score_snapshots
    where server_id=zone and period_type='server' order by metric,observed_at desc,received_at desc,fingerprint desc
  ), ranked as (
    select distinct on(t->>'uid') t->>'uid' id,nullif(t->>'tag','') tag,t->>'name' label,observed_at
    from boards cross join lateral jsonb_array_elements(standings) t
    where metric in ('alliance_power','alliance_kills')
    order by t->>'uid',observed_at desc,metric
  ), players as (
    select p->>'uid' uid,p->>'tag' tag,observed_at
    from boards cross join lateral jsonb_array_elements(standings) p
    where metric not in ('alliance_power','alliance_kills') and nullif(p->>'tag','') is not null
  ), agreed as (
    -- Only use an inferred tag as a last resort. Require independent exact
    -- members, one server, close capture times, and no conflicting evidence.
    select x.alliance_id,min(p.tag) tag from seen x cross join lateral jsonb_array_elements(x.standings) m
    join players p on p.uid=m->>'uid'
    where p.observed_at between x.latest-interval '24 hours' and x.latest+interval '24 hours'
    group by x.alliance_id having count(distinct p.uid)>=3 and count(distinct p.tag)=1
  ), resolved as (
    select x.*,r.label,r.tag ranked_tag,l.name stored_name,l.tag stored_tag,
      coalesce(case when r.observed_at>=t.observed_at then r.tag end,t.roster_tag,r.tag,l.tag,a.tag) tag
    from seen x left join tagged t using(alliance_id) left join ranked r on r.id=x.alliance_id
      left join nova_scout_private.alliance_labels l on zone=1616 and l.id=x.alliance_id
      left join agreed a on a.alliance_id=x.alliance_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',x.alliance_id,'tag',x.tag,
    'name',case when x.tag is not distinct from x.ranked_tag then x.label when x.tag=x.stored_tag then x.stored_name end,
    'leader',(select m->>'name' from jsonb_array_elements(x.standings) m where m->>'role'='5' limit 1),
    'first',x.standings->0->>'name','count',jsonb_array_length(x.standings),'latest',x.latest)
    order by x.latest desc,x.alliance_id),'[]') into alliances_ from resolved x;
  aid:=coalesce(aid,alliances_->0->>'id');
 else aid:=null;end if;
 target:=(args->>'capturedAt')::timestamptz;
 select coalesce(jsonb_agg(x.observed_at order by x.observed_at desc),'[]') into times_
 from (select distinct observed_at from nova_scout_private.score_snapshots
       where server_id=zone and period_type=period_ and metric=metric_ and alliance_id is not distinct from aid order by observed_at desc limit 100) x;
 select * into active_ from nova_scout_private.score_snapshots where server_id=zone and period_type=period_ and metric=metric_ and alliance_id is not distinct from aid
    and (target is null or observed_at=target) order by observed_at desc,received_at desc,fingerprint desc limit 1;
 select * into prior_ from nova_scout_private.score_snapshots where server_id=zone and period_type=period_ and metric=metric_ and alliance_id is not distinct from aid
    and observed_at<active_.observed_at order by observed_at desc,received_at desc,fingerprint desc limit 1;
 with current_rows as (
    select * from jsonb_to_recordset(active_.standings) t(uid text,name text,tag text,rank integer,score bigint,role int,hq int,"professionLevel" int,"professionType" int,kills bigint)
 ), before_rows as (
    select * from jsonb_to_recordset(prior_.standings) t(uid text,rank integer,score bigint,role int,hq int,"professionLevel" int,"professionType" int,kills bigint)
 ), matched as (
    select r.payload->>'sourceUid' uid,min(r.key) as player_key
    from transfer_private.portal_records r join current_rows a on r.payload->>'sourceUid'=a.uid
    where zone=1616 and r.kind='players' and (period_<>'roster' or aid='a39f9c7335294b0785014b0cebd21764') and metric_ not in ('alliance_kills','alliance_power')
     and coalesce(r.payload->>'deleted','false')<>'true'
     and coalesce(r.payload->>'status','')<>'deleted' and nullif(r.payload->>'mergedInto','') is null
    group by r.payload->>'sourceUid' having count(*)=1 and bool_and(nova_evidence_private.is_current_nvsp(r.payload))
 )
 select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('rank',a.rank,'name',a.name,'tag',a.tag,
    'role',a.role,'hq',a.hq,'previousRole',b.role,'previousHQ',b.hq,
    'professionLevel',a."professionLevel",'professionType',a."professionType",'kills',a.kills,
    'previousProfessionLevel',b."professionLevel",'previousProfessionType',b."professionType",'previousKills',b.kills,
    'rosterId',case when metric_ in ('alliance_power','alliance_kills') and exists(
      select from nova_scout_private.score_snapshots s where s.server_id=zone and s.period_type='roster'
      and s.alliance_id=a.uid) then a.uid end,
    'score',a.score,'key',m.player_key,'previousRank',b.rank,'previousScore',b.score))
    order by a.rank),'[]') into results_ from current_rows a left join before_rows b using(uid) left join matched m using(uid);
 return jsonb_build_object('allowed',true,'server',zone,'servers',servers_,'board',metric_,'alliances',alliances_,'allianceId',aid,'captures',times_,'observedAt',active_.observed_at,
    'previousAt',prior_.observed_at,'results',results_);
end $function$;
