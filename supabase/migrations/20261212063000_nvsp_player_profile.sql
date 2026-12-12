-- Read the current draft directly. Never copy a second set of results into player records.
create or replace function nova_evidence_private.pvp_player(args jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 doc nova_evidence_private.pvp_workspace;
 source_id text;
 member_id text;
 history jsonb;
begin
 if not exists(select 1 from nova_evidence_private.hub_staff
   where email=lower(args->>'staffEmail') and status='active' and (role='master' or alliances ? 'NvSP'))
 then raise exception 'Access denied';end if;
 select nullif(trim(payload->>'sourceUid'),'') into source_id
 from transfer_private.portal_records where kind='players' and key=args->>'playerKey'
 and coalesce(payload->>'deleted','false')<>'true';
 if source_id is not null then
  select * into strict doc from nova_evidence_private.pvp_workspace where alliance='NvSP';
  if doc.players ? source_id then member_id:=source_id;
  else
   select min(key) into member_id from jsonb_each(doc.players)
    where value->'altUids' ? source_id having count(*)=1;
  end if;
 end if;
 if member_id is null then return jsonb_build_object('uid',null,'events','[]'::jsonb);end if;

 -- Check the entire schedule before filtering to the player. Either overlapping event
 -- could be the incorrect one, even if the player only appears in one lineup.
 with events as (
  select key id,value e from jsonb_each(doc.events) where (value->'excluded') is distinct from 'true'::jsonb
 ), slots as (
  select id,t,count(*) over(partition by e->>'mode',e->>'date',t,e->'times'->>t) n
  from events cross join lateral jsonb_array_elements_text(
   coalesce(nullif(e->'teamIds','null'),'["A","B"]')) teams(t)
 ), seats as (
  select id,e,t,n,case when e->'teams'->t->'start' ? member_id then 'start'
                       when e->'teams'->t->'sub' ? member_id then 'sub' end lane,
         e->'scores'->t->member_id score
  from events join slots using(id)
 ), participation as (
  select distinct on(id) id,e,lane,score,
   case when lane is not null or jsonb_typeof(score)='number' then t end team,
   bool_or(n>1) over(partition by id) conflict
  from seats
  order by id,(lane is not null) desc,(jsonb_typeof(score)='number') desc nulls last,t
 )
 select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'id',id,'mode',e->>'mode','date',e->>'date','status',e->>'status','conflict',conflict,
   'team',team,'time',e->'times'->>team,'lane',lane,
   'place',e->'maps'->team->'places'->>member_id,'role',e->'maps'->team->'roles'->>member_id,
   'score',case when jsonb_typeof(score)='number' then score end,
   'outcome',e->'results'->team->>'outcome',
   'presence',case when e->'noShows' ? member_id or e->'absences'->member_id->>'kind'='noShow' then 'noShow'
                   when e->'absences'->member_id->>'kind'='withdrew' then 'withdrew'
                   when e->'attended' ? member_id then 'attended' end
  )) order by e->>'date' desc,e->'times'->>team desc,id)
 into history from participation
 where team is not null or e->'registrations' ? member_id or e->'out' ? member_id
   or e->'noShows' ? member_id or e->'absences' ? member_id or e->'attended' ? member_id;
 return jsonb_build_object('uid',member_id,'events',coalesce(history,'[]'::jsonb));
end;$$;
revoke all on function nova_evidence_private.pvp_player(jsonb) from public,anon,authenticated;

do $dispatch$
declare source text; updated text;
begin
 source:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('nvsp-player' in source)=0 then
  updated:=regexp_replace(source,'\mbegin\M',E'begin\nif action=''hub-content-list'' and args->>''kind''=''nvsp-player'' then return nova_evidence_private.pvp_player(args);end if;','i');
  if updated=source then raise exception 'Hub dispatch changed';end if;execute updated;
 end if;
end $dispatch$;
