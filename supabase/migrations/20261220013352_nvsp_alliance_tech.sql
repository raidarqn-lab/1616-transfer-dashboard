-- NvSP, server 1616 only. Load a confirmed reading in one transaction.
-- Only complete sets of 15 Development and 15 War technologies are visible.
create table nova_evidence_private.nvsp_alliance_tech (
  observed_at timestamptz not null,
  science_id integer not null check (
    science_id % 100 = 0 and (science_id between 10011100 and 10012500
                            or science_id between 10021100 and 10022500)),
  level integer not null check (level between 0 and case when science_id=10011100 then 1 else 10 end),
  points integer not null check (points >= 0),
  target integer not null check (target >= 0),
  primary key (observed_at, science_id)
);
alter table nova_evidence_private.nvsp_alliance_tech enable row level security;
revoke all on nova_evidence_private.nvsp_alliance_tech from public, anon, authenticated, service_role;

-- Extend the existing service-only dispatcher. The gateway supplies staffEmail.
do $migration$
declare
  dispatcher regprocedure := 'public.nova_hub_store(text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(dispatcher);
  anchor text := $anchor$ if action='hub-content-list' and args->>'kind'='lw-field-legend' then$anchor$;
  addition text := $route$ if action='hub-content-list' and args->>'kind'='nvsp-alliance-tech' then
  if not exists (
    select 1 from nova_evidence_private.hub_staff h
    where h.email=lower(args->>'staffEmail') and h.status='active'
      and (h.role='master' or (h.role in ('r4','alliance_admin') and h.alliances @> '["NvSP"]'::jsonb))
  ) then
    return '{"allowed":false}'::jsonb;
  end if;
  return (
    with complete as (
      select t.observed_at from nova_evidence_private.nvsp_alliance_tech t
      where t.observed_at <= now()
      group by t.observed_at having count(*)=30
      order by t.observed_at desc limit 2
    ), readings as (
      select c.observed_at, jsonb_agg(jsonb_build_object(
        'scienceId',t.science_id,'level',t.level,'currentPro',t.points,'needPro',t.target
      ) order by t.science_id) as techs
      from complete c join nova_evidence_private.nvsp_alliance_tech t using (observed_at)
      group by c.observed_at
    )
    select jsonb_build_object('alliance','NvSP','server',1616,'readings',
      coalesce(jsonb_agg(jsonb_build_object('observedAt',r.observed_at,'techs',r.techs)
                         order by r.observed_at desc),'[]'::jsonb))
    from readings r
  );
 end if;
$route$;
begin
  if has_function_privilege('anon',dispatcher,'execute')
     or has_function_privilege('authenticated',dispatcher,'execute')
     or not has_function_privilege('service_role',dispatcher,'execute')
     or not exists(select 1 from pg_proc where oid=dispatcher and prosecdef)
     or cardinality(string_to_array(definition,anchor))<>2
     or position('nvsp-alliance-tech' in definition)>0 then
    raise exception 'Unexpected Hub dispatcher or privileges';
  end if;
  execute replace(definition,anchor,addition || anchor);
end
$migration$;
