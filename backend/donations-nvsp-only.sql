begin;
-- Add the NvSP constraint to the existing auto-save function without replacing its other behavior.
do $patch$ declare source text;needle text:='  select * into s from nova_evidence_private.published_scores';begin
 source:=pg_get_functiondef('nova_evidence_private.sync_review_scores(jsonb)'::regprocedure);
 if source not like '%Choose a current NvSP member for this donation total.%' then
  if position(needle in source)=0 then raise exception 'Auto-save function changed; review the migration before applying';end if;
  source:=replace(source,needle,$guard$  if metric_name='donations' and (tag is distinct from 'NvSP' or r->>'allianceServer' is distinct from '1616' or nova_evidence_private.canonical_alliance_tag(p.payload->>'alliance') is distinct from 'NvSP' or p.payload->>'server' is distinct from '1616') then problem:='Choose a current NvSP member for this donation total.';end if;
$guard$||needle);
  execute source;
 end if;
end $patch$;

create or replace function public.nova_score_store(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if action='approve-review' and exists(select 1 from nova_evidence_private.batches where id=args->>'batchId' and bounty_reference like 'DN%') then
  if not nova_evidence_private.hub_reviewer(lower(args->>'staffEmail')) then raise exception 'Access denied';end if;
  if exists(select 1 from nova_evidence_private.review_drafts d cross join lateral jsonb_array_elements(d.rows) r left join transfer_private.portal_records p on p.kind='players' and p.key=r->>'playerKey' where d.batch_id=args->>'batchId' and r->>'excluded' is distinct from 'true' and (nova_evidence_private.canonical_alliance_tag(r->>'alliance') is distinct from 'NvSP' or r->>'allianceServer' is distinct from '1616' or p.key is null or nova_evidence_private.canonical_alliance_tag(p.payload->>'alliance') is distinct from 'NvSP' or p.payload->>'server' is distinct from '1616' or p.payload->>'deleted'='true' or nullif(p.payload->>'mergedInto','') is not null)) then raise exception 'Donations can only be recorded for current NvSP members. Correct the player matches first.';end if;
 end if;
 if action='reject-review' and exists(select 1 from nova_evidence_private.batches b join nova_evidence_private.published_scores s on s.batch_id=b.id where b.id=args->>'batchId' and b.notes->>'autoScoreSync'='1') then raise exception 'This upload has saved scores. Exclude unwanted rows in the review before rejecting it.';end if;
 return nova_evidence_private.score_before_auto_scores(action,args);
end $$;
commit;
