-- Train-only exceptions, keyed by stable player ID. Missing keys follow live R4/R3+ status.
alter table nova_evidence_private.train_settings add column if not exists leadership_overrides jsonb not null default '{}';

-- Preserve the existing authorization, VIP, attendance and history logic.
do $train$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 part text[];
begin
 if strpos(src,'leadershipOverrides')>0 then return;end if;
 foreach part slice 1 in array array[
  array[$a$declare actor text:=$a$,$b$declare leaders jsonb; actor text:=$b$],
  array[$a$select cooldown_days,revision into cd,settings_revision from nova_evidence_private.train_settings$a$,
        $b$select cooldown_days,revision,leadership_overrides into cd,settings_revision,leaders from nova_evidence_private.train_settings$b$],
  array[$a$update nova_evidence_private.train_settings set cooldown_days=new_cd,revision=revision+1 where id=true;$a$,
        $b$if args->'settings' ? 'leadershipOverrides' then
   if jsonb_typeof(args#>'{settings,leadershipOverrides}') is distinct from 'object' then raise exception 'Invalid Leadership Rotation';end if;
   if exists (
    select 1 from jsonb_each(args#>'{settings,leadershipOverrides}') opt
    where jsonb_typeof(opt.value)<>'boolean' or not exists(
     select 1 from transfer_private.portal_records m where m.kind='players' and m.key=opt.key and nova_evidence_private.is_current_nvsp(m.payload))
   ) then raise exception 'Choose current NvSP members for Leadership Rotation';end if;
  end if;
  update nova_evidence_private.train_settings set cooldown_days=new_cd,revision=revision+1,
   leadership_overrides=coalesce(args#>'{settings,leadershipOverrides}',leaders) where id=true;$b$],
  array[$a$jsonb_build_object('before',cd,'after',new_cd,$a$,
        $b$jsonb_build_object('before',cd,'after',new_cd,'previousRotation',leaders,'leadershipOverrides',coalesce(args#>'{settings,leadershipOverrides}',leaders),$b$],
  array[$a$'settingsRevision',settings_revision+1$a$,$b$'leadershipOverrides',coalesce(args#>'{settings,leadershipOverrides}',leaders),'settingsRevision',settings_revision+1$b$],
  array[$a$'settingsRevision',settings_revision,'trainSlots'$a$,$b$'leadershipOverrides',leaders,'settingsRevision',settings_revision,'trainSlots'$b$],
  array[$a$select cooldown_days into cd from nova_evidence_private.train_settings where id=true;$a$,
        $b$select cooldown_days,leadership_overrides into cd,leaders from nova_evidence_private.train_settings where id=true for share;$b$],
  array[$a$(p->>'allianceRank'='R4' or nova_evidence_private.has_r3_plus(k,p->>'allianceRank'))$a$,
        $b$coalesce((leaders->>k)::boolean,p->>'allianceRank'='R4' or nova_evidence_private.has_r3_plus(k,p->>'allianceRank'),false)$b$],
  array[$a$(p->>'allianceRank' is distinct from 'R4' and not nova_evidence_private.has_r3_plus(k,p->>'allianceRank'))$a$,
        $b$not coalesce((leaders->>k)::boolean,p->>'allianceRank'='R4' or nova_evidence_private.has_r3_plus(k,p->>'allianceRank'),false)$b$],
  array['Current R4s cannot conduct the Alliance Rotation Train','Leadership Rotation members cannot conduct the Alliance Rotation Train'],
  array['This member conducts through the weekend R4 Awards rotation','This member conducts through the Leadership Rotation'],
  array['Weekend Awards trains require an R4','Choose a Leadership Rotation member for weekend Awards trains']
 ] loop
  if strpos(src,part[1])=0 then raise exception 'Review train store before applying Leadership Rotation: %',part[1];end if;
  src:=replace(src,part[1],part[2]);
 end loop;
 execute src;
end $train$;
