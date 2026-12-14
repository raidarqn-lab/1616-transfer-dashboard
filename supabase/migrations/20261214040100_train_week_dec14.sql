-- Owner-confirmed Dec 14–20 publication. Do not overwrite concurrent edits.
do $schedule$
declare leader_keys jsonb:='[]'; old_leaders jsonb; t nova_evidence_private.train_weeks; changed jsonb; r jsonb; i int; n text; k text; who constant text:='Codex · requested schedule update'; w date:='2026-12-14'; cd int; leaders jsonb;
begin
 perform pg_advisory_xact_lock(1616,2727);
 select cooldown_days,leadership_overrides into strict cd,leaders from nova_evidence_private.train_settings where id for share;
 select * into strict t from nova_evidence_private.train_weeks where week=w for update;
 if exists(select from nova_evidence_private.train_audit where week=w and author=who and details->>'request'='dec14-2026-v1') then return;end if;
 if t.revision<>10 or t.draft is distinct from t.published or jsonb_array_length(t.published->'rows')<>14 then raise exception 'Schedule changed';end if;
 changed:=t.published;
 -- Resolve the supplied aliases once. Future name changes retain their place.
 old_leaders:=leaders;
 foreach n in array array['Fritz is Back','extrageneity','COL Geo222','Sämanta','NikkiH86','Scalyharry','RaidARQN',
   'Sunnyharry','LinschXx','Rubix003','JaynaTanaka','Lottikarott','Glass House','미스터MM'] loop
  select key into strict k from transfer_private.portal_records where kind='players' and payload->>'name'=n and nova_evidence_private.is_current_nvsp(payload);
  leader_keys:=leader_keys||to_jsonb(k);
 end loop;
 -- Include the R5 and the two confirmed R3 exceptions. Leave rank defaults intact.
 leaders:=leaders||jsonb_build_object(leader_keys->>1,true,leader_keys->>12,true,leader_keys->>13,true);
 if (select count(*) from transfer_private.portal_records p where kind='players' and nova_evidence_private.is_current_nvsp(payload)
  and coalesce((leaders->>p.key)::boolean,p.payload->>'allianceRank'='R4' or nova_evidence_private.has_r3_plus(p.key,p.payload->>'allianceRank'),false))<>14
 then raise exception 'Review weekend roster changes';end if;
 update nova_evidence_private.train_settings set leadership_order=leader_keys,leadership_overrides=leaders,revision=revision+1 where id;
 insert into nova_evidence_private.train_audit(author,operation,details)
 values(who,'settings',jsonb_build_object('previousRotation',old_leaders,'leadershipOverrides',leaders,'leadershipOrder',leader_keys));
 for i in 0..13 loop
  r:=t.published->'rows'->i;
  if r->>'status'<>'scheduled' or (r->>'day')::int<>i/2 or (r->>'slot')::int<>1+i%2 or r->>'vipName'<>'Fritz is Back' then raise exception 'Check current schedule';end if;
  n:=(array['COL Geo222','R i k a','Lord Voldemort7','Black Kais3r','Dookykid','BoomSab',null,'Cērbērus','MWgas','ஐଓCell ෆஐଓ','Lottikarott','Cheengchu','Glass House','CK 씨케이 斯基'])[i+1];
  if n is null then
   if nullif(r->>'playerKey','') is not null or r->>'award'<>'Dice Roll' then raise exception 'Check Dice';end if;
   continue;
  end if;
  select key into strict k from transfer_private.portal_records p where kind='players' and p.payload->>'name'=n and nova_evidence_private.is_current_nvsp(p.payload)
   and (case when i%2=0 and i<10 then true else coalesce((leaders->>p.key)::boolean,p.payload->>'allianceRank'='R4' or nova_evidence_private.has_r3_plus(p.key,p.payload->>'allianceRank'),false)=(i%2=0) end);
  if i%2=0 and i<10 and exists(select from nova_evidence_private.train_combined_history(current_date) h where h->>'playerKey'=k and (h->>'slot')::int=1 and extract(isodow from (h->>'date')::date)<=5 and h->>'status' in ('scheduled','completed','recorded') and (h->>'week')::date is distinct from w and abs((h->>'date')::date-(w+i/2))<cd) then raise exception 'Awards cooldown for %',n;end if;
  if i in (4,8) then r:=(r-'selectionSource')||jsonb_build_object('award','Alliance Standout','reason','Meteorite Ranking');end if;
  if i=12 then r:=r||jsonb_build_object('award','Leadership Rotation','reason','Leadership Rotation');end if;
  r:=r||jsonb_build_object('playerKey',k,'name',n);
  changed:=jsonb_set(changed,array['rows',i::text],r);
 end loop;
 update nova_evidence_private.train_weeks set draft=changed,published=changed,revision=revision+1,author=who,updated_at=now() where week=w;
 insert into nova_evidence_private.train_audit(week,author,operation,details) values(w,who,'train-publish',jsonb_build_object('request','dec14-2026-v1','before',to_jsonb(t),'after',changed));
end $schedule$;
