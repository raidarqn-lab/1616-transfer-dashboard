-- Recheck a new VS decision, not an unrelated edit to a published week.
-- Keep the existing past-departure exception and all roster and gift checks.
do $patch$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 anchor constant text:=$a$in ('hold','conserve') and not (pd<today and exists($a$;
begin
 if strpos(src,'-- train-republish-v1')>0 then return; end if;
 if array_length(string_to_array(src,anchor),1)<>2 then
  raise exception 'Review the Monday award validation before patching';
 end if;
 execute replace(src,anchor,$a$in ('hold','conserve')
    -- train-republish-v1
    and not coalesce((
     rec.published->>'mode'=d->>'mode'
     and rec.published#>>'{rows,0,day}'='0'
     and rec.published#>>'{rows,0,slot}'='1'
     and rec.published#>>'{rows,0,playerKey}'=k
     and rec.published#>>'{rows,0,award}'=r->>'award'
    ),false)
    and not (pd<today and exists($a$);
end $patch$;
