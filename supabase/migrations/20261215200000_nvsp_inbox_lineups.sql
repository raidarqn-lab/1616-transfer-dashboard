-- PvP planner: show storm registrations and game lineups from tool uploads (NOVA Tracker 0.8.0) in the upload inbox.
-- Kinds desert_lineup / canyon_lineup (time wishes per player) and desert_battle_preparation /
-- canyon_battle_preparation (starters and substitutes per team). They are reviewed in the planner like
-- storm results; nothing is applied automatically. Per kind and week (context.week_start) only the newest
-- pending upload is listed, so repeated captures do not pile up in the planner.
-- Targeted edit of nova_evidence_private.pvp_inbox (20261215160000), idempotent.
begin;

do $inbox$
declare source text; updated text;
begin
 source:=pg_get_functiondef('nova_evidence_private.pvp_inbox(text,jsonb)'::regprocedure);
 if position('desert_battle_preparation' in source)=0 then
  updated:=replace(source,
   $old$and d.kind in ('desert_storm_rank','canyon_storm_rank')$old$,
   $new$and (d.kind in ('desert_storm_rank','canyon_storm_rank')
      or (d.kind in ('desert_lineup','canyon_lineup','desert_battle_preparation','canyon_battle_preparation')
       and not exists (select 1 from nova_evidence_private.data_inbox n
        where n.alliance=d.alliance and n.state='pending' and n.kind=d.kind
         and coalesce(n.payload->'context'->>'week_start','')=coalesce(d.payload->'context'->>'week_start','')
         and (n.uploaded_at,n.id)>(d.uploaded_at,d.id))))$new$);
  if updated=source then raise exception 'pvp_inbox changed, edit by hand';end if;
  execute updated;
 end if;
end $inbox$;

commit;
