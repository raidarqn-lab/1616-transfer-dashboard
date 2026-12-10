-- Extend the existing Passport validator/save transaction; do not replace member data.
-- Apply after member-intake.sql and member-base-collection.sql.
begin;
create or replace function nova_evidence_private.can_edit_passport(actor text, p jsonb) returns boolean
language sql stable security definer set search_path='' as $$
 select nova_evidence_private.is_current_nvsp(p) and exists(
  select 1 from nova_evidence_private.hub_staff where email=lower(actor) and status='active'
  and (role='master' or (role='r4' and alliances ? 'NvSP')))
$$;
revoke all on function nova_evidence_private.can_edit_passport(text,jsonb) from public,anon,authenticated;

-- Preserve deployed additions (bases, availability, login handling) and fail closed
-- if the expected save contract has changed. Reapplying this migration is safe.
do $patch$
declare definition text; before_text text; after_text text; pair text[];
begin
 definition:=pg_get_functiondef('nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure);
 if position('-- leader-passport-editing-v1' in definition)=0 then
  if position('-- passport-base-collection-v1' in definition)=0 then
   raise exception 'Apply member-base-collection.sql before leader-passport-editing.sql';
  end if;
  foreach pair slice 1 in array array[
   array[$old$if action='hub-squad-history' then$old$,
    $new$-- leader-passport-editing-v1
 if action in ('hub-squad-history','hub-passport-save') then$new$],
   array[$old$'playerName',p->>'name','preferredLanguage'$old$,
    $new$'canEditPassport',nova_evidence_private.can_edit_passport(actor,p) and jsonb_typeof(p->'memberIntake')='object','playerName',p->>'name','preferredLanguage'$new$],
   array[$old$elsif action<>'member-intake-save' then return '{"error":"invalid_action"}';end if;
 d:=args->'data';squads:=d->'squads';$old$,
    $new$elsif action not in ('member-intake-save','hub-passport-save') then return '{"error":"invalid_action"}';end if;
 if action='hub-passport-save' then
  -- Lock in the same order as member saves before merging a partial update.
  select * into strict c from transfer_private.portal_control where singleton for update;
  select payload into p from transfer_private.portal_records where kind='players' and key=player for update;
  perform 1 from nova_evidence_private.hub_staff where email=actor for share;
  if not nova_evidence_private.can_edit_passport(actor,p) then return '{"error":"access_denied"}';end if;
  if jsonb_typeof(p->'memberIntake') is distinct from 'object' then return '{"error":"passport_missing"}';end if;
  if jsonb_typeof(args->'revision') is distinct from 'number' or (args->>'revision') !~ '^[0-9]{1,15}$'
   or jsonb_typeof(args->'data') is distinct from 'object' then return '{"error":"invalid_details"}';end if;
  if exists(select 1 from jsonb_object_keys(args->'data') k where k not in
   ('squads','coupons','profession','totalHeroPower','winWinUnlocked','preferredLanguage','planning','baseCollection')) then return '{"error":"invalid_details"}';end if;
  if (args->>'revision')::bigint is distinct from (p#>>'{memberIntake,revision}')::bigint then return '{"error":"record_changed"}';end if;
  -- Planning/bases omitted by the editor use the existing preservation logic.
  args:=jsonb_set(args,'{data}',((p->'memberIntake')-'revision'-'updatedAt'-'updatedByRole'-'planning'-'baseCollection')||(args->'data'));
  identity:=jsonb_build_object('leaderEmail',actor);
 end if;
 d:=args->'data';squads:=d->'squads';$new$],
   array[$old$if old-'revision'-'updatedAt'=d then$old$,
    $new$if old-'revision'-'updatedAt'-'updatedByRole'=d then$new$],
   array[$old$d:=d||jsonb_build_object('revision',rev+1,'updatedAt',stamp);$old$,
    $new$d:=d||jsonb_build_object('revision',rev+1,'updatedAt',stamp,'updatedByRole',case when action='hub-passport-save' then 'leadership' else 'member' end);
 if action='hub-passport-save' then
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
  values(actor,action,player,jsonb_build_object('revision',rev+1,'previousRevision',rev,
   'fields',(select coalesce(jsonb_agg(k order by k),'[]') from jsonb_object_keys(d-'revision'-'updatedAt'-'updatedByRole') k where d->k is distinct from old->k)));
 end if;$new$]
  ] loop
   before_text:=pair[1];after_text:=pair[2];
   if (length(definition)-length(replace(definition,before_text,'')))/length(before_text)<>1 then
    raise exception 'Passport editing migration: unexpected intake definition; no changes applied';
   end if;
   definition:=replace(definition,before_text,after_text);
  end loop;
  execute definition;
 end if;
 definition:=pg_get_functiondef('public.nova_manual_accounts(text,jsonb)'::regprocedure);
 if position('hub-passport-save' in definition)=0 then
  before_text:='''hub-squad-history''';
  if (length(definition)-length(replace(definition,before_text,'')))/length(before_text)<>1 then
   raise exception 'Passport editing migration: unexpected account router; no changes applied';
  end if;
  execute replace(definition,before_text,'''hub-squad-history'',''hub-passport-save''');
 end if;
end $patch$;
commit;
