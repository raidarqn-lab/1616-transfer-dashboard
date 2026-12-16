-- Upload inbox: a storm lineup upload is listed only while no newer upload of the same kind and week exists,
-- whatever its state. Before, dismissing or applying the newest one let an older pending capture reappear
-- (16.12.2026: the 72-player desert lineup was dismissed and a 66-player capture from the morning came back).
-- Targeted edit of nova_evidence_private.pvp_inbox (20261215200000), idempotent.
do $inbox$
declare source text; updated text;
begin
 source:=pg_get_functiondef('nova_evidence_private.pvp_inbox(text,jsonb)'::regprocedure);
 if position($m$where n.alliance=d.alliance and n.state='pending' and n.kind=d.kind$m$ in source)>0 then
  updated:=replace(source,
   $old$where n.alliance=d.alliance and n.state='pending' and n.kind=d.kind$old$,
   $new$where n.alliance=d.alliance and n.kind=d.kind$new$);
  execute updated;
 elsif position($m$where n.alliance=d.alliance and n.kind=d.kind$m$ in source)=0 then
  raise exception 'pvp_inbox changed, edit by hand';
 end if;
end $inbox$;
