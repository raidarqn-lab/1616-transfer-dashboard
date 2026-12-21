-- Directory refresh uses the same record identity as the contact pages.
-- A linked numeric ID can be a JSON number or a string. An imported contact
-- can instead have an opaque ID, or only the original record key.
set local lock_timeout='2s';
create or replace function public.transfer_portal_refresh_state(actor_email text, since_revision bigint)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare authorized jsonb; result jsonb;
begin
 authorized:=public.transfer_portal_profile_state(actor_email);
 if since_revision is null or since_revision<0 or since_revision>(authorized->>'revision')::bigint then
  return public.transfer_portal_state(actor_email);
 end if;
 select coalesce(jsonb_object_agg(kind,records),'{}'::jsonb) into result from (
  select r.kind,jsonb_object_agg(r.key,
   (case when r.kind='players' and r.revision<=since_revision
     and coalesce(n.revision,0)<=since_revision
    then jsonb_strip_nulls(jsonb_build_object(
     'id',r.payload->'id','deleted',r.payload->'deleted',
     'mergedInto',r.payload->'mergedInto','applicationId',r.payload->'applicationId',
     'applicationIds',r.payload->'applicationIds','sourceUid',r.payload->'sourceUid'))
    else r.payload end)
   -- Preserve the stored ID type. Supply a key on both full and compact rows.
   ||case when r.kind='players' and r.payload->>'id' is null
      then jsonb_build_object('id',r.key,'_rev',r.revision)
      else jsonb_build_object('_rev',r.revision) end) as records
  from transfer_private.portal_records r
  -- Numeric alias buckets use two digits. The portal uses "NaN" for
  -- nonnumeric IDs, even when the last two characters happen to be digits.
  left join transfer_private.portal_records n on n.kind='derivedNames'
   and n.key=case when r.kind='players' then
    case when coalesce(r.payload->>'id',r.key) ~ '^[0-9]+$'
     then right('00'||coalesce(r.payload->>'id',r.key),2)
     else 'NaN' end
   end
  group by r.kind
 ) grouped;
 return authorized||jsonb_build_object('state',result);
end $function$;
revoke all on function public.transfer_portal_refresh_state(text,bigint) from public,anon,authenticated;
grant execute on function public.transfer_portal_refresh_state(text,bigint) to service_role;
