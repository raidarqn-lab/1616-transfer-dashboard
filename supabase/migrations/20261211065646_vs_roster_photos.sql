begin;
create or replace function nova_evidence_private.vs_opponent_store(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor text:=lower(args->>'staffEmail');w date;prev nova_evidence_private.vs_opponents;next nova_evidence_private.vs_opponents;
 server_ integer;tag_ text;d jsonb:=args->'roster';m jsonb;ids text[]:=array[]::text[];at_ timestamptz;preview boolean:=args->>'operation'='preview';
 c transfer_private.portal_control%rowtype;events_ jsonb:='[]';receipt jsonb;n integer;k text;payload_ jsonb;stamp text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
 if not exists(select 1 from nova_evidence_private.hub_staff where email=actor and status='active' and(role='master' or alliances ? 'NvSP'))then raise exception 'Access denied';end if;
 if coalesce(args->>'week','')!~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' then return jsonb_build_object('error','Choose a valid VS week.');end if;
 w:=(args->>'week')::date;if extract(isodow from w)<>1 then return jsonb_build_object('error','Choose the Monday of the VS week.');end if;
 if action='hub-content-list' then return nova_evidence_private.vs_opponent_result(w);end if;
 if action<>'hub-content-save' or coalesce(args->>'operation','') not in ('set','preview','import') then raise exception 'Unknown opponent action';end if;
 if coalesce(args->>'revision','')!~'^[0-9]{1,15}$' then return jsonb_build_object('error','Reload the week before saving.');end if;
 perform pg_advisory_xact_lock(hashtextextended('vs-opponent:'||w::text,0));select * into prev from nova_evidence_private.vs_opponents where week=w for update;
 if coalesce(prev.revision,0)<>(args->>'revision')::bigint then return jsonb_build_object('error','Another leader changed this week. Reload before saving.');end if;
 if args->>'operation'='set' then
  if coalesce(args->>'server','')!~'^[0-9]{1,6}$' or length(trim(coalesce(args->>'tag',''))) not between 1 and 40 then return jsonb_build_object('error','Enter the alliance tag and server.');end if;
  server_:=(args->>'server')::integer;tag_:=trim(args->>'tag');
  if server_<1 or (server_=1616 and lower(tag_)='nvsp') or tag_~'[[:cntrl:]]' then return jsonb_build_object('error','Choose a valid opposing alliance.');end if;
  insert into nova_evidence_private.vs_opponents(week,server,tag,roster,revision,updated_by) values(w,server_,tag_,null,coalesce(prev.revision,0)+1,actor)
  on conflict(week) do update set server=excluded.server,tag=excluded.tag,roster=case when prev.server=excluded.server and lower(prev.tag)=lower(excluded.tag)then prev.roster else null end,revision=excluded.revision,updated_at=now(),updated_by=actor returning * into next;
 else
  if prev.week is null then return jsonb_build_object('error','Set this week’s opponent first.');end if;
  if jsonb_typeof(d) is distinct from 'object' or d->>'vsRoster' is distinct from '1' or d->>'wz' is distinct from prev.server::text or lower(d->>'alliance') is distinct from lower(prev.tag) or jsonb_typeof(d->'members') is distinct from 'array' then return jsonb_build_object('error','This export does not match this week’s opponent.');end if;
  if jsonb_array_length(d->'members') not between 1 and 150 or octet_length(d::text)>500000 then return jsonb_build_object('error','Use a full roster of 1–150 players.');end if;
  at_:=(d->>'at')::timestamptz;if at_ is null or not isfinite(at_) or at_>now()+interval '10 minutes' or at_<now()-interval '30 days' or at_<coalesce((prev.roster->>'at')::timestamptz,'-infinity')then return jsonb_build_object('error','Copy a fresh roster; older exports cannot replace a newer roster.');end if;
  -- Hold the contact writer lock across the UID check and optional creation.
  select * into strict c from transfer_private.portal_control where singleton for update;
  for m in select value from jsonb_array_elements(d->'members')loop
   if jsonb_typeof(m->'uid') is distinct from 'string' or m->>'uid'!~'^[0-9]{1,30}$' or m->>'uid'=any(ids) or jsonb_typeof(m->'name')is distinct from 'string' or length(trim(m->>'name'))not between 1 and 160 then return jsonb_build_object('error','Roster names and unique player IDs are required.');end if;ids:=array_append(ids,m->>'uid');
   if nullif(m->>'avatarUrl','') is not null and (jsonb_typeof(m->'avatarUrl') is distinct from 'string' or m->>'avatarUrl'!~'^https://lastwar-cdn[.]akamaized[.]net/[A-Za-z0-9/_?.=&%+-]+$' or length(m->>'avatarUrl')>2048) then return jsonb_build_object('error','Unsupported player photo address.');end if;
   select count(*) into n from transfer_private.portal_records where kind='players' and payload->>'sourceUid'=m->>'uid' and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;
   if n=0 then
    k:='lw-'||(m->>'uid');if exists(select 1 from transfer_private.portal_records where kind='players' and key=k)then return jsonb_build_object('error','An archived contact needs review before this roster can be imported.');end if;
    payload_:=jsonb_build_object('id',k,'general',true,'sourceUid',m->>'uid','name',trim(m->>'name'),'alliance',prev.tag,'server',prev.server::text,'createdAt',stamp,'updatedAt',stamp,'history',jsonb_build_array(jsonb_build_object('by',nova_evidence_private.admin_name(actor),'when',stamp,'source','LWServers VS opponent roster','text','Created from the reviewed opponent roster for week '||w::text)));
    events_:=events_||jsonb_build_array(jsonb_build_object('kind','players','key',k,'value',payload_));
   end if;
  end loop;
  if preview then return jsonb_build_object('ok',true,'total',jsonb_array_length(d->'members'),'newContacts',jsonb_array_length(events_),'existing',jsonb_array_length(d->'members')-jsonb_array_length(events_));end if;
  if jsonb_array_length(events_)>0 then
   if args->>'createMissing' is distinct from 'true' then return jsonb_build_object('error','Confirm adding the missing contacts before importing.');end if;
   receipt:=public.transfer_portal_commit(c.admin_email,c.revision,'vs-opponent-'||md5(w::text||d::text||c.revision::text),events_);
   if coalesce((receipt->>'retry')::boolean,false)or jsonb_array_length(receipt->'events')is distinct from jsonb_array_length(events_)then raise exception 'Contacts changed. Preview again';end if;
  end if;
  update nova_evidence_private.vs_opponents set roster=jsonb_build_object('vsRoster',1,'wz',prev.server,'alliance',prev.tag,'at',at_,'members',(select jsonb_agg(member order by ord) from (
    select jsonb_build_object('uid',value->>'uid','name',trim(value->>'name'),'avatarUrl',coalesce(nullif(value->>'avatarUrl',''),(select old->>'avatarUrl' from jsonb_array_elements(coalesce(prev.roster->'members','[]')) old where old->>'uid'=fresh_member.value->>'uid' limit 1))) member,ordinality ord from jsonb_array_elements(d->'members') with ordinality as fresh_member(value,ordinality)
    union all
    select value||jsonb_build_object('rosterMissing',true,'firstMissingAt',coalesce(value->>'firstMissingAt',at_::text)),1000+ordinality from jsonb_array_elements(coalesce(prev.roster->'members','[]')) with ordinality as prior(value,ordinality)
    where not exists(select 1 from jsonb_array_elements(d->'members') fresh where fresh->>'uid'=prior.value->>'uid')
   ) retained)),revision=prev.revision+1,updated_at=now(),updated_by=actor where week=w returning * into next;
 end if;
 insert into nova_evidence_private.vs_opponents_audit(week,actor,previous,next)values(w,actor,case when prev.week is not null then to_jsonb(prev)end,to_jsonb(next));
 return nova_evidence_private.vs_opponent_result(w)||jsonb_build_object('ok',true,'newContacts',jsonb_array_length(events_));
end;$$;
revoke all on function nova_evidence_private.vs_opponent_store(text,jsonb) from public,anon,authenticated;
-- Read-only projection inside the existing authorized endpoint. Existing grants are retained.
create or replace function nova_evidence_private.vs_opponent_result(w date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r nova_evidence_private.vs_opponents;members jsonb;
begin
 select * into r from nova_evidence_private.vs_opponents where week=w;
 if not found then return jsonb_build_object('week',w,'revision',0,'opponent',null,'members','[]'::jsonb,'scoresIncluded',true);end if;
 select coalesce(jsonb_agg(m.value||jsonb_build_object('avatarUrl',coalesce(nullif(m.value->>'avatarUrl',''),case when c.n=1 then c.payload->>'avatarUrl' end),'contactKey',case when c.n=1 then c.key end,'daily',jsonb_build_object('vs',coalesce(sc.summary,jsonb_build_object('days','{}'::jsonb,'weeklyTotal',null))),'linkState',case when c.n=1 then 'linked' when c.n>1 then 'duplicate-uid' else 'new-contact' end,'contactName',case when c.n=1 then c.payload->>'name' end,'previousNames',case when c.n=1 then coalesce(c.payload->'previousGameNames','[]') else '[]'::jsonb end,'aliases',case when c.n=1 then coalesce(c.payload->'aliases','[]') else '[]'::jsonb end) order by m.ord),'[]'::jsonb) into members
 -- A roster refresh describes current members, not everyone who participated this week.
 -- Retain accepted screenshot identities, including score 0, independently of current membership.
 from (
  select value,ordinality::bigint ord from jsonb_array_elements(coalesce(r.roster->'members','[]')) with ordinality
  union all
  select jsonb_build_object('uid',coalesce(nullif(p.payload->>'sourceUid',''),p.key),'name',coalesce(nullif(p.payload->>'name',''),s.player_name),'retainedForWeek',true),100000+row_number() over(order by p.key)
  from (
   select distinct on(ps.player_key) ps.player_key,ps.player_name
   from nova_evidence_private.published_scores ps join nova_evidence_private.batches b on b.id=ps.batch_id
   where ps.metric='vs' and ps.score>=0
    and (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1'))
    and lower(trim(ps.alliance))=lower(trim(r.tag)) and ps.server=r.server::text
    and ps.period_start between w and w+6
    and (ps.period_type='day' or (ps.period_type='week' and ps.period_start=w))
   order by ps.player_key,ps.published_at desc,ps.id desc
  ) s join transfer_private.portal_records p on p.kind='players' and p.key=s.player_key
  where p.kind='players' and coalesce(p.payload->>'deleted','false')<>'true' and nullif(p.payload->>'mergedInto','') is null
   and not exists(select 1 from jsonb_array_elements(coalesce(r.roster->'members','[]')) old where old->>'uid'=coalesce(nullif(p.payload->>'sourceUid',''),p.key))
 ) m(value,ord)
 left join lateral (select count(*) n,min(p.key) key,(jsonb_agg(p.payload))->0 payload from transfer_private.portal_records p where p.kind='players' and coalesce(nullif(p.payload->>'sourceUid',''),p.key)=m.value->>'uid' and coalesce(p.payload->>'deleted','false')<>'true' and nullif(p.payload->>'mergedInto','') is null)c on true
 left join lateral (
  select jsonb_build_object('days',coalesce(jsonb_object_agg(period_start::text,score) filter(where period_type='day'),'{}'::jsonb),'weeklyTotal',max(score) filter(where period_type='week')) summary
  from (
   select distinct on(s.period_type,s.period_start) s.period_type,s.period_start,s.score
   from nova_evidence_private.published_scores s join nova_evidence_private.batches b on b.id=s.batch_id
   where c.n=1 and s.player_key=c.key and s.metric='vs' and (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1'))
    and lower(trim(s.alliance))=lower(trim(r.tag)) and s.server=r.server::text
    and s.period_start between w and w+6
    and (s.period_type='day' or (s.period_type='week' and s.period_start=w))
   order by s.period_type,s.period_start,s.published_at desc,s.id desc
  ) latest
 ) sc on true;
 return jsonb_build_object('week',w,'revision',r.revision,'opponent',jsonb_build_object('server',r.server,'tag',r.tag),'retrievedAt',r.roster->'at','members',members,'scoresIncluded',true);
end;$$;
commit;
