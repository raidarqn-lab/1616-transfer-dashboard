-- An owner may link an eligible officer. Their roles remain protected.
begin;
alter table nova_evidence_private.family_accounts
 add column nickname_only boolean not null default false,
 add column owner_link boolean not null default false;

do $patch$
declare
 svc text:=pg_get_functiondef('public.nova_family_service(text,jsonb)'::regprocedure);
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 decision text:=$m$elsif cmd in ('approve','guest','decline','protect') then
  select * into a from nova_evidence_private.family_accounts where id=args->>'id' for update;
  if not found or a.protected or a.state='left'$m$;
 link text:=$m$set state=case cmd when 'approve'$m$;
 scanned text:=$m$set nickname=m->>'nickname',global_name=m->>'global_name',revision=revision+1
    where id=m->>'id' and (nickname,global_name) is distinct from (m->>'nickname',m->>'global_name')$m$;
 claim text:=$m$if not found or a.protected or a.state='left' or cfg.revision$m$;
 officer text:=$m$and coalesce(p->>'rank','') not in ('R4','R5')$m$;
begin
 if array_length(string_to_array(adm,decision),1)<>2 or array_length(string_to_array(adm,link),1)<>2
  or array_length(string_to_array(svc,scanned),1)<>2 or array_length(string_to_array(svc,claim),1)<>2
  or array_length(string_to_array(svc,officer),1)<>2 then raise exception 'Review family approval rules';end if;
 -- This exception applies only to the owner decision path. Existing checks for
 -- the role editor, manual jobs, leadership popups and Guest are unchanged.
 adm:=replace(adm,decision,replace(decision,'or a.protected or',$m$or (a.protected and not (
    cfg.approved_only and a.nickname_only and owner_access and not popup and cmd in ('approve','protect'))) or$m$));
 adm:=replace(adm,link,$m$set owner_link=(cmd='approve' and owner_access),state=case cmd when 'approve'$m$);
 adm:=replace(adm,$m$'revision',cfg.revision,'players',(select$m$,$m$'approvedOnly',cfg.approved_only,'revision',cfg.revision,'players',(select$m$);
 execute adm;
 svc:=replace(svc,scanned,$m$set nickname=m->>'nickname',global_name=m->>'global_name',
    nickname_only=coalesce((m->>'nickname_only')::boolean,false),revision=revision+1
    where id=m->>'id' and (nickname,global_name,nickname_only) is distinct from
    (m->>'nickname',m->>'global_name',coalesce((m->>'nickname_only')::boolean,false))$m$);
 svc:=replace(svc,claim,$m$if not found or (a.protected and not (cfg.approved_only and a.nickname_only and a.owner_link))
   or a.state='left' or cfg.revision$m$);
 -- Both a protected Discord officer and a Hub officer require owner approval
 -- and strictly empty role deltas. The exact proposed nickname is checked below.
 svc:=replace(svc,officer,$m$and (
       (not a.protected and not a.nickname_only and coalesce(p->>'rank','') not in ('R4','R5'))
       or (a.owner_link and args->'change'->>'nick' is not null
        and args->'change'->'add'='[]'::jsonb and args->'change'->'remove'='[]'::jsonb))$m$);
 svc:=replace(svc,$m$args->'change'->>'nick'=btrim(p->>'name')$m$,$m$args->'change'->>'nick'=p->>'name'$m$);
 execute svc;
end $patch$;
commit;
