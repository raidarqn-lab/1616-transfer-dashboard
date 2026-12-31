-- Preserve the full rank set for rank filters and ordering. Otherwise select
-- the page first, and apply the same Scout evidence rules to those keys only.
do $migration$
declare
 ranks text := (select prosrc from pg_proc where oid='nova_scout_private.contact_scout_ranks(text)'::regprocedure);
 reader text := pg_get_functiondef('nova_evidence_private.nova_matching_store_before_bonus(text,jsonb)'::regprocedure);
begin
 if md5(ranks)<>'11d40c4f04dacb222791bf4c97aa473b' or
    (select md5(prosrc) from pg_proc where oid='nova_evidence_private.nova_matching_store_before_bonus(text,jsonb)'::regprocedure)<>'a1be5ec84e58564f02f40c5bcea476a8'
 then raise exception 'Review changed Scout rank or directory logic before applying'; end if;
 -- Keep every list for historical tag resolution, but fetch only indexed member positions.
 ranks:=replace(ranks,$old$from labeled l cross join lateral jsonb_array_elements(l.standings) m
 where wanted is null or m->>'uid'=wanted$old$,$new$from labeled l
 join nova_scout_private.hub_board_members b on b.fingerprint=l.fingerprint and b.uid=any(wanted)
 cross join lateral (select l.standings->b.pos as m) member_item
 where m->>'uid'=b.uid$new$);
 if position('wanted is null or m' in ranks)>0 then raise exception 'Missing board lookup'; end if;
 ranks:=replace(ranks,'wanted is null or s.uid=wanted','s.uid=any(wanted)');
 ranks:=replace(ranks,'on o.uid=l.uid','on o.key=any(keys_) and o.uid=l.uid');
 execute format('create function nova_scout_private.directory_page_ranks(keys_ text[],wanted text[])
 returns table(player_key text,rank_value text) language sql stable strict security invoker set search_path='''' as %L', ranks);
 revoke all on function nova_scout_private.directory_page_ranks(text[],text[]) from public,anon,authenticated;
 reader:=replace(reader,'select * from nova_scout_private.contact_scout_ranks(null)',
  'select * from nova_scout_private.contact_scout_ranks(null) where rank_filter or args->>''sort''=''allianceRank''');
 reader:=replace(reader,'), paged as (',$sql$), page_ranks as materialized (
   select * from scout_ranks
   union all
   select r.* from (
    select array_agg(v.key) keys_,array_agg(p.payload->>'sourceUid') ids
    from visible v join transfer_private.portal_records p on p.kind='players' and p.key=v.key
    where not rank_filter and coalesce(args->>'sort','name')<>'allianceRank'
   ) ids cross join lateral nova_scout_private.directory_page_ranks(ids.keys_,ids.ids) r
  ), paged as ($sql$);
 reader:=replace(reader,'left join scout_ranks sr on sr.player_key=v.key','left join page_ranks sr on sr.player_key=v.key');
 execute reader;
end $migration$;
