begin;
-- Update only the donation requirement in existing draft and published rules.
-- Keep all other content, translation fields and publication status intact.
do $migration$
declare before_ nova_evidence_private.alliance_guidelines; after_ nova_evidence_private.alliance_guidelines;
 draft_ text; published_ jsonb; translations_ jsonb; mapping jsonb; pair jsonb; lang text; content_ text; scope text;
 rules jsonb:=$rules${"en": [["5,500 donation points daily", "38,500 donation points weekly"], ["5,500 alliance donation points daily", "38,500 alliance donation points per week (Monday–Sunday; 5,500 × 7 days)"]], "ar": [["5,500 نقطة تبرعات يوميًا", "38,500 نقطة تبرعات أسبوعيًا"], ["5,500 نقطة تبرعات للتحالف يوميًا", "38,500 نقطة تبرعات للتحالف أسبوعيًا (من الاثنين إلى الأحد؛ 5,500 × 7 أيام)"]], "de": [["5.500 Spendenpunkte täglich", "38.500 Spendenpunkte pro Woche"], ["Mitglieder müssen täglich mindestens **5.500 Allianzspendenpunkte** beitragen.", "Mitglieder müssen pro Woche mindestens **38.500 Allianzspendenpunkte** beitragen (Montag–Sonntag; 5.500 × 7 Tage)."]], "es": [["5.500 puntos de donación diarios", "38.500 puntos de donación semanales"], ["5.500 puntos de donación a la alianza diarios", "38.500 puntos de donación a la alianza por semana (de lunes a domingo; 5.500 × 7 días)"]], "fr": [["5 500 points de dons par jour", "38 500 points de dons par semaine"], ["5 500 points de dons à l’alliance par jour", "38 500 points de dons à l’alliance par semaine (du lundi au dimanche ; 5 500 × 7 jours)"]], "ko": [["매일 기부 점수 5,500점", "주간 기부 점수 38,500점"], ["매일 최소 5,500점의 연맹 기부 점수", "매주 최소 38,500점의 연맹 기부 점수(월요일~일요일, 5,500 × 7일)"]], "pt": [["5.500 pontos de doação diários", "38.500 pontos de doação semanais"], ["5.500 pontos de doação à aliança por dia", "38.500 pontos de doação à aliança por semana (de segunda a domingo; 5.500 × 7 dias)"]], "vi": [["5.500 điểm quyên góp mỗi ngày", "38.500 điểm quyên góp mỗi tuần"], ["5.500 điểm quyên góp liên minh mỗi ngày", "38.500 điểm quyên góp liên minh mỗi tuần (từ thứ Hai đến Chủ nhật; 5.500 × 7 ngày)"]]}$rules$::jsonb;
begin
 select * into strict before_ from nova_evidence_private.alliance_guidelines where alliance='NvSP' for update;
 draft_:=before_.guidelines;published_:=before_.published;translations_:=before_.translations;
 for lang,mapping in select key,value from jsonb_each(rules) loop
  for pair in select value from jsonb_array_elements(mapping) loop
   if lang='en' then
    if position(pair->>0 in draft_)=0 and position(pair->>1 in draft_)=0 then raise exception 'Donation rule changed in English draft';end if;
    draft_:=replace(draft_,pair->>0,pair->>1);
    content_:=published_->>'guidelines';
    if position(pair->>0 in content_)=0 and position(pair->>1 in content_)=0 then raise exception 'Published English donation rule changed';end if;
    published_:=jsonb_set(published_,'{guidelines}',to_jsonb(replace(content_,pair->>0,pair->>1)));
   end if;
   foreach scope in array array['draft','published'] loop
    content_:=case when scope='draft' then translations_#>>array[lang,'guidelines'] else published_#>>array['translations',lang,'guidelines'] end;
    if content_ is null or (position(pair->>0 in content_)=0 and position(pair->>1 in content_)=0) then raise exception 'Donation rule changed for % %',lang,scope;end if;
    content_:=replace(content_,pair->>0,pair->>1);
    if scope='draft' then translations_:=jsonb_set(translations_,array[lang,'guidelines'],to_jsonb(content_));else published_:=jsonb_set(published_,array['translations',lang,'guidelines'],to_jsonb(content_));end if;
   end loop;
  end loop;
 end loop;
 if (draft_,published_,translations_) is not distinct from (before_.guidelines,before_.published,before_.translations) then return;end if;
 published_:=published_||jsonb_build_object('publishedAt',now());
 update nova_evidence_private.alliance_guidelines set guidelines=draft_,published=published_,translations=translations_,revision=revision+1,updated_at=now(),updated_by='Owner-requested weekly donation policy' where alliance='NvSP' returning * into after_;
 insert into nova_evidence_private.alliance_guidelines_audit(alliance,actor,operation,revision,previous,next)values('NvSP','Owner-requested weekly donation policy','publish',after_.revision,to_jsonb(before_),to_jsonb(after_));
end $migration$;
commit;
