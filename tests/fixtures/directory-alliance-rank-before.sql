-- Inspected profile/auth function shapes only; no production records or credentials.
CREATE OR REPLACE FUNCTION public.nova_bounty_store(action text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if action in ('vs-reserve','vs-slot','vs-uploaded','vs-commit') then return nova_evidence_private.staff_score_upload(action,args);end if;
 if action='review-list' then
  if not coalesce(nova_evidence_private.hub_reviewer(lower(args->>'staffEmail')),false) then raise exception 'Access denied';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'bounty',b.bounty_reference,'gameDate',b.game_date,'state',b.state,'fileCount',greatest(coalesce(jsonb_array_length(b.manifest),0),(select count(*) from nova_evidence_private.files f where f.batch_id=b.id)),'points',b.points_awarded,'reviewNote',b.review_note,'reviewedAt',b.reviewed_at,'submittedAt',b.submitted_at,'playerKey',b.member_id,'profileName',coalesce(p.payload->>'name',b.notes->>'pinnedName','Member'),'archiveState',a.state,'archiveError',a.error) order by coalesce(b.reviewed_at,b.created_at) desc),'[]'::jsonb) into result
  from (select * from nova_evidence_private.batches where case when args->>'scope'='history' then state in ('approved','rejected') else state='pending_review' end order by coalesce(reviewed_at,created_at) desc limit case when args->>'scope'='history' then 200 else 50 end) b
  left join transfer_private.portal_records p on p.kind='players' and p.key=b.member_id
  left join nova_evidence_private.drive_archives a on a.batch_id=b.id;
  return result;
 end if;
 
  
 result:=nova_evidence_private.bounty_before_management(action,args);
 -- full_profile_flag_response_v1: preserve all existing authentication and
 -- mutation paths. Enrich only the exact key already returned by a plain read.
 if action='profile' and nullif(args->>'profileOperation','') is null
  and nullif(args->>'hrOperation','') is null
  and nullif(args->>'playerKey','') is not null
  and jsonb_typeof(result)='object' and not(result ? 'error')
  and result->>'ok' is distinct from 'false'
  and jsonb_typeof(result->'key')='string' and result->>'key'=args->>'playerKey'
  and jsonb_typeof(result->'details')='object' then
  result:=result || coalesce((
   select jsonb_build_object('profileFlag',flag.value,
    'details',result->'details'||jsonb_build_object('profileFlag',flag.value))
   from transfer_private.portal_records stored_player
   cross join lateral (select case when jsonb_typeof(stored_player.payload->'profileFlag')='string'
    then stored_player.payload->'profileFlag' else 'null'::jsonb end as value) flag
   where stored_player.kind='players' and stored_player.key=result->>'key'
  ),'{}'::jsonb);
 end if;
 return result;
 
  
end $function$
;
CREATE OR REPLACE FUNCTION nova_evidence_private.roster_leader_eligible(account uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from nova_evidence_private.manual_accounts a join transfer_private.portal_records p on p.kind='players' and p.key=a.player_key left join nova_evidence_private.r3_plus d on d.player_key=p.key where a.account_id=account and a.active and a.leader_email is null and coalesce(a.account_type,'') not in ('applicant_messenger','leadership_report') and nova_evidence_private.is_current_nvsp(p.payload) and (p.payload->>'allianceRank' in ('R4','R5') or (p.payload->>'allianceRank'='R3' and d.enabled)))
$function$
;
