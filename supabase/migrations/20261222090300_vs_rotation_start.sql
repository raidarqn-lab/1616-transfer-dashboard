-- Keep the score history and planned trains. Waive the launch week once.
begin;
set local lock_timeout='3s';
select pg_advisory_xact_lock(161606,0);
do $patch$
declare src text:=pg_get_functiondef('nova_evidence_private.sync_train_hold(date)'::regprocedure);
 anchor text:=$a$if w is null or w<date '2026-12-14' then return;end if;$a$;
begin
 if strpos(src,'-- rotation-start-20261221')>0 then return;end if;
 if array_length(string_to_array(src,anchor),1)<>2 then raise exception 'Review rotation date guard';end if;
 execute replace(src,anchor,$a$-- rotation-start-20261221
 if w is null or w<date '2026-12-21' then return;end if;$a$);
end $patch$;
with waived as (
 update nova_evidence_private.player_hr
 set rotation_hold=rotation_hold||'{"active":false,"waived":true}'::jsonb,
 title='VS Hold · Rotation penalty waived',
 details='Rotation penalties start with the week of Dec 21, 2026. No delay applies for the week of Dec 14.',
 revision=revision+1,updated_at=now(),updated_by='train-rotation@system.invalid'
 where rotation_hold->>'week'='2026-12-14' and rotation_hold->>'active'='true'
 returning id,player_key,rotation_hold
)
insert into nova_evidence_private.train_audit(week,author,operation,details)
select date '2026-12-14','train-rotation@system.invalid','vs-hold-rotation',
 rotation_hold||jsonb_build_object('playerKey',player_key,'leadershipRecord',id)
from waived;
commit;
