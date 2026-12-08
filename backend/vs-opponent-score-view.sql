begin;
-- Read-only projection inside the existing authorized endpoint. Existing grants are retained.
create or replace function nova_evidence_private.vs_opponent_result(w date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r nova_evidence_private.vs_opponents;members jsonb;
begin
 select * into r from nova_evidence_private.vs_opponents where week=w;
 if not found then return jsonb_build_object('week',w,'revision',0,'opponent',null,'members','[]'::jsonb,'scoresIncluded',true);end if;
 select coalesce(jsonb_agg(m.value||jsonb_build_object('contactKey',case when c.n=1 then c.key end,'daily',jsonb_build_object('vs',coalesce(sc.summary,jsonb_build_object('days','{}'::jsonb,'weeklyTotal',null))),'linkState',case when c.n=1 then 'linked' when c.n>1 then 'duplicate-uid' else 'new-contact' end,'contactName',case when c.n=1 then c.payload->>'name' end,'previousNames',case when c.n=1 then coalesce(c.payload->'previousGameNames','[]') else '[]'::jsonb end,'aliases',case when c.n=1 then coalesce(c.payload->'aliases','[]') else '[]'::jsonb end)),'[]'::jsonb) into members
 from jsonb_array_elements(coalesce(r.roster->'members','[]')) m(value)
 left join lateral (select count(*) n,min(p.key) key,(jsonb_agg(p.payload))->0 payload from transfer_private.portal_records p where p.kind='players' and p.payload->>'sourceUid'=m.value->>'uid' and coalesce(p.payload->>'deleted','false')<>'true' and nullif(p.payload->>'mergedInto','') is null)c on true
 left join lateral (
  select jsonb_build_object('days',coalesce(jsonb_object_agg(period_start::text,score) filter(where period_type='day'),'{}'::jsonb),'weeklyTotal',max(score) filter(where period_type='week')) summary
  from (
   select distinct on(s.period_type,s.period_start) s.period_type,s.period_start,s.score
   from nova_evidence_private.published_scores s join nova_evidence_private.batches b on b.id=s.batch_id
   where c.n=1 and s.player_key=c.key and s.metric='vs' and b.state='approved'
    and lower(trim(s.alliance))=lower(trim(r.tag))
    and s.period_start between w and w+5
    and (s.period_type='day' or (s.period_type='week' and s.period_start=w))
   order by s.period_type,s.period_start,s.published_at desc,s.id desc
  ) latest
 ) sc on true;
 return jsonb_build_object('week',w,'revision',r.revision,'opponent',jsonb_build_object('server',r.server,'tag',r.tag),'retrievedAt',r.roster->'at','members',members,'scoresIncluded',true);
end;$$;
commit;
