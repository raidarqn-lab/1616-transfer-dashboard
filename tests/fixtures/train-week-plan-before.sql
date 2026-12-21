-- Exercise the installed week-get/week-save branch against fictional staff.
alter table nova_evidence_private.duel_week_strategy
 add column note text default '', add column revision bigint default 1,
 add column updated_at timestamptz default now(), add column updated_by text;
create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
create function nova_evidence_private.hub_reviewer(actor text)
returns boolean language sql as $$select actor='r4@test.invalid'$$;
create function nova_evidence_private.nova_bounty_store_before_hardsave(action text,args jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare actor text:=lower(args->>'staffEmail'); strategy nova_evidence_private.duel_week_strategy; strategy_week date;
begin
if not nova_evidence_private.hub_reviewer(actor) then raise exception 'Access denied';end if;
if args->>'profileOperation' in ('week-get','week-save') then
 strategy_week:=(args->>'week')::date;
 if strategy_week is null or extract(isodow from strategy_week)<>1 then raise exception 'Choose a Monday week date';end if;
 if args->>'profileOperation'='week-save' then
 if args->>'confirmed' is distinct from 'true' or args->>'mode' is null or args->>'mode' not in ('unset','hold','win') or length(coalesce(args->>'note',''))>1000 then raise exception 'Invalid weekly strategy';end if;
 perform pg_advisory_xact_lock(7721616, strategy_week-date '2000-01-01');
 select * into strategy from nova_evidence_private.duel_week_strategy where week=strategy_week for update;
 if coalesce(strategy.revision,0) is distinct from (args->>'expectedRevision')::bigint then raise exception 'Weekly strategy changed; reload before saving';end if;
 insert into nova_evidence_private.duel_week_strategy(week,mode,note,updated_by) values(strategy_week,args->>'mode',trim(coalesce(args->>'note','')),actor) on conflict(week) do update set mode=excluded.mode,note=excluded.note,updated_by=actor,updated_at=now(),revision=nova_evidence_private.duel_week_strategy.revision+1;
 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail) values(actor,'duel-week-strategy',strategy_week::text,jsonb_build_object('mode',args->>'mode','note',args->>'note'));
 end if;
 select * into strategy from nova_evidence_private.duel_week_strategy where week=strategy_week;
 return jsonb_build_object('week',strategy_week,'mode',coalesce(strategy.mode,'unset'),'note',coalesce(strategy.note,''),'revision',coalesce(strategy.revision,0),'updatedAt',strategy.updated_at,'updatedBy',strategy.updated_by);
 end if;
 return '{}'::jsonb;
end $$;
