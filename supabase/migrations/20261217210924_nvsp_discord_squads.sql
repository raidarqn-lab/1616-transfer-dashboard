-- NvSP roster categories. The private role map starts empty (disabled).
-- An operator pins the six reviewed role IDs after checking the live catalog.
begin;
set local lock_timeout='5s';
alter table nova_evidence_private.family_config add column nvsp_role_ids jsonb not null default '{}';
alter table nova_evidence_private.family_accounts
 add column nvsp_manual boolean not null default false,
 add column nvsp_following boolean not null default false;

-- Match the roster's current Passport. Never infer profession from a level or
-- squad type from slot order. A tie across types has no unique winner.
create function nova_evidence_private.family_strongest_squad(squads jsonb) returns text
language sql immutable set search_path='' as $$
 with candidates as (
  select s->>'type' as kind,(s->>'power')::numeric as power
  from jsonb_array_elements(case when jsonb_typeof(squads)='array' then squads else '[]' end) s
  where jsonb_typeof(s->'power')='number' and s->'power'>'0'::jsonb
 ), winners as (
  select kind from candidates where power=(select max(power) from candidates)
 )
 select case min(kind) when 'Tank' then 'Tank Squad' when 'Aircraft' then 'Air Squad'
   when 'Missile' then 'Missile Squad' when 'Mixed' then 'Mixed Squad' end
 from winners having count(distinct kind)=1 and count(kind)=count(*)
$$;

-- Multiple approved players contribute a union. Missing data in one
-- category never revokes a role in that category. No new login authority.
create function nova_evidence_private.family_nvsp_plan(a nova_evidence_private.family_accounts)
returns jsonb language plpgsql stable set search_path='' as $$
declare squads text[]:=array['Tank Squad','Air Squad','Missile Squad','Mixed Squad'];
 jobs text[]:=array['Engineer','War Leader']; wanted text[]:='{}'; add_list text[]:='{}'; drop_list text[]:='{}';
 squad_known boolean:=true; job_known boolean:=true; active boolean:=false; row_ record; role_name text;
begin
 if a.state not in ('approved','guest') or (a.quit_game and not a.quit_guest) then return null;end if;
 for row_ in
  select nova_evidence_private.family_strongest_squad(r.payload#>'{memberIntake,squads}') squad,
   r.payload#>>'{memberIntake,profession}' profession
  from (select a.player_key as k union select player_key from nova_evidence_private.family_alts where discord_id=a.id) ids
  join transfer_private.portal_records r on r.kind='players' and r.key=ids.k
  where not a.quit_guest and a.state='approved' and nova_evidence_private.is_current_nvsp(r.payload)
 loop
  active:=true;
  if row_.squad is null then squad_known:=false;else wanted:=array_append(wanted,row_.squad);end if;
  if row_.profession=any(jobs) then wanted:=array_append(wanted,row_.profession);else job_known:=false;end if;
 end loop;
 if not active and not a.nvsp_following then return null;end if;
 wanted:=array(select distinct x from unnest(wanted) x order by x);
 if a.reachable and (not active or (not a.nvsp_manual and not (a.roles?'Guest'))) then
  foreach role_name in array squads||jobs loop
   if active and a.manual?role_name then continue;end if;
   if role_name=any(wanted) then
    if not (a.roles?role_name) then add_list:=array_append(add_list,role_name);end if;
   elsif a.roles?role_name
     and (case when role_name=any(squads) then squad_known else job_known end) then
    drop_list:=array_append(drop_list,role_name);
   end if;
  end loop;
 end if;
 return jsonb_build_object('active',active,'wanted',wanted,'change',
  jsonb_build_object('add',add_list,'remove',drop_list,'nick',null));
end $$;

-- Fail closed on missing, duplicated, elevated, managed or renamed roles.
create function nova_evidence_private.family_nvsp_catalog(ids jsonb, catalog jsonb)
returns boolean language sql immutable set search_path='' as $$
 select coalesce((select count(*)=6 and count(distinct id)=6 and bool_and(
  name in ('Tank Squad','Air Squad','Missile Squad','Mixed Squad','Engineer','War Leader')
  and id~'^[0-9]{17,20}$' and (select count(*)=1 and bool_and(r->>'id'=id and r->>'name'=name
    and r @> '{"permissions":"0","privileged":false,"ownerAssignable":true,"integration":false,"aboveBot":false}'::jsonb)
    from jsonb_array_elements(catalog) r where r->>'name'=name or r->>'id'=id))
  from jsonb_each_text(ids) m(name,id)),false)
$$;
revoke all on function nova_evidence_private.family_strongest_squad(jsonb),
 nova_evidence_private.family_nvsp_plan(nova_evidence_private.family_accounts),
 nova_evidence_private.family_nvsp_catalog(jsonb,jsonb) from public,anon,authenticated;

do $patch$
declare svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 jobs text:=pg_get_functiondef('nova_evidence_private.family_job_service(text,jsonb)'::regprocedure);
 track_at text:=$m$update nova_evidence_private.family_config set last_scan=now(),writable=$m$;
 scan_at text:=$m$'alts',nova_evidence_private.family_alternates(f.id)$m$;
 admin_at text:=$m$'alts',nova_evidence_private.family_alternates(m.id)$m$;
 claim_at text:=$m$if a.quit_game or args->>'kind'='quit_guest' then$m$;
 result_at text:=$m$elsif op='result' then$m$;
 mode_at text:=$m$if cmd='quit_status' then$m$;
 job_at text:=$m$update nova_evidence_private.family_jobs set outcome=message where id=job.id;$m$;
begin
 if array_length(string_to_array(svc,track_at),1)<>2 or array_length(string_to_array(svc,scan_at),1)<>2 or array_length(string_to_array(svc,claim_at),1)<>2
  or array_length(string_to_array(svc,result_at),1)<>2 or array_length(string_to_array(adm,admin_at),1)<>2
  or array_length(string_to_array(adm,mode_at),1)<>2 or array_length(string_to_array(jobs,job_at),1)<>2
  or array_length(string_to_array(svc,$m$'approvedOnly',cfg.approved_only,'ok',true$m$),1)<>2
  then raise exception 'Review Nova Family dispatchers';end if;
 -- Remember roster membership independently of which roles the bot added.
 -- Leave unrelated Discord members alone. Stop tracking after the confirmed
 -- removal, explicit Stop managing or departure from the Discord server.
 svc:=replace(svc,track_at,$m$if cfg.nvsp_role_ids<>'{}' then
   update nova_evidence_private.family_accounts f set nvsp_following=false,nvsp_manual=false
    where f.nvsp_following and (f.state not in ('approved','guest') or
     (not (f.roles ?| array(select jsonb_object_keys(cfg.nvsp_role_ids))) and
       (nova_evidence_private.family_nvsp_plan(f)->>'active')='false'));
   update nova_evidence_private.family_accounts f set nvsp_following=true
    where not f.nvsp_following and f.state='approved'
     and (nova_evidence_private.family_nvsp_plan(f)->>'active')='true';
  end if;
  $m$||track_at);
 svc:=replace(svc,scan_at,scan_at||$m$,'nvsp',nova_evidence_private.family_nvsp_plan(f)$m$);
 svc:=replace(svc,$m$'approvedOnly',cfg.approved_only,'ok',true$m$,
  $m$'approvedOnly',cfg.approved_only,'ok',true,'nvspRoleIds',cfg.nvsp_role_ids$m$);
 -- This narrow claim also permits profile-only staff. It can never modify
 -- leadership, membership, the nickname or a role outside the six-role map.
 svc:=replace(svc,claim_at,$m$if args->>'kind'='nvsp' then
   if not found or not cfg.approved_only or not cfg.writable or cfg.settings->'sync' is distinct from 'true'::jsonb
    or a.state not in ('approved','guest') or (a.quit_game and not a.quit_guest) or not a.reachable
    or cfg.revision is distinct from (args->>'config')::int or a.revision is distinct from (args->>'revision')::int
    or a.player_key is distinct from args->>'player' or cfg.nvsp_role_ids is distinct from args->'nvspRoleIds'
    or not nova_evidence_private.family_nvsp_catalog(cfg.nvsp_role_ids,cfg.catalog)
    or not exists(select from nova_evidence_private.hub_staff where email=cfg.owner_email and role='master' and accounts_manage and status='active')
    or exists(select from nova_evidence_private.family_jobs where subject=a.id and expires>now() and outcome is null)
    then return '{"ok":false}';end if;
   m:=nova_evidence_private.family_nvsp_plan(a)->'change';
   if m is null or m is distinct from args->'change' or m='{"add":[],"remove":[],"nick":null}'::jsonb then return '{"ok":false}';end if;
   insert into nova_evidence_private.family_log(subject,event,detail) values(a.id,'planned',m);
   return '{"ok":true}';
  end if;
  $m$||claim_at);
 svc:=replace(svc,result_at,result_at||$m$
  if args->>'result' in ('nvsp sent','nvsp failed') then
   insert into nova_evidence_private.family_log(subject,event,detail) values(args->>'id',args->>'result',args->'change');
   return '{"ok":true}';
  end if;$m$);
 execute svc;
 adm:=replace(adm,admin_at,admin_at||$m$,'nvsp',nova_evidence_private.family_nvsp_plan(m)$m$);
 adm:=replace(adm,mode_at,$m$if cmd='nvsp_mode' then
  if not owner_access or args->>'report' is distinct from 'discord-admin' then return '{"allowed":false}';end if;
  if jsonb_typeof(body->'manual') is distinct from 'boolean' or cfg.revision is distinct from (body->>'config')::int
   or exists(select from nova_evidence_private.family_jobs where subject=args->>'id' and expires>now() and outcome is null)
   then return '{"conflict":true}';end if;
  update nova_evidence_private.family_accounts f set nvsp_manual=(body->>'manual')::boolean,revision=revision+1,changed=now()
   where f.id=args->>'id' and f.state='approved' and not f.quit_game and f.revision=(args->>'revision')::int
    and (nova_evidence_private.family_nvsp_plan(f)->>'active')='true' returning * into a;
  if not found then return '{"conflict":true}';end if;
  insert into nova_evidence_private.family_log(actor,subject,event,detail) values(who,a.id,cmd,body);
 elsif cmd='quit_status' then$m$);
 execute adm;
 -- A direct owner edit persists even after the next scheduled scan.
 execute replace(jobs,job_at,job_at||$m$
  if message='done' and job.command='set_role' and exists(select from nova_evidence_private.family_config c where c.singleton and c.nvsp_role_ids->>(job.details#>>'{change,name}')=job.details#>>'{change,roleId}') then
   update nova_evidence_private.family_accounts f set nvsp_manual=true,revision=revision+1,changed=now()
    where f.id=job.subject and not f.nvsp_manual and (nova_evidence_private.family_nvsp_plan(f)->>'active')='true';
  end if;$m$);
end $patch$;
commit;
