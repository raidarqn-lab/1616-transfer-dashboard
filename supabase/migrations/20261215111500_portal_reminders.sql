-- Admin controls for in-portal reminders and manual, individual game drafts.
begin;
create table if not exists nova_evidence_private.portal_reminders(
 singleton boolean primary key default true check(singleton),
 revision bigint not null default 1,
 settings jsonb not null default '{"hold":true,"conductor":true,"vip":true,"review":true,"topVS":true,"topDonations":true,"soon":false,"mg":false,"siege":false,"street":false,"meteorite":false,"desert":false,"canyon":false,"boss":false}',
 templates jsonb not null default '{}',updated_at timestamptz,updated_by text);
alter table nova_evidence_private.portal_reminders enable row level security;
revoke all on nova_evidence_private.portal_reminders from public,anon,authenticated;
insert into nova_evidence_private.portal_reminders(singleton) values(true) on conflict do nothing;

create or replace function nova_evidence_private.reminder_settings(args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare who text:=lower(args->>'staffEmail'); item text:=args->>'item'; val jsonb:=args->'value';
 cfg nova_evidence_private.portal_reminders%rowtype;
begin
 if not exists(select from nova_evidence_private.hub_staff where email=who and status='active' and role='master') then
  return '{"allowed":false}'::jsonb;
 end if;
 if args ? 'item' then
  select * into strict cfg from nova_evidence_private.portal_reminders where singleton for update;
  if cfg.revision is distinct from (args->>'revision')::bigint then return '{"allowed":true,"conflict":true}'::jsonb;end if;
  if cfg.settings ? item and jsonb_typeof(val)='boolean' then cfg.settings:=jsonb_set(cfg.settings,array[item],val);
  elsif item in ('trainDraft','reviewDraft','scoreDraft','signupDraft','customDraft')
   and jsonb_typeof(val)='string' and char_length(btrim(args->>'value')) between 1 and 500 then
   cfg.templates:=jsonb_set(cfg.templates,array[item],val);
  else raise exception 'Invalid reminder';end if;
  update nova_evidence_private.portal_reminders set revision=revision+1,updated_by=who,updated_at=clock_timestamp(),
   settings=cfg.settings,templates=cfg.templates where singleton;
 end if;
 select * into strict cfg from nova_evidence_private.portal_reminders where singleton;
 return jsonb_build_object('allowed',true,'revision',cfg.revision,'settings',cfg.settings,'templates',cfg.templates,
  'players',(select coalesce(jsonb_agg(jsonb_build_object('key',p.key,'name',p.payload->>'name')
    order by lower(p.payload->>'name'),p.key),'[]') from transfer_private.portal_records p
   where p.kind='players' and nova_evidence_private.is_current_nvsp(p.payload) and nullif(trim(p.payload->>'name'),'') is not null));
end $$;
revoke all on function nova_evidence_private.reminder_settings(jsonb) from public,anon,authenticated;
do $patch$
declare src text:=pg_get_functiondef('nova_evidence_private.avr_settings(jsonb)'::regprocedure);
 marker text:=$m$if op='avr-policy' and args->>'report'='event-history' then$m$;
begin
 if position('nova_evidence_private.reminder_settings(' in src)>0 then return; end if;
 if strpos(src,'avr_leader(actor)')=0 or strpos(src,'avr_leader(actor)')>=strpos(src,marker)
   or array_length(string_to_array(src,marker),1)<>2 then raise exception 'Check admin gate';end if;
 execute replace(src,marker,$m$if op='avr-policy' and args->>'report'='portal-reminders' then
  return nova_evidence_private.reminder_settings(args);
 end if;
 $m$||marker);
end $patch$;
commit;
