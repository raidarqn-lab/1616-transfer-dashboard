-- Extend the live handlers in place, preserving subsequent auth and Passport patches.
do $lang$
declare
  fn text;
  target regprocedure;
  patch record;
  before_ nova_evidence_private.alliance_guidelines;
  after_ nova_evidence_private.alliance_guidelines;
  additions jsonb := $zh${
  "zh-CN": {
    "introduction": "### 我们的目标\n\nNova Sapphire（NvSP）是以战斗为核心的竞技联盟。我们重视积极参与、团队协作和严格执行战术。\n\n**我们会在泥地作战。**\n\n加入我们不要求你是最强的玩家，但核心成员应当是本服最活跃、最可靠、最投入的一群人。\n\n如果你的日程经常无法配合赛季战斗，NvSP 可能并不适合你。\n\n现实生活优先。我们理解大家在赛季中的空闲时间会有变化。如果成员的出席或参与情况影响联盟目标，管理层可能会请其暂时或长期转往其他联盟。\n\n**加入 NvSP 意味着对团队承担责任，领取奖励只是其中一部分。**",
    "guidelines": "## 规则速览\n\n- **每天至少获得 720 万 VS 积分**，除非管理层另行公布对决策略。\n- **每周至少捐献 35,000 积分**，持续支持联盟发展。\n- **每赛季至少击杀 500,000**，在配合联盟目标的协同作战中完成。\n- **连续 24 小时未上线**可能被直接移出联盟，无须事先书面通知。请尽早告知管理层你的请假安排。\n\n### 1. 联盟对决（VS）\n\n- 除非管理层另有指示，每天联盟对决积分须达到 **720 万（7.2M）**。\n- 根据当周策略，可能需要储备资源、主动控制积分或全力冲分。\n- 即使影响个人排名，也请优先执行管理层公布的策略。\n- 留在钻石联赛需要每个人自律和配合。\n\n### 2. 联盟捐献\n\n- 每周捐献至少 **35,000 联盟捐献积分（周一至周日，5,000 × 7 天）**。\n- 持续捐献是每位成员的基本责任，有助于全盟共同发展。\n\n### 3. 击杀日与护盾\n\n- 击杀日（Buster Day）未在主动战斗时，务必开启护盾。\n- 离线或无法作战时，请确保基地受到保护。\n- 不开盾会威胁蜂巢和队友的安全，可能令整个联盟蒙受损失。\n- 遵守管理层发布的其他护盾指示。\n\n### 4. 蜂巢阵型与站位\n\n- 在联盟基地群（蜂巢）中保持指定位置。\n- 管理层要求保持阵型时，请勿擅自迁移或离开岗位。\n- 完整阵型有助于控制领地、保护蜂巢并防止敌人占位。\n- 擅自迁移或无视站位指示可能受到处罚。\n\n### 5. 尊重与包容\n\n- 无论职级、国籍、背景或个人差异，都应互相尊重。\n- 严禁种族歧视、性别歧视、其他歧视、骚扰和人身攻击。\n- 共同营造让每个人都感到受欢迎、受尊重的环境。\n\n### 6. 沟通与管理\n\n- 欢迎礼貌表达不同意见，提出建设性批评和替代策略。\n- 不得对任何成员（包括 R4 和 R5）恶语相向、侮辱、威胁或骚扰。\n- 可以礼貌质疑决定。战术或联盟决策一旦确定，请全员配合。\n- 管理层有责任清晰沟通、公平处事并听取建设性意见。\n\n**可以有不同意见，请始终互相尊重。**\n\n### 7. 沙漠风暴\n\n- 报名沙漠风暴的成员应准时到场参赛。\n- 报名后未通知或无合理解释便缺席，可能被暂停参加下一周或更长时间的沙漠风暴。\n- 反复缺席可能影响今后的参赛资格和上场机会。\n- 如时间冲突，请尽早告知。\n\n### 8. 活跃度\n\n- **连续 24 小时未上线可能被移出联盟，无须事先书面通知。**\n- 如需请假，请尽量提前告知管理层。\n- 除了登录游戏，还应积极参与，帮助联盟实现目标。\n\n### 9. 赛季击杀目标\n\n- 每位成员每赛季至少完成 **500,000 击杀**。\n- 请积极参与协同作战，争取超越目标。\n- 目标旨在鼓励有效的战斗贡献。避免鲁莽进攻或破坏整体战术。\n\n### 10. 预定战斗与赛季活动\n\n- 参加预定的赛季战斗和联盟集体行动。\n- 遵守作战计划、站位要求和管理层指示。\n- 稳定出席、值得信赖的成员是 NvSP 成功的关键。\n- 长期无法参加活动的成员可能被要求暂时或长期转往其他联盟。\n\n**战力很重要，稳定参与、可靠配合才能让联盟取得成功。**\n\n### 11. 联盟通知\n\n- 请在手机上开启联盟公告通知。\n- 每位成员都应主动了解战斗时间、战术指示和联盟重要消息。\n- 错过公告并不自动免除遵守已发布指示的责任。\n\n### 12. Discord 与语音\n\n- 强烈建议所有成员加入联盟 Discord 服务器，获取重要消息、参与计划和协调行动。\n- 条件允许时，请在战斗中加入 Discord 语音。\n- 语音有助于团队配合，加快战场反应。\n- 我们理解并非每个人都能随时使用语音。\n\n---\n\n## 责任与处罚\n\n未尽成员义务或违反规则时，管理层可根据情节采取以下措施：\n\n- 降低联盟职级。\n- 暂时或永久取消列车轮值资格。\n- 在游戏机制允许的情况下，限制或取消赛季奖励。\n- 限制其他联盟福利和特权。\n- 暂时或较长期禁止参加沙漠风暴。\n- 暂时转往其他联盟。\n- 严重或屡次违规者可能被移出 NvSP。\n\n管理层会酌情考虑个人情况。屡次违规、故意无视指示或严重损害联盟利益时，可能立即采取行动。\n\n**我们的目标是鼓励大家承担责任并作出改进。**\n\n---\n\n## 表彰与联盟文化\n\nNova Sapphire 会表彰和奖励持续为团队成功作出贡献的成员。我们珍视以下表现：\n\n- 在联盟需要时到场。\n- 无论队友战力高低，都愿意伸出援手。\n- 帮助他人学习、改进和成长。\n- 即使需要个人付出，也愿意执行团队策略。\n- 无论胜负都保持积极态度。\n- 主动承担责任，为联盟多做一步。\n\n**我们看重努力、担当、尊重和团队优先的精神。无需事事完美。**\n\n### 我们的标准\n\n**你不必是最强的玩家。请准时到场、配合团队，做值得信赖的队友。**\n\n---\n\n## 公平、灵活处理与个人情况\n\n- **及时沟通。** 无法参战、暂时不能上线或难以达标时，请尽早告知管理层。\n- **可酌情例外处理。** 对临时困难，尤其是提前说明的情况，管理层可给予合理宽限。\n- **保持一致。** 是否例外将综合考虑个人情况、历史参与度、沟通情况和对联盟目标的影响。\n- **公平并不意味着处理方式完全相同。** 情况各异，处理方式可以不同，但决定应遵循一致原则。\n- **临时转盟未必是处罚。** 日程有变时，成员可能会被请往其他联盟，待能恢复活动后再回来。\n- **长期不参与和偶尔缺席有区别。** 持续忽视责任且不沟通的成员，不能期待与真诚努力的成员获得同样的宽限。\n\n**我们会尽力理解每个人的处境。公平也意味着尊重始终为团队到场的成员所付出的时间、努力和牺牲。**"
  },
  "zh-TW": {
    "introduction": "### 我們的目標\n\nNova Sapphire（NvSP）是以戰鬥為核心的競技聯盟。我們重視積極參與、團隊協作和嚴格執行戰術。\n\n**我們會在泥地作戰。**\n\n加入我們不要求你是最強的玩家，但核心成員應當是本服最活躍、最可靠、最投入的一群人。\n\n如果你的日程經常無法配合賽季戰鬥，NvSP 可能並不適合你。\n\n現實生活優先。我們理解大家在賽季中的空閒時間會有變化。如果成員的出席或參與情況影響聯盟目標，管理層可能會請其暫時或長期轉往其他聯盟。\n\n**加入 NvSP 意味著對團隊承擔責任，領取獎勵只是其中一部分。**",
    "guidelines": "## 規則速覽\n\n- **每天至少獲得 720 萬 VS 積分**，除非管理層另行公佈對決策略。\n- **每週至少捐獻 35,000 積分**，持續支援聯盟發展。\n- **每賽季至少擊殺 500,000**，在配合聯盟目標的協同作戰中完成。\n- **連續 24 小時未上線**可能被直接移出聯盟，無須事先書面通知。請儘早告知管理層你的請假安排。\n\n### 1. 聯盟對決（VS）\n\n- 除非管理層另有指示，每天聯盟對決積分須達到 **720 萬（7.2M）**。\n- 根據當週策略，可能需要儲備資源、主動控制積分或全力衝分。\n- 即使影響個人排名，也請優先執行管理層公佈的策略。\n- 留在鑽石聯賽需要每個人自律和配合。\n\n### 2. 聯盟捐獻\n\n- 每週捐獻至少 **35,000 聯盟捐獻積分（週一至週日，5,000 × 7 天）**。\n- 持續捐獻是每位成員的基本責任，有助於全盟共同發展。\n\n### 3. 擊殺日與護盾\n\n- 擊殺日（Buster Day）未在主動戰鬥時，務必開啟護盾。\n- 離線或無法作戰時，請確保基地受到保護。\n- 不開盾會威脅蜂巢和隊友的安全，可能令整個聯盟蒙受損失。\n- 遵守管理層釋出的其他護盾指示。\n\n### 4. 蜂巢陣型與站位\n\n- 在聯盟基地群（蜂巢）中保持指定位置。\n- 管理層要求保持陣型時，請勿擅自遷移或離開崗位。\n- 完整陣型有助於控制領地、保護蜂巢並防止敵人佔位。\n- 擅自遷移或無視站位指示可能受到處罰。\n\n### 5. 尊重與包容\n\n- 無論職級、國籍、背景或個人差異，都應互相尊重。\n- 嚴禁種族歧視、性別歧視、其他歧視、騷擾和人身攻擊。\n- 共同營造讓每個人都感到受歡迎、受尊重的環境。\n\n### 6. 溝通與管理\n\n- 歡迎禮貌表達不同意見，提出建設性批評和替代策略。\n- 不得對任何成員（包括 R4 和 R5）惡語相向、侮辱、威脅或騷擾。\n- 可以禮貌質疑決定。戰術或聯盟決策一旦確定，請全員配合。\n- 管理層有責任清晰溝通、公平處事並聽取建設性意見。\n\n**可以有不同意見，請始終互相尊重。**\n\n### 7. 沙漠風暴\n\n- 報名沙漠風暴的成員應準時到場參賽。\n- 報名後未通知或無合理解釋便缺席，可能被暫停參加下一週或更長時間的沙漠風暴。\n- 反覆缺席可能影響今後的參賽資格和上場機會。\n- 如時間衝突，請儘早告知。\n\n### 8. 活躍度\n\n- **連續 24 小時未上線可能被移出聯盟，無須事先書面通知。**\n- 如需請假，請儘量提前告知管理層。\n- 除了登入遊戲，還應積極參與，幫助聯盟實現目標。\n\n### 9. 賽季擊殺目標\n\n- 每位成員每賽季至少完成 **500,000 擊殺**。\n- 請積極參與協同作戰，爭取超越目標。\n- 目標旨在鼓勵有效的戰鬥貢獻。避免魯莽進攻或破壞整體戰術。\n\n### 10. 預定戰鬥與賽季活動\n\n- 參加預定的賽季戰鬥和聯盟集體行動。\n- 遵守作戰計劃、站位要求和管理層指示。\n- 穩定出席、值得信賴的成員是 NvSP 成功的關鍵。\n- 長期無法參加活動的成員可能被要求暫時或長期轉往其他聯盟。\n\n**戰力很重要，穩定參與、可靠配合才能讓聯盟取得成功。**\n\n### 11. 聯盟通知\n\n- 請在手機上開啟聯盟公告通知。\n- 每位成員都應主動了解戰鬥時間、戰術指示和聯盟重要訊息。\n- 錯過公告並不自動免除遵守已釋出指示的責任。\n\n### 12. Discord 與語音\n\n- 強烈建議所有成員加入聯盟 Discord 伺服器，獲取重要訊息、參與計劃和協調行動。\n- 條件允許時，請在戰鬥中加入 Discord 語音。\n- 語音有助於團隊配合，加快戰場反應。\n- 我們理解並非每個人都能隨時使用語音。\n\n---\n\n## 責任與處罰\n\n未盡成員義務或違反規則時，管理層可根據情節採取以下措施：\n\n- 降低聯盟職級。\n- 暫時或永久取消列車輪值資格。\n- 在遊戲機制允許的情況下，限制或取消賽季獎勵。\n- 限制其他聯盟福利和特權。\n- 暫時或較長期禁止參加沙漠風暴。\n- 暫時轉往其他聯盟。\n- 嚴重或屢次違規者可能被移出 NvSP。\n\n管理層會酌情考慮個人情況。屢次違規、故意無視指示或嚴重損害聯盟利益時，可能立即採取行動。\n\n**我們的目標是鼓勵大家承擔責任並作出改進。**\n\n---\n\n## 表彰與聯盟文化\n\nNova Sapphire 會表彰和獎勵持續為團隊成功作出貢獻的成員。我們珍視以下表現：\n\n- 在聯盟需要時到場。\n- 無論隊友戰力高低，都願意伸出援手。\n- 幫助他人學習、改進和成長。\n- 即使需要個人付出，也願意執行團隊策略。\n- 無論勝負都保持積極態度。\n- 主動承擔責任，為聯盟多做一步。\n\n**我們看重努力、擔當、尊重和團隊優先的精神。無需事事完美。**\n\n### 我們的標準\n\n**你不必是最強的玩家。請準時到場、配合團隊，做值得信賴的隊友。**\n\n---\n\n## 公平、靈活處理與個人情況\n\n- **及時溝通。** 無法參戰、暫時不能上線或難以達標時，請儘早告知管理層。\n- **可酌情例外處理。** 對臨時困難，尤其是提前說明的情況，管理層可給予合理寬限。\n- **保持一致。** 是否例外將綜合考慮個人情況、歷史參與度、溝通情況和對聯盟目標的影響。\n- **公平並不意味著處理方式完全相同。** 情況各異，處理方式可以不同，但決定應遵循一致原則。\n- **臨時轉盟未必是處罰。** 日程有變時，成員可能會被請往其他聯盟，待能恢復活動後再回來。\n- **長期不參與和偶爾缺席有區別。** 持續忽視責任且不溝通的成員，不能期待與真誠努力的成員獲得同樣的寬限。\n\n**我們會盡力理解每個人的處境。公平也意味著尊重始終為團隊到場的成員所付出的時間、努力和犧牲。**"
  }
}$zh$::jsonb;
begin
  for patch in select * from (values
    ('nova_evidence_private.member_intake_action(text,jsonb)', $old$'en','ar','fr','de','es','pt','ko','vi','id'$old$, $new$'en','ar','fr','de','es','pt','ko','vi','id','zh-CN','zh-TW'$new$),
    ('nova_evidence_private.alliance_guidelines_store(text,jsonb)', $old$'en','es','pt','fr','ar','vi','ko','de','id'$old$, $new$'en','es','pt','fr','ar','vi','ko','de','id','zh-CN','zh-TW'$new$),
    ('nova_evidence_private.alliance_guidelines_store(text,jsonb)', $old$lang<>'id' or home='NvSP'$old$, $new$lang not in ('id','zh-CN','zh-TW') or home='NvSP'$new$),
    ('public.record_website_event(jsonb)', $old$'unknown','en','fr','de','es','pt','ko','vi','ar'$old$, $new$'unknown','en','fr','de','es','pt','ko','vi','ar','zh-CN','zh-TW'$new$),
    ('transfer_private.ensure_applicant_confirmation(text,text)', $old$'en','de','pt','fr','es','ko','vi','ar'$old$, $new$'en','de','pt','fr','es','ko','vi','ar','zh-CN','zh-TW'$new$)
  ) as changes(signature, original, replacement) loop
    target := patch.signature::regprocedure;
    fn := pg_get_functiondef(target);
    if strpos(fn,patch.replacement)=0 then
      if strpos(fn,patch.original)=0 then raise exception 'Unexpected language validator in %',target; end if;
      execute replace(fn,patch.original,patch.replacement);
    end if;
  end loop;
  alter table transfer_private.website_events drop constraint website_events_language_check;
  alter table transfer_private.website_events add constraint website_events_language_check
    check(language in ('unknown','en','fr','de','es','pt','ko','vi','ar','zh-CN','zh-TW'));

  perform pg_advisory_xact_lock(hashtextextended('alliance-guidelines:NvSP',0));
  select * into before_ from nova_evidence_private.alliance_guidelines where alliance='NvSP' for update;
  if not found or before_.published is null then return; end if;
  if (before_.published->'translations') ?& array['zh-CN','zh-TW'] then return; end if;
  if md5((before_.published#>'{translations,en}')::text) is distinct from 'a347e2a1449d29c504895894f4f1df37' then
    raise exception 'Published English rules changed. Review Chinese translation.';
  end if;
  -- Only seed a matching draft. No draft content enters the publication.
  update nova_evidence_private.alliance_guidelines set
    published=jsonb_set(published,'{translations}',additions || (published->'translations'))||jsonb_build_object('publishedAt',now()),
    translations=case when translations->'en'=published#>'{translations,en}'
                      then additions || translations else translations end,
    revision=revision+1,updated_at=now(),updated_by='Passport Chinese translation'
  where alliance='NvSP' returning * into after_;
  insert into nova_evidence_private.alliance_guidelines_audit(alliance,actor,operation,revision,previous,next)
  values('NvSP','Passport Chinese translation','publish',after_.revision,to_jsonb(before_),to_jsonb(after_));
end $lang$;
