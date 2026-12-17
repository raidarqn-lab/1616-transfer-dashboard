-- A directory label, independent of the Discord link and role policy.
begin;
alter table nova_evidence_private.family_accounts add column quit_game boolean not null default false;
do $patch$
declare
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 hints text:=pg_get_functiondef('nova_evidence_private.family_passport_hints()'::regprocedure);
 list_marker text:=$m$where state='pending' and manual=$m$;
 review_marker text:=$m$and state='pending' and not protected$m$;
 decision text:=$m$if popup and (a.manual$m$;
 dispatch text:=$m$if cmd in ('add_alt','remove_alt') then$m$;
 rejoin text:=$m$roles,protected,newcomer,revision)$m$;
 fresh text:=$m$fresh,coalesce(a.revision,0)+1)$m$;
 welcome text:=$m$if not a.newcomer or a.prompted$m$;
 passport text:=$m$where f.state in ('unmatched','pending')$m$;
begin
 if array_length(string_to_array(adm,list_marker),1)<>2 or array_length(string_to_array(adm,review_marker),1)<>2
  or array_length(string_to_array(adm,decision),1)<>2 or array_length(string_to_array(adm,dispatch),1)<>2
  or array_length(string_to_array(svc,rejoin),1)<>2 or array_length(string_to_array(svc,fresh),1)<>2
  or array_length(string_to_array(svc,welcome),1)<>2 or array_length(string_to_array(hints,passport),1)<>3
  then raise exception 'Review family matching functions';end if;
 -- Both the background poll and the subsequent dialog read must honor the label.
 adm:=replace(adm,list_marker,$m$where not f.quit_game and state='pending' and manual=$m$);
 adm:=replace(adm,review_marker,review_marker||$m$ and not f.quit_game$m$);
 adm:=replace(adm,decision,$m$if a.quit_game and (popup or (cmd='approve' and a.state<>'approved')) then
   return '{"conflict":true}';end if;
  $m$||decision);
 adm:=replace(adm,dispatch,$m$if cmd='quit_game' then
  if not owner_access or args->>'report' is distinct from 'discord-admin' then return '{"allowed":false}';end if;
  if jsonb_typeof(body->'quit') is distinct from 'boolean' then return '{"invalid":true}';end if;
  update nova_evidence_private.family_accounts f set quit_game=(body->>'quit')::boolean,
    revision=f.revision+1,changed=now()
   where f.id=args->>'id' and f.state<>'left' and f.revision=(args->>'revision')::int
    and f.quit_game is distinct from (body->>'quit')::boolean returning * into a;
  if not found then return '{"conflict":true}';end if;
  insert into nova_evidence_private.family_log(actor,subject,event,detail)
   values(who,a.id,case when a.quit_game then 'quit_game' else 'returned' end,jsonb_build_object('state',a.state));
 elsif cmd in ('add_alt','remove_alt') then$m$);
 execute adm;
 execute replace(hints,passport,passport||' and not f.quit_game');
 -- Rejoining creates a clean membership. Only the label follows the same Discord ID.
 svc:=replace(svc,rejoin,$m$roles,protected,newcomer,revision,quit_game)$m$);
 svc:=replace(svc,fresh,$m$fresh,coalesce(a.revision,0)+1,coalesce(a.quit_game,false))$m$);
 execute replace(svc,welcome,$m$if a.quit_game or not a.newcomer or a.prompted$m$);
end $patch$;
commit;
