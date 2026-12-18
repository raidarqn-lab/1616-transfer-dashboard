-- A worker can lose its connection after posting a DM. Keep the request
-- single-attempt, but let the owner invalidate the link once it shows as
-- "Delivery unconfirmed" in the tracker. Never open a retry window.
begin;
set local lock_timeout='5s';
do $patch$
declare
 src text:=pg_get_functiondef('nova_evidence_private.family_game_admin(text,jsonb)'::regprocedure);
 guard text:=$g$op='cancel' and g.stage not in ('draft','queued','sent','unknown','failed')$g$;
begin
 if array_length(string_to_array(src,guard),1) is distinct from 2 then
  raise exception 'Review game request cancellation';
 end if;
 execute replace(src,guard,guard||$g$
       and not (g.stage='sending' and g.started_at is not null and g.started_at<now()-interval '2 minutes')$g$);
end $patch$;
commit;
