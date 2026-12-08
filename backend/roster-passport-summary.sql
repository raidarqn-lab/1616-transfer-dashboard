-- Add a small projection to explicitly requested, already-authorized roster pages.
-- No stored player data, ranks, permissions, history or matching rules are changed.
begin;
do $$ declare source text; begin
 if to_regprocedure('nova_evidence_private.matching_before_passport_summary(text,jsonb)') is null then
  source:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
  execute replace(source,'public.nova_matching_store(', 'nova_evidence_private.matching_before_passport_summary(');
 end if;
end $$;
revoke all on function nova_evidence_private.matching_before_passport_summary(text,jsonb) from public,anon,authenticated;
create or replace function public.nova_matching_store(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 result:=nova_evidence_private.matching_before_passport_summary(action,args);
 -- Keep the previous route's authorization and result filtering before enrichment.
 if action='player-search' and args->>'passportSummaries'='true'
  and args->>'alliance'='NvSP' and args->>'server'='1616'
  and jsonb_typeof(result)='array'
  and exists(select 1 from nova_evidence_private.hub_staff
   where email=lower(args->>'staffEmail') and status='active' and (role='master' or alliances ? 'NvSP')) then
  select coalesce(jsonb_agg(item || case when nova_evidence_private.is_current_nvsp(p.payload)
   then jsonb_build_object('passportSummary',jsonb_build_object('version',1,
    'current',case when jsonb_typeof(p.payload->'memberIntake')='object' then jsonb_build_object(
     'squads',p.payload#>'{memberIntake,squads}',
     'profession',p.payload#>'{memberIntake,profession}',
     'coupons',p.payload#>'{memberIntake,coupons}',
     'updatedAt',p.payload#>'{memberIntake,updatedAt}',
     'planning',jsonb_build_object('hasGifts',p.payload#>'{memberIntake,planning,hasGifts}',
       'willing',p.payload#>'{memberIntake,planning,willing}',
       'giftCount',p.payload#>'{memberIntake,planning,giftCount}')) else null end,
    'prefill',case when p.payload#>'{memberIntakePrefill,coupons}' is not null
      then jsonb_build_object('coupons',p.payload#>'{memberIntakePrefill,coupons}') else null end))
   else '{}'::jsonb end order by ordinal),'[]'::jsonb) into result
  from jsonb_array_elements(result) with ordinality entry(item,ordinal)
  left join transfer_private.portal_records p on p.kind='players' and p.key=item->>'key';
 end if;
 return result;
end $$;
commit;
