-- Leadership reads only. Keep existing response guards, current identities and ordering.
-- Roll back by restoring the three previous reader definitions, then dropping the helpers.
create function nova_evidence_private.clock_scope(actor text) returns jsonb
language sql stable security invoker set search_path='' as $scope$
 select case when role='master' then 'true'::jsonb else alliances end
 from nova_evidence_private.hub_staff where email=lower(actor) and status='active'
 and (role='master' or (role in ('r4','alliance_admin') and jsonb_typeof(alliances)='array'))
$scope$;
create function nova_evidence_private.roster_clock(player jsonb,scope_ jsonb) returns jsonb
language sql immutable security invoker set search_path='' as $clock$
 select case when player->>'server'='1616' and (scope_='true'::jsonb or scope_ ? nullif(player->>'alliance',''))
   and jsonb_typeof(player#>'{memberIntake,planning,timezone}')='string'
   and player#>>'{memberIntake,planning,timezone}' ~ '^[A-Za-z0-9_+./-]{1,64}$'
 then jsonb_build_object('rosterTimezone',player#>>'{memberIntake,planning,timezone}')
 else '{}'::jsonb end
$clock$;
revoke all on function nova_evidence_private.clock_scope(text),nova_evidence_private.roster_clock(jsonb,jsonb)
 from public,anon,authenticated,service_role;

do $migration$
declare
 s text:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
 b text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 t text:=pg_get_functiondef('nova_scout_private.server_standings(jsonb)'::regprocedure);
 rows_ text:=$marker$jsonb_build_object('rosterPresence',nova_scout_private.roster_presence_value(stored_player.payload))$marker$;
 profile_ text:=$marker$result:=result||jsonb_build_object('rosterPresence',($marker$;
 team_ text:='return nova_scout_private.directory_roster_1616(aid);';
begin
 if cardinality(string_to_array(s,rows_))<>3 or strpos(s,'include_presence')=0
   or cardinality(string_to_array(b,profile_))<>2 or strpos(b,'photoHistoryOnly')=0
   or cardinality(string_to_array(t,team_))<>2 or strpos(t,'linkProfiles')=0
 then raise exception 'Review updated presence and server roster readers';end if;
 -- Uncorrelated subqueries let PostgreSQL resolve the actor once per projection.
 s:=replace(s,rows_,rows_||$add$ || nova_evidence_private.roster_clock(stored_player.payload,
   (select nova_evidence_private.clock_scope(args->>'staffEmail')))$add$);
 b:=replace(b,profile_,$add$result:=result||coalesce((
     select nova_evidence_private.roster_clock(p.payload,nova_evidence_private.clock_scope(args->>'staffEmail'))
     from transfer_private.portal_records p where p.kind='players' and p.key=result->>'key'
   ),'{}'::jsonb);
   $add$||profile_);
 -- Only enrich verified current rows. Prior results stay unchanged.
 t:=replace(t,team_,$add$
   declare roster_ jsonb:=nova_scout_private.directory_roster_1616(aid);
           scope_ jsonb:=nova_evidence_private.clock_scope(args->>'staffEmail');
   begin
    if roster_->>'allowed'='true' and jsonb_typeof(roster_->'results')='array' and scope_ is not null then
     return jsonb_set(roster_,'{results}',(select coalesce(jsonb_agg(
       r.item || nova_evidence_private.roster_clock(p.payload,scope_) order by r.ord),'[]'::jsonb)
      from jsonb_array_elements(roster_->'results') with ordinality r(item,ord)
      left join transfer_private.portal_records p on p.kind='players' and p.key=r.item->>'key'));
    end if;
    return roster_;
   end;$add$);
 execute s;
 execute b;
 execute t;
end $migration$;
