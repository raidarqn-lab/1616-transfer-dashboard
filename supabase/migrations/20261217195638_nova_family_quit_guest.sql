-- Keep player links, nickname preferences and active-player rules intact.
-- Older clients and existing labels have no authority to change Discord roles.
begin;
alter table nova_evidence_private.family_accounts
 add column quit_guest boolean not null default false check (not quit_guest or quit_game);

create function nova_evidence_private.family_quit_change(held jsonb)
returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('nick',null,'add',case when held ? 'Guest' then '[]'::jsonb else '["Guest"]'::jsonb end,
  'remove',coalesce((select jsonb_agg(name order by n)
    from jsonb_array_elements_text(held) with ordinality as t(name,n)
    where name in ('Member','WaE Alliance','BaDa','Nova Sapphire','R4s','R4 WaE','R4 BaDa','R4 Sapphire')),'[]'::jsonb));
$$;
revoke all on function nova_evidence_private.family_quit_change(jsonb) from public,anon,authenticated;

do $patch$
declare
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 queue text:=pg_get_functiondef('nova_evidence_private.family_cleanup(jsonb)'::regprocedure);
 label_start text:=$m$if cmd='quit_game' then$m$;
 label_end text:=$m$elsif cmd in ('add_alt','remove_alt') then$m$;
 wake text:=$m$if cmd in ('approve','roles','add_alt','remove_alt') and cfg.approved_only$m$;
 active text:=$m$and (cmd='approve' or a.state='approved') then$m$;
 membership text:=$m$roles,protected,newcomer,revision,quit_game)$m$;
 rejoin text:=$m$coalesce(a.quit_game,false));$m$;
 claim text:=$m$if not found or (a.protected and not (cfg.approved_only and a.nickname_only$m$;
 manual text:=$m$and (a.state<>'approved' or a.protected or r->'managed'='false'::jsonb$m$;
 direct text:=$m$if cmd='set_role' then$m$;
begin
 if array_length(string_to_array(adm,label_start),1)<>2 or array_length(string_to_array(adm,label_end),1)<>2
  or array_length(string_to_array(adm,wake),1)<>2 or array_length(string_to_array(adm,active),1)<>2
  or array_length(string_to_array(svc,membership),1)<>2 or array_length(string_to_array(svc,rejoin),1)<>2
  or array_length(string_to_array(svc,claim),1)<>2 or array_length(string_to_array(queue,manual),1)<>2
  or array_length(string_to_array(queue,direct),1)<>2 then raise exception 'Review family role dispatchers';end if;

 adm:=split_part(adm,label_start,1)||$m$if cmd='quit_status' then
  if not owner_access or args->>'report' is distinct from 'discord-admin' then return '{"allowed":false}';end if;
  select * into a from nova_evidence_private.family_accounts where id=args->>'id' and state<>'left' and quit_guest;
  if not found then return '{"outcome":"stale"}';end if;
  return jsonb_build_object('outcome',case
   when nova_evidence_private.family_quit_change(a.roles)='{"nick":null,"add":[],"remove":[]}'::jsonb then 'verified'
   when a.result='quit_guest failed' then 'failed' else 'waiting' end);
 elsif cmd='quit_game' then
  if not owner_access or args->>'report' is distinct from 'discord-admin' then return '{"allowed":false}';end if;
  if jsonb_typeof(body->'quit') is distinct from 'boolean'
    or (body?'guest' and jsonb_typeof(body->'guest') is distinct from 'boolean')
    or (body->'guest'='true'::jsonb and body->'quit'='false'::jsonb) then return '{"invalid":true}';end if;
  if body?'guest' and cfg.revision is distinct from (body->>'config')::int then return '{"conflict":true}';end if;
  if exists(select from nova_evidence_private.family_jobs where subject=args->>'id' and expires>now() and outcome is null)
    then return '{"inProgress":true}';end if;
  update nova_evidence_private.family_accounts f set quit_game=(body->>'quit')::boolean,
    quit_guest=coalesce((body->>'guest')::boolean,false),result=null,revision=f.revision+1,changed=now()
   where f.id=args->>'id' and f.state<>'left' and f.revision=(args->>'revision')::int
    and (f.quit_game,f.quit_guest) is distinct from ((body->>'quit')::boolean,coalesce((body->>'guest')::boolean,false))
    returning * into a;
  if not found then return '{"conflict":true}';end if;
  insert into nova_evidence_private.family_log(actor,subject,event,detail)
   values(who,a.id,case when not a.quit_game then 'returned' when a.quit_guest then 'quit_guest' else 'quit_game' end,
     jsonb_build_object('state',a.state,'guest',a.quit_guest,'before',a.roles));
 $m$||label_end||split_part(adm,label_end,2);
 adm:=replace(adm,wake,$m$if (cmd='quit_game' or (cmd in ('approve','roles','add_alt','remove_alt') and cfg.approved_only and not a.quit_game))$m$);
 adm:=replace(adm,active,$m$and (a.quit_guest or cmd='approve' or a.state='approved') then$m$);
 execute adm;

 -- Manual mode allows direct edits, including for linked players. Automatic
 -- Guest mode still permits unrelated roles, but never races the owner.
 queue:=replace(queue,direct,$m$if a.quit_game and cmd='apply' then return '{"conflict":true}';end if;
  $m$||direct);
 execute replace(queue,manual,$m$and not (a.quit_guest and r->>'name' in ('Guest','Member','WaE Alliance','BaDa','Nova Sapphire','R4s','R4 WaE','R4 BaDa','R4 Sapphire'))
      and (a.quit_game or a.state<>'approved' or a.protected or r->'managed'='false'::jsonb$m$);

 svc:=replace(svc,membership,$m$roles,protected,newcomer,revision,quit_game,quit_guest)$m$);
 svc:=replace(svc,rejoin,$m$coalesce(a.quit_game,false),coalesce(a.quit_guest,false));$m$);
 -- Never authorize a normal roster claim for a former player, or allow
 -- this exception to add any role other than Guest, even on an R4 account.
 execute replace(svc,claim,$m$if not found then return '{"ok":false}';end if;
  if a.quit_game or args->>'kind'='quit_guest' then
   if not a.quit_guest or args->>'kind' is distinct from 'quit_guest' or not a.reachable or a.state='left'
    or not cfg.writable or cfg.settings->'sync' is distinct from 'true'::jsonb
    or cfg.revision is distinct from (args->>'config')::int or a.revision is distinct from (args->>'revision')::int
    or args->'change' is distinct from nova_evidence_private.family_quit_change(a.roles)
    or args->'change'='{"nick":null,"add":[],"remove":[]}'::jsonb
    or exists(select from nova_evidence_private.family_jobs where subject=a.id and expires>now() and outcome is null)
    then return '{"ok":false}';end if;
   insert into nova_evidence_private.family_log(subject,event,detail) values(a.id,'planned',args->'change');
   return '{"ok":true}';
  end if;
  $m$||claim);
end $patch$;
commit;
