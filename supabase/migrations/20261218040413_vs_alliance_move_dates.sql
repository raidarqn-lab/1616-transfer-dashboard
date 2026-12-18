begin;
set local lock_timeout='2s';

-- A player edit, score or roster refresh is not necessarily an alliance change.
-- Keep only the identity, destination and game day needed to date a VS observation.
create table if not exists nova_evidence_private.vs_alliance_changes(
 player_key text not null, uid text not null, destination text not null, server text not null,
 game_day date not null, primary key(player_key,uid,destination,server,game_day)
);
alter table nova_evidence_private.vs_alliance_changes enable row level security;
revoke all on nova_evidence_private.vs_alliance_changes from public,anon,authenticated;

create or replace function nova_evidence_private.track_vs_alliance_change()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 uid_ text:=coalesce(nullif(new.payload->>'sourceUid',''),new.key);
 dest text:=lower(trim(coalesce(new.payload->>'alliance','')));
begin
 if uid_ !~ '^[0-9]{1,30}$' or uid_<>coalesce(nullif(old.payload->>'sourceUid',''),old.key)
    or old.key<>new.key or length(dest)>40
    or coalesce(new.payload->>'deleted','false')='true' or nullif(new.payload->>'mergedInto','') is not null
    or dest=lower(trim(coalesce(old.payload->>'alliance',''))) then return null;end if;
 insert into nova_evidence_private.vs_alliance_changes values
  (new.key,uid_,coalesce(nullif(dest,''),'unaffiliated'),coalesce(new.payload->>'server',''),
   (now() at time zone 'Etc/GMT+2')::date) on conflict do nothing;
 return null;
end $$;
revoke all on function nova_evidence_private.track_vs_alliance_change() from public,anon,authenticated;
create or replace trigger vs_alliance_change after update on transfer_private.portal_records
 for each row when (old.kind='players' and new.kind='players'
  and old.payload->>'alliance' is distinct from new.payload->>'alliance')
 execute function nova_evidence_private.track_vs_alliance_change();

-- Resolve at read time so a roster update after a live lookup also fixes existing
-- notes. Never rewrite the original observation, its audit trail or a leader edit.
create or replace function nova_evidence_private.vs_dated_events(
 k text,uid_ text,team_ text,sv_ integer,w_ date,events_ jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare
 p jsonb; e jsonb; h jsonb; dest text; server_ text; prior date; upper_day date;
 chosen date; stamp date; i integer; service jsonb; changed_to text; changed_from text; lower_day date;
begin
 select payload into p from transfer_private.portal_records
 where kind='players' and key=k and coalesce(nullif(payload->>'sourceUid',''),key)=uid_
  and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;
 if p is null then return events_;end if;
 if team_='NvSP' and sv_=1616 then service:=nova_evidence_private.score_service(k);end if;
 for i in 0..jsonb_array_length(events_)-1 loop
  e:=events_->i;
  dest:=lower(trim(e->>'destination'));
  server_:=coalesce(e->>'destinationServer',sv_::text);
  if e->>'confirmed'='true' then continue;end if;
  -- With no live destination, only use the current roster tag if a matching
  -- database change below also verifies the departure.
  if dest is null then
   dest:=nullif(lower(trim(p->>'alliance')),'');
   if dest is null or dest=lower(team_) then continue;end if;
  end if;
  prior:=case when i>0 then (events_->(i-1)->>'date')::date end;
  upper_day:=least(w_+6,(now() at time zone 'Etc/GMT+2')::date,(events_->(i+1)->>'date')::date);
  -- The first departure can predate Monday if the player is still there.
  lower_day:=coalesce(prior,case when lower(trim(p->>'alliance'))=dest and server_=p->>'server'
    then '-infinity'::date else w_ end);
  select max(game_day) into chosen from nova_evidence_private.vs_alliance_changes
   where player_key=k and uid=uid_ and destination=dest and server=server_
    and game_day between lower_day and upper_day;

  -- Before change tracking, NvSP service boundaries and explicit field-level
  -- roster history provide dated evidence. Never substitute profile updatedAt.
  if chosen is null and server_=p->>'server' then
   if jsonb_typeof(p->'history')='array' then
    for h in select value from jsonb_array_elements(p->'history') loop
     changed_to:=lower(trim(coalesce(h#>>'{updatedValues,alliance}',h->>'currentAlliance')));
     changed_from:=lower(trim(coalesce(h#>>'{previousValues,alliance}',h->>'previousAlliance')));
     if changed_to is null or changed_from is null or changed_from=changed_to
        or coalesce(nullif(changed_to,''),'unaffiliated')<>dest
        or coalesce(h#>>'{updatedValues,server}',server_)<>server_
        or coalesce(h->>'when','') !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T' then continue;end if;
     begin
      stamp:=((h->>'when')::timestamptz at time zone 'Etc/GMT+2')::date;
     exception when invalid_datetime_format or datetime_field_overflow then continue;end;
     if stamp between lower_day and upper_day then chosen:=greatest(chosen,stamp);end if;
    end loop;
   end if;
   if chosen is null and service is not null and server_=sv_::text then
    if dest='nvsp' and prior is not null then
     select max((s->>'start')::date) into chosen from jsonb_array_elements(service) s
      where (s->>'start')::date between prior and upper_day;
    elsif dest<>'nvsp' and lower(trim(p->>'alliance')) in ('',dest) then
     select max((s->>'end')::date) into chosen from jsonb_array_elements(service) s
      where (s->>'end')::date between coalesce(prior,'-infinity'::date) and upper_day
       and (prior is null or (s->>'end')::date>prior or lower(events_->(i-1)->>'destination')='nvsp');
    end if;
   end if;
  end if;
  if chosen is not null then
   if e->>'destination' is null then
    e:=e||jsonb_build_object('destination',trim(p->>'alliance'),'destinationServer',server_);
   end if;
   events_:=jsonb_set(events_,array[i::text],e||jsonb_build_object('date',chosen,'confirmed',true,'source','Alliance roster'));
  end if;
 end loop;
 return events_;
end $$;
revoke all on function nova_evidence_private.vs_dated_events(text,text,text,integer,date,jsonb) from public,anon,authenticated;

-- The existing dispatcher retains its access, participant and revision checks.
do $migration$
declare
 src text:=pg_get_functiondef('nova_evidence_private.vs_membership_store(text,jsonb)'::regprocedure);
 needle text:=$old$'events',events,'revision',revision$old$;
begin
 if strpos(src,'vs_dated_events(')>0 then return;end if;
 if array_length(string_to_array(src,needle),1)<>2 then raise exception 'Review the VS move response before updating dates';end if;
 execute replace(src,needle,$new$'events',nova_evidence_private.vs_dated_events(player_key,uid,alliance,server,week,events),'revision',revision$new$);
end $migration$;
commit;
