-- Keep existing section numbers and share links intact.
do $levels$
declare
 before_ nova_evidence_private.alliance_guidelines;
 after_ nova_evidence_private.alliance_guidelines;
 changes jsonb := $copy$
 {
  "en":["HQ level 35+","Profession level 100+","HQ and profession levels","NvSP members must have both **HQ level 35 or higher** and **profession level 100 or higher**."],
  "fr":["QG niveau 35 minimum","Profession niveau 100 minimum","Niveaux du QG et de la profession","Les membres de NvSP doivent avoir un **QG de niveau 35 minimum** et une **profession de niveau 100 minimum**."],
  "de":["HQ-Level ab 35","Berufslevel ab 100","HQ- und Berufslevel","NvSP-Mitglieder müssen sowohl **HQ-Level 35** als auch **Berufslevel 100** erreicht haben."],
  "es":["Cuartel general de nivel 35 o superior","Profesión de nivel 100 o superior","Niveles del cuartel general y de la profesión","Los miembros de NvSP deben alcanzar al menos el **nivel 35 del cuartel general** y el **nivel 100 de profesión**."],
  "pt":["QG de nível 35 ou superior","Profissão de nível 100 ou superior","Níveis do QG e da profissão","Os membros da NvSP devem atingir pelo menos o **nível 35 do QG** e o **nível 100 de profissão**."],
  "vi":["Sở chỉ huy từ cấp 35","Nghề nghiệp từ cấp 100","Cấp sở chỉ huy và nghề nghiệp","Thành viên NvSP phải có **sở chỉ huy từ cấp 35** và **nghề nghiệp từ cấp 100**."],
  "ko":["본부 레벨 35 이상","직업 레벨 100 이상","본부 및 직업 레벨","NvSP 연맹원은 **본부 레벨 35 이상**과 **직업 레벨 100 이상**을 모두 충족해야 합니다."],
  "ar":["مستوى المقر 35 على الأقل","مستوى المهنة 100 على الأقل","مستوى المقر والمهنة","يجب أن يستوفي أعضاء NvSP الشرطين معًا، بحيث يكون **مستوى المقر 35 على الأقل** و**مستوى المهنة 100 على الأقل**."],
  "id":["Level markas (HQ) minimal 35","Level profesi minimal 100","Level markas dan profesi","Anggota NvSP wajib memiliki **markas (HQ) minimal level 35** dan **profesi minimal level 100**."],
  "zh-CN":["总部至少 35 级","职业至少 100 级","总部和职业等级","NvSP 成员必须同时满足两项要求，总部等级**至少为 35 级**，职业等级**至少为 100 级**。"],
  "zh-TW":["總部至少 35 級","職業至少 100 級","總部和職業等級","NvSP 成員必須同時符合兩項要求，總部等級**至少為 35 級**，職業等級**至少為 100 級**。"]
 }$copy$::jsonb;
 lang text; wording jsonb; body text; quick text; section_ text; split_at integer;
 next_translations jsonb; publication jsonb;
 actor_ text:='NvSP HQ and profession minimums';
begin
 perform pg_advisory_xact_lock(hashtextextended('alliance-guidelines:NvSP',0));
 select * into before_ from nova_evidence_private.alliance_guidelines where alliance='NvSP' for update;
 if not found or before_.published is null then return; end if;
 publication:=before_.published;
 -- Never overwrite pending edits or publish a draft.
 if before_.translations is distinct from publication->'translations'
    or before_.guidelines is distinct from publication->>'guidelines'
    or before_.guidelines is distinct from publication#>>'{translations,en,guidelines}' then
  raise exception 'Review unpublished NvSP changes before adding member levels';
 end if;
 next_translations:=publication->'translations';
 for lang,wording in select key,value from jsonb_each(changes) loop
  body:=next_translations#>>array[lang,'guidelines'];
  quick:=format(E'\n- **%s**\n- **%s**',wording->>0,wording->>1);
  section_:=format(E'\n\n### %s\n\n%s',wording->>2,wording->>3);
  if strpos(body,quick)>0 and strpos(body,section_)>0 then continue; end if;
  split_at:=strpos(body,E'\n\n### ');
  if body is null or split_at=0 or not starts_with(body,'## ')
     or regexp_count(left(body,split_at-1),E'\n- [*][*]')<>4
     or strpos(body,E'\n### '||(wording->>2)||E'\n')>0 then
   raise exception 'Review NvSP reference structure for %',lang;
  end if;
  body:=left(body,split_at-1)||quick||substr(body,split_at)||section_;
  next_translations:=jsonb_set(next_translations,array[lang,'guidelines'],to_jsonb(body));
 end loop;
 if next_translations=before_.translations then return; end if;
 publication:=publication||jsonb_build_object('publishedAt',now(),'translations',next_translations,
   'guidelines',next_translations#>>'{en,guidelines}');
 update nova_evidence_private.alliance_guidelines set
   guidelines=publication->>'guidelines',translations=next_translations,published=publication,
   revision=revision+1,updated_at=now(),updated_by=actor_
 where alliance='NvSP' returning * into after_;
 insert into nova_evidence_private.alliance_guidelines_audit(alliance,actor,operation,revision,previous,next)
 values('NvSP',actor_,'publish',after_.revision,to_jsonb(before_),to_jsonb(after_));
end $levels$;
