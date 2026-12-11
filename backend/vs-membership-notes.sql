begin;
create table if not exists nova_evidence_private.vs_membership_notes(
 week date not null, alliance text not null, server integer not null, uid text not null,
 player_key text not null, player_name text not null, events jsonb not null default '[]',
 revision bigint not null default 1, updated_at timestamptz not null default now(),
 primary key(week,alliance,server,uid)
);
create table if not exists nova_evidence_private.vs_membership_notes_audit(
 id bigint generated always as identity primary key, actor text not null, at timestamptz not null default now(),previous jsonb,next jsonb not null
);
alter table nova_evidence_private.vs_membership_notes enable row level security;
alter table nova_evidence_private.vs_membership_notes_audit enable row level security;
revoke all on nova_evidence_private.vs_membership_notes,nova_evidence_private.vs_membership_notes_audit from public,anon,authenticated;
create or replace function nova_evidence_private.vs_membership_store(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor text:=lower(args->>'staffEmail');w date;team text:=args->>'alliance';sv integer;
 item jsonb;old nova_evidence_private.vs_membership_notes;next nova_evidence_private.vs_membership_notes;
 events_ jsonb;event_ jsonb;latest jsonb;uid_ text;k text;name_ text;dest text;dest_server text;
 day_ date:=(now() at time zone 'UTC')::date;effective date;confirmed boolean;result jsonb;
begin
 if not exists(select 1 from nova_evidence_private.hub_staff where email=actor and status='active' and(role='master' or alliances ? 'NvSP'))then raise exception 'Access denied';end if;
 if coalesce(args->>'week','')!~'^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' or coalesce(args->>'server','')!~'^[0-9]{1,6}$' then raise exception 'Choose a valid week and alliance';end if;
 w:=(args->>'week')::date;sv:=(args->>'server')::integer;
 if extract(isodow from w)<>1 or not ((team='NvSP' and sv=1616) or exists(select 1 from nova_evidence_private.vs_opponents where week=w and tag=team and server=sv))then raise exception 'Alliance is not in this VS week';end if;
 if action='hub-content-save' then
  if coalesce(args->>'operation','') not in ('observe','confirm') or jsonb_typeof(args->'players') is distinct from 'array' or jsonb_array_length(args->'players')>300 then raise exception 'Invalid alliance move update';end if;
  if args->>'operation'='observe' and (day_<w or day_>w+6) then raise exception 'Automatic checks are only available for the current week';end if;
  perform pg_advisory_xact_lock(hashtextextended('vs-membership:'||w||':'||team||':'||sv,0));
  for item in select value from jsonb_array_elements(args->'players') loop
   uid_:=item->>'uid';k:=item->>'key';
   if coalesce(uid_,'')!~'^[0-9]{1,30}$' then raise exception 'A stable player ID is required';end if;
   select payload->>'name' into name_ from transfer_private.portal_records where kind='players' and key=k and coalesce(nullif(payload->>'sourceUid',''),key)=uid_ and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;
   if name_ is null then raise exception 'Player identity changed; reload the roster';end if;
   -- vs_existing_move_review_v1: an already-authorized weekly record stays reviewable after a membership update.
   if not exists(select 1 from nova_evidence_private.vs_membership_notes move where move.week=w and move.alliance=team and move.server=sv and move.uid=uid_ and move.player_key=k)
    and not exists(select 1 from nova_evidence_private.published_scores s join nova_evidence_private.batches b on b.id=s.batch_id where s.player_key=k and s.metric='vs' and s.score>=0 and lower(s.alliance)=lower(team) and s.server=sv::text and s.period_start between w and w+6 and (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1')))
    and not (team='NvSP' and exists(select 1 from transfer_private.portal_records p where p.kind='players' and p.key=k and (regexp_replace(lower(coalesce(p.payload->>'alliance','')),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire') or exists(select 1 from jsonb_array_elements(coalesce(p.payload->'membershipEvents','[]')) e where e->>'alliance'='NvSP' and e->>'date' between w::text and (w+6)::text))))
    and not exists(select 1 from jsonb_array_elements(nova_evidence_private.vs_opponent_result(w)->'members') p where p->>'uid'=uid_ and team<>'NvSP')
    then raise exception 'Player is not a participant in this VS week';end if;
   dest:=nullif(trim(item->>'destination'),'');dest_server:=nullif(item->>'destinationServer','');
   if length(coalesce(dest,''))>40 or dest~'[[:cntrl:]]' or (dest_server is not null and dest_server!~'^[0-9]{1,6}$') then raise exception 'Enter a valid destination';end if;
   select * into old from nova_evidence_private.vs_membership_notes where week=w and alliance=team and server=sv and uid=uid_ for update;
   events_:=coalesce(old.events,'[]');latest:=events_->-1;
   if args->>'operation'='observe' then
    -- A repeated lookup cannot shift the first-observed day or replace a leader's dated correction.
    if latest is not null and latest->>'destination' is not distinct from dest and latest->>'destinationServer' is not distinct from dest_server then continue;end if;
    if latest is not null and dest is null then continue;end if;
    if latest is null and lower(coalesce(dest,''))=lower(team) and coalesce(dest_server,sv::text)=sv::text then continue;end if;
    effective:=day_;confirmed:=false;
    event_:=jsonb_build_object('date',effective,'observedOn',day_,'destination',dest,'destinationServer',dest_server,'confirmed',confirmed,'source','LWServers / roster check');
    -- Resolving an unknown destination enriches the same departure, not a second move.
    if latest is not null and latest->>'destination' is null and dest is not null and lower(dest)<>lower(team) then
     event_:=latest||jsonb_build_object('destination',dest,'destinationServer',dest_server,'source','LWServers / roster check');
     events_:=jsonb_set(events_,array[(jsonb_array_length(events_)-1)::text],event_);
    else
     events_:=events_||jsonb_build_array(event_);
    end if;
   else
    if old.week is null or coalesce((args->>'revision')::bigint,-1)<>old.revision then raise exception 'Another leader updated this move; reload before saving';end if;
    effective:=(item->>'date')::date;
    if (jsonb_array_length(events_)>1 and effective<(events_->(jsonb_array_length(events_)-2)->>'date')::date) then raise exception 'Move date must not precede the previous recorded move';end if;
    if effective is null or effective>w+6 or effective>day_ or dest is null then raise exception 'Enter the alliance and a move date on or before the end of this week';end if;
    event_:=latest||jsonb_build_object('date',effective,'destination',dest,'destinationServer',dest_server,'confirmed',true,'source','Leader confirmed');
    events_:=jsonb_set(events_,array[(jsonb_array_length(events_)-1)::text],event_);
   end if;
   insert into nova_evidence_private.vs_membership_notes(week,alliance,server,uid,player_key,player_name,events,revision)
    values(w,team,sv,uid_,k,name_,events_,coalesce(old.revision,0)+1)
    on conflict(week,alliance,server,uid) do update set events=excluded.events,revision=excluded.revision,player_name=excluded.player_name,updated_at=now() returning * into next;
   insert into nova_evidence_private.vs_membership_notes_audit(actor,previous,next) values(actor,case when old.week is not null then to_jsonb(old) end,to_jsonb(next));
  end loop;
 elsif action<>'hub-content-list' then raise exception 'Unknown alliance move action';end if;
 select coalesce(jsonb_agg(jsonb_build_object('uid',uid,'key',player_key,'name',player_name,'events',events,'revision',revision) order by player_name),'[]') into result from nova_evidence_private.vs_membership_notes where week=w and alliance=team and server=sv;
 return jsonb_build_object('notes',result,'today',day_);
end;$$;
revoke all on function nova_evidence_private.vs_membership_store(text,jsonb) from public,anon,authenticated;
do $$declare definition text;patched text;begin
 definition:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('vs_membership_store' in definition)=0 then
  patched:=regexp_replace(definition,'\mbegin\M',E'begin\nif action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''vs-membership'' then return nova_evidence_private.vs_membership_store(action,args);end if;','i');
  if patched=definition then raise exception 'Unexpected hub dispatcher';end if;execute patched;
 end if;
end;$$;
commit;
