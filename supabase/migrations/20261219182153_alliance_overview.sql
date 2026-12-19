begin;
set local lock_timeout='2s';

-- Dashboard projections only. Full notes, absence reasons, Discord
-- permissions and player contact details stay in their dedicated tools.
create or replace function nova_evidence_private.alliance_overview(args jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $body$
declare
 actor text:=lower(args->>'staffEmail');
 today date:=(statement_timestamp() at time zone 'Etc/GMT+2')::date;
 items jsonb;
begin
 if args->>'profileOperation'='overview-discord' then
  if not exists(select from nova_evidence_private.hub_staff where email=actor and status='active'
    and role='master' and accounts_manage is true) then return '{"allowed":false}'; end if;
  select jsonb_agg(jsonb_build_object('id',id,'display',display,'username',username,'ign',ign,
    'state',state,'alliance',alliance,'joined_at',joined_at,'revision',revision) order by joined_at desc)
   into items from nova_evidence_private.family_accounts
   where not quit_game and (state='pending' or (state='unmatched' and joined_at>=statement_timestamp()-interval '7 days'));
  return jsonb_build_object('allowed',true,'accounts',coalesce(items,'[]'::jsonb));
 end if;
 if not exists(select from nova_evidence_private.hub_staff where email=actor and status='active'
   and (role='master' or alliances ? 'NvSP')) then return '{"allowed":false}'; end if;
 if args->>'profileOperation'='overview-absences' then
  select jsonb_agg(jsonb_build_object('key',p.key,'name',p.payload->>'name','start',a.start_date,'end',a.end_date)
   order by a.start_date,a.end_date,p.key) into items
  from nova_evidence_private.member_absences a
  join transfer_private.portal_records p on p.kind='players' and p.key=a.player_key
  where not a.cancelled and a.end_date>=today and a.start_date<today+14
    and nova_evidence_private.is_current_nvsp(p.payload);
 elsif args->>'profileOperation'='overview-conduct' then
  if nova_evidence_private.avr_leader(actor) is not true or
    nova_evidence_private.hub_reviewer(actor) is not true then return '{"allowed":false}'; end if;
  select jsonb_agg(jsonb_build_object('key',p.key,'name',p.payload->>'name','noteId',h.id,
    'date',h.event_date,'status',h.status,'due',h.follow_up)
    order by (h.status='Resolved'),h.follow_up nulls last,h.created_at desc,h.id) into items
  from nova_evidence_private.player_hr h
  join transfer_private.portal_records p on p.kind='players' and p.key=h.player_key
  where h.category='Conduct' and (h.status in ('Open','In progress')
    or (h.created_at at time zone 'Etc/GMT+2')::date>=today-27)
    and nova_evidence_private.is_current_nvsp(p.payload);
 else return '{"allowed":false}';
 end if;
 return jsonb_build_object('allowed',true,'rows',coalesce(items,'[]'::jsonb));
end $body$;
revoke all on function nova_evidence_private.alliance_overview(jsonb) from public,anon,authenticated,service_role;

-- Keep this behind the existing service-only, authenticated profile dispatcher.
do $route$
declare src text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 marker text:=$m$if action='profile' and args->>'profileOperation'='player-tags' then$m$;
begin
 if has_function_privilege('anon','public.nova_bounty_store(text,jsonb)','execute') or
    has_function_privilege('authenticated','public.nova_bounty_store(text,jsonb)','execute') or
    array_length(string_to_array(src,marker),1)<>2 then raise exception 'Review private profile dispatcher';end if;
 if strpos(src,'nova_evidence_private.alliance_overview(args)')=0 then
  execute replace(src,marker,$new$if action='profile' and args->>'profileOperation' in
    ('overview-absences','overview-conduct','overview-discord') then
   return nova_evidence_private.alliance_overview(args);
  end if;
  $new$||marker);
 end if;
end $route$;
commit;
