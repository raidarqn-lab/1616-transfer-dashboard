begin;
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
