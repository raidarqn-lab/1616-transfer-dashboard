-- Storm week files from the tool (NOVA Tracker 1.4.0-rc9, contract nova.storm.v1), kinds desert_storm_week and
-- canyon_storm_week. One upload per mode and week: players in records, week data and matches in context.
-- The upload is only stored; the PvP planner offers each match for review in the event's result box.
-- Nothing is applied automatically and no new PvP tables are created (the planner keeps everything in pvp_workspace).
-- 1. Upload check: schema, alliance NvSP, server 1616, Monday week_start, at most 20 matches, at most 256 KiB.
--    A rejected week is answered with rejected[{index, reason}] like every other upload.
-- 2. Planner list: per kind and week only the newest upload (same rule as lineups), weeks of the last 35 days only.
begin;

create or replace function nova_evidence_private.storm_week_problem(kind text, payload jsonb)
returns text language plpgsql immutable set search_path='' as $$
declare ctx jsonb:=payload->'context'; ws text;
begin
 if kind is null or kind not in ('desert_storm_week','canyon_storm_week') then return null;end if;
 if octet_length(payload::text)>262144 then return 'storm week: larger than 256 KiB';end if;
 if jsonb_typeof(ctx) is distinct from 'object' then return 'storm week: context missing';end if;
 if ctx->>'schema' is distinct from 'nova.storm.v1' then return 'storm week: schema must be nova.storm.v1';end if;
 if ctx->>'event' is distinct from split_part(kind,'_',1) then return 'storm week: event does not match mode';end if;
 if ctx->>'tag' is distinct from 'NvSP' then return 'storm week: alliance must be NvSP';end if;
 if ctx->>'server_id' is distinct from '1616' then return 'storm week: server must be 1616';end if;
 ws:=ctx->>'week_start';
 if ws is null or ws !~ '^\d{4}-\d{2}-\d{2}$' or not pg_input_is_valid(ws,'date') or extract(isodow from ws::date)<>1 then
  return 'storm week: week_start must be a Monday (YYYY-MM-DD)';
 end if;
 if ctx ? 'matches' and (jsonb_typeof(ctx->'matches') is distinct from 'array' or jsonb_array_length(ctx->'matches')>20) then
  return 'storm week: matches must be a list of at most 20';
 end if;
 return null;
end $$;
revoke all on function nova_evidence_private.storm_week_problem(text,jsonb) from public,anon,authenticated;

do $patch$
declare
 up text:=pg_get_functiondef('public.data_inbox_upload(text,jsonb)'::regprocedure);
 up_old text:=$m$  payload:=payload #- '{context,to_user}';$m$;
 inbox text:=pg_get_functiondef('nova_evidence_private.pvp_inbox(text,jsonb)'::regprocedure);
 inbox_old text:=$m$'desert_battle_preparation','canyon_battle_preparation')$m$;
begin
 if position('storm_week_problem' in up)=0 then
  if (length(up)-length(replace(up,up_old,'')))/length(up_old)<>1 then raise exception 'Review data_inbox_upload before patching';end if;
  execute replace(up,up_old,up_old||$m$
  if nova_evidence_private.storm_week_problem(kind_,payload) is not null then
   rejected:=rejected||jsonb_build_object('index',i,'reason',nova_evidence_private.storm_week_problem(kind_,payload));continue;
  end if;$m$);
 end if;
 if position('storm_week' in inbox)=0 then
  if (length(inbox)-length(replace(inbox,inbox_old,'')))/length(inbox_old)<>1 then raise exception 'Review pvp_inbox before patching';end if;
  execute replace(inbox,inbox_old,$m$'desert_battle_preparation','canyon_battle_preparation','desert_storm_week','canyon_storm_week')
       and (right(d.kind,11)<>'_storm_week' or coalesce(d.payload->'context'->>'week_start','')>=to_char(now()-interval '35 days','YYYY-MM-DD'))$m$);
 end if;
end $patch$;
revoke all on function public.data_inbox_upload(text,jsonb) from public;
grant execute on function public.data_inbox_upload(text,jsonb) to anon,authenticated;
revoke all on function nova_evidence_private.pvp_inbox(text,jsonb) from public,anon,authenticated;

commit;
