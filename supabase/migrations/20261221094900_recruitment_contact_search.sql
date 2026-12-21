-- Search the server index and rank identities before building display profiles.
-- Keep name eligibility and alias sources aligned with recruitment_waitlist_contact.
create or replace function nova_evidence_private.recruitment_waitlist_contacts(query_value text,page_value integer,is_owner boolean)
returns jsonb language sql stable security definer set search_path='' as $$
 with matches as (
  select p.key,lower(btrim(f.name#>>'{}')) as nm
  from transfer_private.portal_records p
  cross join lateral jsonb_to_record(p.payload) as f(
   name jsonb,deleted text,"mergedInto" text,nickname jsonb,"translatedName" jsonb,
   "previousName" jsonb,aliases jsonb,"previousGameNames" jsonb)
  where p.kind='players' and p.payload->>'server'='1616'
   and (is_owner or not exists (
    select from nova_evidence_private.recruitment_waitlist r where r.private_name and r.player_key=p.key))
   and coalesce(f.deleted,'false')<>'true' and nullif(btrim(f."mergedInto"),'') is null
   and jsonb_typeof(f.name)='string' and char_length(btrim(f.name#>>'{}')) between 1 and 120
   and btrim(f.name#>>'{}') !~* '^new\s+contact$'
   and (query_value='' or strpos(lower(btrim(f.name#>>'{}')),lower(query_value))>0 or exists (
    select from (
     select btrim(v#>>'{}') as alt
     from (values(f.nickname),(f."translatedName"),(f."previousName")) scalar(v)
     where jsonb_typeof(v)='string'
     union all
     select btrim(case jsonb_typeof(v) when 'string' then v#>>'{}' when 'object' then v->>'name' end)
     from jsonb_array_elements(
      (case when jsonb_typeof(f.aliases)='array' then f.aliases else '[]'::jsonb end) ||
      (case when jsonb_typeof(f."previousGameNames")='array' then f."previousGameNames" else '[]'::jsonb end)
     ) names(v)
    ) alternatives
    where alt !~* '^new\s+contact$' and strpos(lower(alt),lower(query_value))>0
   ))
 ), page as materialized (
  select key,nm,case when nm=lower(query_value) then 0
   when starts_with(nm,lower(query_value)) then 1 else 2 end as rank
  from matches order by rank,nm,key limit 51 offset page_value*50
 ), shown as (
  select * from page order by rank,nm,key limit 50
 )
 select jsonb_build_object('kind','recruitment-waitlist','page',page_value,
  'hasMore',(select count(*)>50 from page),
  'contacts',coalesce(jsonb_agg(
   (nova_evidence_private.recruitment_waitlist_contact(s.key,p.payload)
    -'contactAvailable'-'contactStatus'-'contactReason') ||
   jsonb_build_object('waitingEntryId',r.id) order by s.rank,s.nm,s.key
  ),'[]'::jsonb))
 from shown s
 join transfer_private.portal_records p on p.kind='players' and p.key=s.key
 left join nova_evidence_private.recruitment_waitlist r on r.player_key=s.key and r.status='waiting'
$$;
revoke all on function nova_evidence_private.recruitment_waitlist_contacts(text,integer,boolean) from public,anon,authenticated;
