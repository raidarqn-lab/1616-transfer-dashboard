-- Keep the existing 90% / 150% donation scale and the existing VS cutoff.
-- Only replace the two expected expressions in the current live calculator.
select pg_advisory_xact_lock(1616,226);
do $avr$
declare
 def text:=pg_get_functiondef('nova_evidence_private.avr_compute(date,text,boolean,jsonb)'::regprocedure);
 old_curve text:='13.5*least(v/38500,1)+1.5*greatest(0,least((v-38500)/19250,1))';
 new_curve text:='13.5*least(v/35000,1)+1.5*greatest(0,least((v-35000)/17500,1))';
 old_limit text:='metric=''donations'' and v<38500';
 new_limit text:='metric=''donations'' and v<35000';
begin
 if position(new_curve in def)>0 and position(new_limit in def)>0 then return; end if;
 if position(old_curve in def)=0 or position(old_limit in def)=0 then
   raise exception 'Unexpected AVR donation policy';
 end if;
 execute replace(replace(def,old_curve,new_curve),old_limit,new_limit);
end $avr$;

-- Update only the donation requirement in existing draft and published rules.
-- Keep all other content, translation fields and publication status intact.
do $migration$
declare before_ nova_evidence_private.alliance_guidelines; after_ nova_evidence_private.alliance_guidelines;
 draft_ text; published_ jsonb; translations_ jsonb; mapping jsonb; pair jsonb; lang text; content_ text; scope text;
 rules jsonb:=$rules${"en": [["38,500 donation points weekly", "35,000 donation points weekly"], ["38,500 alliance donation points per week (Monday–Sunday; 5,500 × 7 days)", "35,000 alliance donation points per week (Monday–Sunday; 5,000 × 7 days)"]], "ar": [["38,500 نقطة تبرعات أسبوعيًا", "35,000 نقطة تبرعات أسبوعيًا"], ["38,500 نقطة تبرعات للتحالف أسبوعيًا (من الاثنين إلى الأحد؛ 5,500 × 7 أيام)", "35,000 نقطة تبرعات للتحالف أسبوعيًا (من الاثنين إلى الأحد؛ 5,000 × 7 أيام)"]], "de": [["38.500 Spendenpunkte pro Woche", "35.000 Spendenpunkte pro Woche"], ["Mitglieder müssen pro Woche mindestens **38.500 Allianzspendenpunkte** beitragen (Montag–Sonntag; 5.500 × 7 Tage).", "Mitglieder müssen pro Woche mindestens **35.000 Allianzspendenpunkte** beitragen (Montag–Sonntag; 5.000 × 7 Tage)."]], "es": [["38.500 puntos de donación semanales", "35.000 puntos de donación semanales"], ["38.500 puntos de donación a la alianza por semana (de lunes a domingo; 5.500 × 7 días)", "35.000 puntos de donación a la alianza por semana (de lunes a domingo; 5.000 × 7 días)"]], "fr": [["38 500 points de dons par semaine", "35 000 points de dons par semaine"], ["38 500 points de dons à l’alliance par semaine (du lundi au dimanche ; 5 500 × 7 jours)", "35 000 points de dons à l’alliance par semaine (du lundi au dimanche ; 5 000 × 7 jours)"]], "ko": [["주간 기부 점수 38,500점", "주간 기부 점수 35,000점"], ["매주 최소 38,500점의 연맹 기부 점수(월요일~일요일, 5,500 × 7일)", "매주 최소 35,000점의 연맹 기부 점수(월요일~일요일, 5,000 × 7일)"]], "pt": [["38.500 pontos de doação semanais", "35.000 pontos de doação semanais"], ["38.500 pontos de doação à aliança por semana (de segunda a domingo; 5.500 × 7 dias)", "35.000 pontos de doação à aliança por semana (de segunda a domingo; 5.000 × 7 dias)"]], "vi": [["38.500 điểm quyên góp mỗi tuần", "35.000 điểm quyên góp mỗi tuần"], ["38.500 điểm quyên góp liên minh mỗi tuần (từ thứ Hai đến Chủ nhật; 5.500 × 7 ngày)", "35.000 điểm quyên góp liên minh mỗi tuần (từ thứ Hai đến Chủ nhật; 5.000 × 7 ngày)"]]}$rules$::jsonb;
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
 update nova_evidence_private.alliance_guidelines set guidelines=draft_,published=published_,translations=translations_,revision=revision+1,updated_at=now(),updated_by='NvSP weekly donation minimum 35000' where alliance='NvSP' returning * into after_;
 insert into nova_evidence_private.alliance_guidelines_audit(alliance,actor,operation,revision,previous,next)values('NvSP','NvSP weekly donation minimum 35000','publish',after_.revision,to_jsonb(before_),to_jsonb(after_));
end $migration$;
