-- Use the existing validated Discord avatar paths for the owner's profile
-- drawer. Keep these out of leadership approval responses and clear paths
-- when members leave the server.
begin;
set local lock_timeout='5s';
do $patch$
declare
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 scope_at text:=$m$where f.quit_game and f.id=x.member->>'id'$m$;
 expire_at text:=$m$where discord_avatar is not null and (not quit_game or not exists(select from jsonb_array_elements(batch) x where x->>'id'=f.id));$m$;
 review_at text:=$m$'account',to_jsonb(a)-'interaction','settings'$m$;
begin
 if array_length(string_to_array(svc,scope_at),1) is distinct from 2
 or array_length(string_to_array(svc,expire_at),1) is distinct from 2
 or array_length(string_to_array(adm,review_at),1) is distinct from 2
 then raise exception 'Review Discord avatar scan and approval response';end if;
 svc:=replace(svc,scope_at,$m$where f.id=x.member->>'id'$m$);
 execute replace(svc,expire_at,$m$where discord_avatar is not null and not exists(select from jsonb_array_elements(batch) x where x->>'id'=f.id);$m$);
 execute replace(adm,review_at,$m$'account',to_jsonb(a)-'interaction'-'discord_avatar','settings'$m$);
end $patch$;
commit;
