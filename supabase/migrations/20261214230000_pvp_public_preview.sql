-- Public, read-only preview of one PvP event for shared links (no sign-in).
-- Returns only what a lineup needs: mode, date, times, teams (start/sub), map placements and roles,
-- and name + avatar of the players in that lineup or on that map. No scores, results, MVPs,
-- registrations, attendance, no-shows, power or audit. Unknown or malformed ids return null.
create or replace function public.pvp_shared_event(eid text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'event', jsonb_strip_nulls(jsonb_build_object(
    'id', e->'id', 'mode', e->'mode', 'date', e->'date', 'times', e->'times', 'teamIds', e->'teamIds',
    'status', e->'status', 'teams', e->'teams', 'maps', e->'maps')),
  'players', (
    select coalesce(jsonb_object_agg(u, jsonb_strip_nulls(jsonb_build_object(
      'uid', u, 'name', w.players->u->'name', 'avatarUrl', w.players->u->'avatarUrl'))), '{}')
    from (
      select jsonb_array_elements_text(case when jsonb_typeof(t.value->'start')='array' then t.value->'start' else '[]' end) u
       from jsonb_each(case when jsonb_typeof(e->'teams')='object' then e->'teams' else '{}' end) t
      union
      select jsonb_array_elements_text(case when jsonb_typeof(t.value->'sub')='array' then t.value->'sub' else '[]' end)
       from jsonb_each(case when jsonb_typeof(e->'teams')='object' then e->'teams' else '{}' end) t
      union
      select jsonb_object_keys(case when jsonb_typeof(m.value->'places')='object' then m.value->'places' else '{}' end)
       from jsonb_each(case when jsonb_typeof(e->'maps')='object' then e->'maps' else '{}' end) m
    ) ids
    where w.players ? u))
 from nova_evidence_private.pvp_workspace w
 cross join lateral (select w.events->eid as e) picked
 where w.alliance = 'NvSP' and eid ~ '^[A-Za-z0-9_-]{6,64}$' and jsonb_typeof(e) = 'object';
$$;
revoke all on function public.pvp_shared_event(text) from public;
grant execute on function public.pvp_shared_event(text) to anon, authenticated;
