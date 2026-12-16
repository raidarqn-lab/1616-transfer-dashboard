-- Passport plausibility check and monthly refresh (17 Dec 2026).
-- 1. Every observed Total Hero Power of a current NvSP player that does not come from the Passport itself
--    (LWServers roster refresh or public snapshot, NOVA Tracker storm lineups, ...) is kept in
--    nova_evidence_private.power_reference_history, so a later Passport entry never overwrites it.
-- 2. member-intake-get returns powerReference: newest reference THP of the last 30 days plus the 1st squad
--    estimate LWServers derives from it. The Passport warns when an entry is far away from these values.
-- 3. ownSavedAt in member-intake-get: the last own save. A member whose last own save (member or leadership, not the automatic sync from the player record)
--    is older than 30 days gets a new revision even for unchanged details, so the monthly reminder clears.
create table if not exists nova_evidence_private.power_reference_history(
 id bigserial primary key,
 player_key text not null,
 observed_at timestamptz not null,
 thp bigint not null check(thp>0 and thp<=999999999999),
 source text not null,
 recorded_at timestamptz not null default now(),
 unique(player_key,observed_at,thp)
);
create index if not exists power_reference_history_player on nova_evidence_private.power_reference_history(player_key,observed_at desc);
alter table nova_evidence_private.power_reference_history enable row level security;
revoke all on nova_evidence_private.power_reference_history from public,anon,authenticated;

-- LWServers 1st squad estimate (js/lws-math.js estimateFsp): quadratic up to 280M THP, linear above.
create or replace function nova_evidence_private.estimate_first_squad(thp bigint) returns bigint
language sql immutable set search_path='' as $$
 select case when thp is null or thp<=0 then null
  when thp/1e6<=280 then round((0.4258*(thp/1e6)-0.000453*(thp/1e6)^2)*1e6)::bigint
  else round((83.71+(thp/1e6-280)*0.172)*1e6)::bigint end
$$;
revoke all on function nova_evidence_private.estimate_first_squad(bigint) from public,anon,authenticated;

-- One observation from a player payload: heroPowerRaw with a non-Passport source whose evidence matches the value.
create or replace function nova_evidence_private.power_reference_of(p jsonb) returns table(thp bigint,source text,observed_at timestamptz)
language plpgsql stable set search_path='' as $$
declare ev jsonb; v bigint; src text; at timestamptz;
begin
 if jsonb_typeof(p->'heroPowerRaw')='number' and (p->>'heroPowerRaw') ~ '^[0-9]{1,12}$' then
  v:=(p->>'heroPowerRaw')::bigint;
  ev:=coalesce(p->'fieldSources'->'heroPowerRaw',p->'fieldSources'->'power');
  src:=ev->>'source';
  if v>0 and src is not null and src !~* 'passport'
   and (not (ev ? 'sourceValue') or ev->>'sourceValue'=v::text)
   and (not (ev ? 'value') or ((ev->>'value') ~ '^[0-9]+(\.[0-9]+)?$' and ((ev->>'value')::numeric=v or abs((ev->>'value')::numeric-v/1e6)<0.000001))) then
   begin at:=coalesce((ev->>'observedAt')::timestamptz,(ev->>'retrievedAt')::timestamptz,now());
   exception when others then at:=now(); end;
   thp:=v;source:=src;observed_at:=at;return next;
  end if;
 end if;
 if jsonb_typeof(p#>'{lwserversSnapshot,profile,heroPower}')='number' and (p#>>'{lwserversSnapshot,profile,heroPower}') ~ '^[0-9]{1,12}$'
  and (p#>>'{lwserversSnapshot,profile,heroPower}')::bigint>0 then
  begin at:=coalesce((p#>>'{lwserversSnapshot,profile,thpSeenAt}')::timestamptz,(p#>>'{lwserversSnapshot,provenance,retrievedAt}')::timestamptz);
  exception when others then at:=null; end;
  if at is not null then
   thp:=(p#>>'{lwserversSnapshot,profile,heroPower}')::bigint;source:=coalesce(p#>>'{lwserversSnapshot,provenance,source}','LWServers public player snapshot');observed_at:=at;return next;
  end if;
 end if;
end $$;
revoke all on function nova_evidence_private.power_reference_of(jsonb) from public,anon,authenticated;

create or replace function nova_evidence_private.power_reference_capture() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 begin
  if new.kind='players' and nova_evidence_private.is_current_nvsp(new.payload) then
   insert into nova_evidence_private.power_reference_history(player_key,observed_at,thp,source)
    select new.key,r.observed_at,r.thp,r.source from nova_evidence_private.power_reference_of(new.payload) r
    on conflict do nothing;
  end if;
 exception when others then null; -- never block a player save
 end;
 return null;
end $$;
revoke all on function nova_evidence_private.power_reference_capture() from public,anon,authenticated;
drop trigger if exists power_reference_capture on transfer_private.portal_records;
create trigger power_reference_capture after insert or update of payload on transfer_private.portal_records
 for each row when (new.kind='players') execute function nova_evidence_private.power_reference_capture();

create or replace function nova_evidence_private.power_reference(player text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('thp',h.thp,'firstSquad',nova_evidence_private.estimate_first_squad(h.thp),
   'observedAt',h.observed_at,'source',h.source)
 from nova_evidence_private.power_reference_history h
 where h.player_key=player and h.observed_at>now()-interval '30 days' and h.observed_at<=now()+interval '1 hour'
 order by h.observed_at desc,h.id desc limit 1
$$;
revoke all on function nova_evidence_private.power_reference(text) from public,anon,authenticated;

-- What is already stored today.
insert into nova_evidence_private.power_reference_history(player_key,observed_at,thp,source)
 select r.key,x.observed_at,x.thp,x.source
 from transfer_private.portal_records r, nova_evidence_private.power_reference_of(r.payload) x
 where r.kind='players' and nova_evidence_private.is_current_nvsp(r.payload)
 on conflict do nothing;

do $patch$
declare
 fn regprocedure:='nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure;
 src text:=pg_get_functiondef(fn);
 marker text:=$m$if action in ('member-intake-get','hub-squad-history') then$m$;
 head text; tail text; at int;
 ret text:='return jsonb_build_object(';
 same text:=$m$if old-'revision'-'updatedAt'-'updatedByRole'=d then$m$;
 same_new text:=$m$if old-'revision'-'updatedAt'-'updatedByRole'=d and (a.account_id is null or exists(select from nova_evidence_private.member_intake_history h where h.player_key=player and coalesce(h.data->>'updatedByRole','member')<>'player_record' and h.saved_at>stamp-interval '30 days')) then$m$;
begin
 if position('powerReference' in src)=0 then
  if array_length(string_to_array(src,marker),1)<>2 then raise exception 'Review member-intake-get before patching';end if;
  head:=split_part(src,marker,1)||marker;tail:=substr(src,length(head)+1);
  at:=position(ret in tail);
  if at=0 or at>400 then raise exception 'Review member-intake-get reply before patching';end if;
  src:=head||substr(tail,1,at-1)||ret
   ||$m$'powerReference',case when action='member-intake-get' then nova_evidence_private.power_reference(player) end,'ownSavedAt',(select max(h.saved_at) from nova_evidence_private.member_intake_history h where h.player_key=player and coalesce(h.data->>'updatedByRole','member')<>'player_record'),$m$
   ||substr(tail,at+length(ret));
 end if;
 if position(same_new in src)=0 then
  if array_length(string_to_array(src,same),1)<>2 then raise exception 'Review unchanged Passport saves before patching';end if;
  src:=replace(src,same,same_new);
 end if;
 execute src;
end $patch$;
revoke all on function nova_evidence_private.member_intake_action(text,jsonb) from public,anon,authenticated;
