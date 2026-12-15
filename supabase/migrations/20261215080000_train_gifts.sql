-- NvSP train gifts. playerKey remains the owner for award validation, cooldowns
-- and rotation. Only conductor-facing views project the gift recipient.
begin;
select pg_advisory_xact_lock(1616,2727);
create or replace function nova_evidence_private.train_gift_row(r jsonb, prior jsonb, w date, today date, leaders jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
 owner_key text:=nullif(r->>'playerKey','');
 recipient text:=nullif(r->>'giftPlayerKey','');
 previous text:=nullif(prior->>'giftPlayerKey','');
 member jsonb;
begin
 r:=r-'giftName'-'giftedByName'-'giftedByKey'-'giftPlayerKey';
 if recipient is null and previous is null then return r; end if;
 if recipient is not distinct from previous and owner_key=prior->>'playerKey' then
  if recipient in (r->>'vipPlayerKey',r->>'backupKey') then raise exception 'Choose a different VIP or backup'; end if;
  return r||jsonb_build_object('giftPlayerKey',previous,'giftName',prior->>'giftName');
 end if;
 if r->>'status' is distinct from 'scheduled' or coalesce(prior->>'status','scheduled')<>'scheduled'
  or w+coalesce((r->>'departureIndex')::int/2,(r->>'day')::int)<today
  or w+coalesce((prior->>'departureIndex')::int/2,(prior->>'day')::int)<today
 then raise exception 'Gifts require a scheduled train today or later'; end if;
 if recipient is null then return r; end if;
 if owner_key is null or recipient=owner_key or recipient in (r->>'vipPlayerKey',r->>'backupKey')
 then raise exception 'Choose a different conductor, VIP and backup'; end if;
 select payload into member from transfer_private.portal_records
 where kind='players' and key=recipient and nova_evidence_private.is_current_nvsp(payload);
 if nullif(member->>'name','') is null then raise exception 'Choose an active NvSP player'; end if;
 if (r->>'slot')::int=2 and coalesce((leaders->>recipient)::boolean,
   member->>'allianceRank'='R4' or nova_evidence_private.has_r3_plus(recipient,member->>'allianceRank'),false)
 then raise exception 'Leadership Rotation members cannot conduct the Alliance Rotation Train'; end if;
 return r||jsonb_build_object('giftPlayerKey',recipient,'giftName',member->>'name');
end $$;

create or replace function nova_evidence_private.train_member_rows(rows_in jsonb)
returns jsonb language sql immutable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(case when nullif(r->>'giftPlayerKey','') is null then r
  else (r-'giftPlayerKey'-'giftName')||jsonb_build_object(
   'playerKey',r->>'giftPlayerKey','name',r->>'giftName','giftedByName',r->>'name',
   'reason',concat_ws(' · ','Gift from '||(r->>'name'),nullif(r->>'reason',''))) end order by i),'[]')
 from jsonb_array_elements(rows_in) with ordinality t(r,i)
$$;
revoke all on function nova_evidence_private.train_member_rows(jsonb),
 nova_evidence_private.train_gift_row(jsonb,jsonb,date,date,jsonb) from public,anon,authenticated;

do $install$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 pair text[];
begin
 if position('-- train-gifts-v1' in src)>0 then return;end if;
 if position('for update;' in src)=0 or position('Another leader updated this week' in src)=0
   or position('Another leader updated this week' in src)>position('-- train-departures-v1' in src)
 then raise exception 'Check schedule revision guard';end if;
 foreach pair slice 1 in array array[
  [$a$nova_evidence_private.train_effective(published,week,today)->'rows'$a$,
   $b$nova_evidence_private.train_member_rows(nova_evidence_private.train_effective(published,week,today)->'rows')$b$],
  [$a$or h->>'backupKey'=args->>'playerKey'$a$,$b$or h->>'backupKey'=args->>'playerKey' or h->>'giftPlayerKey'=args->>'playerKey'$b$],
  [$a$'departuresSupported',true$a$,$b$'giftsSupported',true,'departuresSupported',true$b$],
  [$a$-- train-departures-v1$a$,$b$-- train-gifts-v1
 if args ? 'gift' then
  if action<>'train-publish' or args ?| array['draft','attendance','attendanceBatch','settings','departures']
     or rec.published is null or jsonb_array_length(rec.published->'rows') is distinct from 14
     or coalesce(args#>>'{gift,day}','') !~ '^[0-6]$' or coalesce(args#>>'{gift,slot}','') !~ '^[12]$'
     or jsonb_typeof(args#>'{gift,recipientKey}') is distinct from 'string'
  then raise exception 'Choose a published train'; end if;
  idx:=(args#>>'{gift,day}')::int*2+(args#>>'{gift,slot}')::int-1;
  r:=rec.published->'rows'->idx;
  if nullif(r->>'playerKey','') is null or r->>'playerKey' is distinct from args#>>'{gift,playerKey}'
     or (r->>'day')::int is distinct from idx/2 or (r->>'slot')::int is distinct from idx%2+1
     or coalesce(r->>'giftPlayerKey','')=args#>>'{gift,recipientKey}'
  then raise exception 'Check the published conductor and recipient'; end if;
  p:=nova_evidence_private.train_gift_row(r||jsonb_build_object('giftPlayerKey',args#>>'{gift,recipientKey}'),r,w,today,leaders);
  d:=rec.draft;
  -- Carry the gift to a matching draft seat without publishing draft edits.
  -- A different draft owner is an independent replacement.
  if d->'rows'->idx->>'playerKey'=r->>'playerKey' then
   if (d->'rows'->idx->>'giftPlayerKey') is distinct from (r->>'giftPlayerKey')
      or d->'rows'->idx->>'status' is distinct from 'scheduled'
   then raise exception 'Review the private draft for this train first'; end if;
   d:=jsonb_set(d,array['rows',idx::text],nova_evidence_private.train_gift_row(
     (d->'rows'->idx)||jsonb_build_object('giftPlayerKey',args#>>'{gift,recipientKey}'),d->'rows'->idx,w,today,leaders));
  end if;
  select display_name into author_name from nova_evidence_private.admin_identities where email=actor;
  author_name:=coalesce(author_name,'Leadership');
  update nova_evidence_private.train_weeks set published=jsonb_set(rec.published,array['rows',idx::text],p),
     draft=d,revision=revision+1,author=author_name,updated_at=now() where week=w;
  insert into nova_evidence_private.train_audit(week,author,operation,details)
   values(w,author_name,'train-gift',jsonb_build_object('before',r,'after',p));
  return public.nova_train_store('train-load',args-'gift');
 end if;
 -- train-departures-v1$b$],
  [$a$if draft_row->>'playerKey'=published_row->>'playerKey'$a$,
   $b$if draft_row->>'playerKey'=published_row->>'playerKey'
    and (draft_row->>'giftPlayerKey') is not distinct from (published_row->>'giftPlayerKey')$b$],
  [$a$result:=result||jsonb_build_array(r);$a$,$b$r:=nova_evidence_private.train_gift_row(r,
   (case when action='train-publish' then rec.published else coalesce(rec.draft,rec.published) end)->'rows'->idx,w,today,leaders);
  result:=result||jsonb_build_array(r);$b$]
 ] loop
  if (length(src)-length(replace(src,pair[1],'')))/length(pair[1])<>1 then raise exception 'Unexpected train RPC at %',pair[1];end if;
  src:=replace(src,pair[1],pair[2]);
 end loop;
 execute src;
end $install$;
commit;
