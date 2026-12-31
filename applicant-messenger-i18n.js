import {statusCopy} from './applicant-messenger-status-i18n.js';
import {languageCode} from './hub-i18n-core.mjs?v=3';
export const languageNames={en:'English',ko:'한국어','zh-CN':'简体中文','zh-TW':'繁體中文',vi:'Tiếng Việt',de:'Deutsch',fr:'Français',pt:'Português',es:'Español',ar:'العربية',pl:'Polski'};
const keys=['title','heading','guidance','language','signOut','back','name','search','refresh','loading','copy','unavailable','server','group','noServer','noGroup','preparing','copied','copyHelp','copyTitle','messageLabel','close','signingOut','loadError','accessError','missingMessage','empty','noMatch','count','matching','copyFor'];
const rows={pl:["Wiadomości do kandydatów", "Znajdź kandydata i przekaż mu dalsze kroki.", "Skorzystaj z poniższych danych, aby odpowiedzieć na pytania. Wybierz „Kopiuj wiadomość”, aby skopiować odpowiedź z kodem dostępu. Kandydat potrzebuje go na join1616.com do otwarcia zgłoszenia i sprawdzenia statusu. Powód odrzucenia znajdziesz poniżej. Jeśli go brakuje, skontaktuj się z zespołem transferów.", "Język", "Wyloguj się", "← Centrum transferów", "Nazwa kandydata", "Szukaj kandydatów…", "Odśwież listę", "Wczytywanie kandydatów…", "Kopiuj wiadomość", "Brak wiadomości · zapytaj koordynatora transferów", "Serwer", "Grupa transferowa", "Nie podano", "Brak przydzielonej grupy", "Przygotowywanie wiadomości…", "Skopiowano wiadomość dla {name}. Możesz ją wkleić.", "Zaznacz i skopiuj tę wiadomość, aby wkleić ją do rozmowy.", "Kopiuj wiadomość dla kandydata", "Wiadomość dla kandydata", "Zamknij", "Wylogowywanie…", "Nie udało się wczytać listy kandydatów. Spróbuj ponownie.", "Nie udało się sprawdzić uprawnień. Wyloguj się i zaloguj ponownie.", "Wiadomość jest niedostępna. Odśwież listę lub zapytaj koordynatora transferów.", "Brak kandydatów.", "Nie znaleziono kandydatów o tej nazwie.", "Liczba kandydatów: {count}", "Liczba kandydatów: {count} · „{query}”", "Kopiuj wiadomość dla {name}"],

"zh-CN":[
  "申请人信使",
  "找到申请人。告知他们下一步操作步骤。",
  "请使用以下信息回答申请人的问题。选择“复制消息”即可复制包含申请访问码的回复邮件。申请人需要使用此访问码在 join1616.com 打开申请并查看申请状态。对于被拒的申请，下方会显示已保存的拒签原因。如果未显示拒签原因，请联系转服团队。",
  "语言",
  "登出",
  "← 转服中心",
  "申请人姓名",
  "搜索申请人姓名……",
  "刷新列表",
  "正在加载申请人信息…",
  "复制消息",
  "消息不可用 · 询问转接负责人",
  "服务器",
  "转服组",
  "未提供",
  "未分配组别",
  "正在准备信息……",
  "已复制发送给 {name} 的消息，准备粘贴。",
  "选中并复制此消息，将其粘贴到您的对话中。",
  "复制申请人信息",
  "申请人留言",
  "关闭",
  "正在退出登录……",
  "申请人名单加载失败，请重试。",
  "访问权限验证失败。请退出并重新登录。",
  "该申请人的信息暂不可用。请刷新列表或联系转介人员。",
  "目前尚无人申请。",
  "没有申请人与此姓名匹配。",
  "申请人：{count}",
  "申请人：{count} · “{query}”",
  "复制给{name}的消息"
],
"zh-TW":[
  "申請人信使",
  "找到申請人。告知他們下一步操作步驟。",
  "請使用以下資訊回答申請人的問題。選擇“複製訊息”即可複製包含申請訪問碼的回覆郵件。申請人需要使用此訪問碼在 join1616.com 開啟申請並檢視申請狀態。對於被拒的申請，下方會顯示已儲存的拒籤原因。如果未顯示拒籤原因，請聯絡轉服團隊。",
  "語言",
  "登出",
  "← 轉服中心",
  "申請人姓名",
  "搜尋申請人姓名……",
  "重新整理列表",
  "正在載入申請人資訊…",
  "複製訊息",
  "訊息不可用 · 詢問轉接負責人",
  "伺服器",
  "轉服組",
  "未提供",
  "未分配組別",
  "正在準備資訊……",
  "已複製傳送給 {name} 的訊息，準備貼上。",
  "選中並複製此訊息，將其貼上到您的對話中。",
  "複製申請人資訊",
  "申請人留言",
  "關閉",
  "正在退出登入……",
  "申請人名單載入失敗，請重試。",
  "訪問許可權驗證失敗。請退出並重新登入。",
  "該申請人的資訊暫不可用。請重新整理列表或聯絡轉介人員。",
  "目前尚無人申請。",
  "沒有申請人與此姓名匹配。",
  "申請人：{count}",
  "申請人：{count} · “{query}”",
  "複製給{name}的訊息"
],

 en:['Applicant Messenger','Find an applicant. Share their next step.','Use the information below to answer applicants’ questions. Select “Copy message” to copy a ready-to-send reply containing their application access code. Applicants need this code at join1616.com to open their application and check its status. For rejected applications, the saved reason appears below. If no reason is listed, contact the transfer team.','Language','Sign out','← Transfer Hub','Applicant name','Search applicant names…','Refresh list','Loading applicants…','Copy message','Message unavailable · ask a transfer lead','Server','Transfer group','Not provided','No group assigned','Preparing message…','Message for {name} copied. Ready to paste.','Select and copy this message to paste it into your conversation.','Copy applicant message','Applicant message','Close','Signing out…','Unable to load the applicant list. Please try again.','Access could not be verified. Please sign out and sign in again.','This applicant’s message is unavailable. Refresh the list or ask a transfer lead.','No applicants yet.','No applicants match this name.','Applicants: {count}','Applicants: {count} · “{query}”','Copy message for {name}'],
 de:['Bewerber-Nachrichten','Finde eine Bewerbung. Teile den nächsten Schritt.','Nutze die Informationen unten, um Fragen von Bewerbern zu beantworten. Wähle „Nachricht kopieren“, um eine fertige Antwort mit dem Zugangscode zur Bewerbung zu kopieren. Mit diesem Code können Bewerber ihre Bewerbung auf join1616.com öffnen und den Status prüfen. Bei abgelehnten Bewerbungen wird unten der gespeicherte Grund angezeigt. Ist kein Grund angegeben, frage das Transferteam.','Sprache','Abmelden','← Transfer-Hub','Spielername','Nach Spielernamen suchen…','Liste aktualisieren','Bewerbungen werden geladen…','Nachricht kopieren','Nachricht nicht verfügbar · Transferleitung fragen','Server','Transfergruppe','Nicht angegeben','Keine Gruppe zugewiesen','Nachricht wird vorbereitet…','Nachricht für {name} kopiert. Bereit zum Einfügen.','Markiere und kopiere diese Nachricht, um sie in dein Gespräch einzufügen.','Bewerbernachricht kopieren','Bewerbernachricht','Schließen','Abmeldung läuft…','Die Bewerbungsliste konnte nicht geladen werden. Bitte erneut versuchen.','Der Zugriff konnte nicht bestätigt werden. Bitte abmelden und erneut anmelden.','Die Nachricht ist nicht verfügbar. Aktualisiere die Liste oder frage die Transferleitung.','Noch keine Bewerbungen.','Kein passender Spielername gefunden.','Bewerbungen: {count}','Bewerbungen: {count} · „{query}“','Nachricht für {name} kopieren'],
 fr:['Messagerie des candidats','Trouvez un candidat. Partagez la prochaine étape.','Utilisez les informations ci-dessous pour répondre aux questions des candidats. Sélectionnez « Copier le message » pour copier une réponse prête à envoyer contenant le code d’accès à leur candidature. Les candidats ont besoin de ce code sur join1616.com pour ouvrir leur candidature et consulter son statut. Pour les candidatures refusées, le motif enregistré apparaît ci-dessous. Si aucun motif n’est indiqué, contactez l’équipe de transfert.','Langue','Se déconnecter','← Portail de transfert','Nom du candidat','Rechercher un candidat…','Actualiser la liste','Chargement des candidatures…','Copier le message','Message indisponible · contactez un responsable','Serveur','Groupe de transfert','Non renseigné','Aucun groupe attribué','Préparation du message…','Message pour {name} copié. Prêt à coller.','Sélectionnez et copiez ce message pour le coller dans votre conversation.','Copier le message du candidat','Message du candidat','Fermer','Déconnexion…','Impossible de charger les candidatures. Veuillez réessayer.','L’accès n’a pas pu être vérifié. Déconnectez-vous puis reconnectez-vous.','Ce message est indisponible. Actualisez la liste ou contactez un responsable.','Aucune candidature pour le moment.','Aucun candidat ne correspond à ce nom.','Candidatures : {count}','Candidatures : {count} · « {query} »','Copier le message pour {name}'],
 es:['Mensajes para solicitantes','Encuentra al solicitante. Comparte el siguiente paso.','Usa la información de abajo para responder a las preguntas de los solicitantes. Selecciona «Copiar mensaje» para copiar una respuesta lista para enviar que incluye el código de acceso a su solicitud. Los solicitantes necesitan ese código en join1616.com para abrir su solicitud y consultar su estado. Si la solicitud fue rechazada, el motivo guardado aparecerá abajo. Si no se indica ningún motivo, contacta con el equipo de transferencias.','Idioma','Cerrar sesión','← Portal de transferencias','Nombre del solicitante','Buscar solicitantes…','Actualizar lista','Cargando solicitudes…','Copiar mensaje','Mensaje no disponible · consulta a un responsable','Servidor','Grupo de transferencia','No indicado','Sin grupo asignado','Preparando mensaje…','Mensaje para {name} copiado. Listo para pegar.','Selecciona y copia este mensaje para pegarlo en tu conversación.','Copiar mensaje del solicitante','Mensaje del solicitante','Cerrar','Cerrando sesión…','No se pudo cargar la lista. Vuelve a intentarlo.','No se pudo verificar el acceso. Cierra sesión y vuelve a entrar.','Este mensaje no está disponible. Actualiza la lista o consulta a un responsable.','Aún no hay solicitudes.','Ningún solicitante coincide con este nombre.','Solicitudes: {count}','Solicitudes: {count} · «{query}»','Copiar mensaje para {name}'],
 pt:['Mensagens aos candidatos','Encontre o candidato. Partilhe o próximo passo.','Use as informações abaixo para responder às perguntas dos candidatos. Selecione «Copiar mensagem» para copiar uma resposta pronta a enviar com o código de acesso à candidatura. Os candidatos precisam desse código em join1616.com para abrir a candidatura e consultar o estado. Nas candidaturas recusadas, o motivo guardado aparece abaixo. Se não houver motivo indicado, contacte a equipa de transferência.','Idioma','Terminar sessão','← Portal de transferência','Nome do candidato','Pesquisar candidatos…','Atualizar lista','A carregar candidaturas…','Copiar mensagem','Mensagem indisponível · contacte um responsável','Servidor','Grupo de transferência','Não indicado','Sem grupo atribuído','A preparar mensagem…','Mensagem para {name} copiada. Pronta a colar.','Selecione e copie esta mensagem para a colar na conversa.','Copiar mensagem do candidato','Mensagem do candidato','Fechar','A terminar sessão…','Não foi possível carregar a lista. Tente novamente.','Não foi possível verificar o acesso. Termine a sessão e volte a entrar.','Esta mensagem está indisponível. Atualize a lista ou contacte um responsável.','Ainda não há candidaturas.','Nenhum candidato corresponde a este nome.','Candidaturas: {count}','Candidaturas: {count} · «{query}»','Copiar mensagem para {name}'],
 ko:['신청자 안내','신청자를 찾고 다음 단계를 안내하세요.','아래 정보를 사용해 신청자의 질문에 답하세요. “메시지 복사”를 선택하면 신청서 접근 코드가 포함된 안내 메시지를 복사할 수 있습니다. 신청자는 이 코드를 사용해 join1616.com에서 신청서를 열고 상태를 확인할 수 있습니다. 거절된 신청에는 저장된 거절 사유가 아래에 표시됩니다. 사유가 없다면 이전 담당 팀에 문의하세요.','언어','로그아웃','← 이전 허브','신청자 이름','신청자 이름 검색…','목록 새로고침','신청 목록을 불러오는 중…','메시지 복사','메시지 없음 · 이전 담당자에게 문의','서버','이전 그룹','입력되지 않음','배정된 그룹 없음','메시지 준비 중…','{name}님의 메시지를 복사했습니다. 붙여넣을 수 있습니다.','이 메시지를 선택하고 복사해 대화에 붙여넣으세요.','신청자 메시지 복사','신청자 메시지','닫기','로그아웃 중…','신청 목록을 불러올 수 없습니다. 다시 시도하세요.','접근 권한을 확인할 수 없습니다. 로그아웃한 뒤 다시 로그인하세요.','이 메시지를 사용할 수 없습니다. 목록을 새로고침하거나 이전 담당자에게 문의하세요.','아직 신청자가 없습니다.','이 이름과 일치하는 신청자가 없습니다.','신청자: {count}명','신청자: {count}명 · “{query}”','{name}님의 메시지 복사'],
 vi:['Nhắn tin cho người đăng ký','Tìm người đăng ký. Hướng dẫn bước tiếp theo.','Dùng thông tin bên dưới để trả lời câu hỏi của người đăng ký. Chọn “Sao chép tin nhắn” để sao chép lời nhắn sẵn gửi có mã truy cập đơn đăng ký. Người đăng ký cần mã này tại join1616.com để mở đơn và xem trạng thái. Với đơn bị từ chối, lý do đã lưu sẽ hiển thị bên dưới. Nếu chưa có lý do, hãy liên hệ đội phụ trách chuyển máy chủ.','Ngôn ngữ','Đăng xuất','← Cổng chuyển máy chủ','Tên người đăng ký','Tìm tên người đăng ký…','Làm mới danh sách','Đang tải đơn đăng ký…','Sao chép tin nhắn','Chưa có tin nhắn · hỏi người phụ trách','Máy chủ','Nhóm chuyển máy chủ','Chưa cung cấp','Chưa được xếp nhóm','Đang chuẩn bị tin nhắn…','Đã sao chép tin nhắn cho {name}. Sẵn sàng dán.','Chọn và sao chép tin nhắn này để dán vào cuộc trò chuyện.','Sao chép tin nhắn cho người đăng ký','Tin nhắn cho người đăng ký','Đóng','Đang đăng xuất…','Không tải được danh sách. Vui lòng thử lại.','Không xác minh được quyền truy cập. Vui lòng đăng xuất rồi đăng nhập lại.','Tin nhắn này chưa có. Hãy làm mới danh sách hoặc hỏi người phụ trách.','Chưa có người đăng ký.','Không có người đăng ký khớp với tên này.','Người đăng ký: {count}','Người đăng ký: {count} · “{query}”','Sao chép tin nhắn cho {name}'],
 ar:['مراسلة المتقدمين','ابحث عن المتقدم وشاركه الخطوة التالية.','استخدم المعلومات أدناه للإجابة عن أسئلة المتقدمين. اختر «نسخ الرسالة» لنسخ رد جاهز للإرسال يتضمن رمز الوصول إلى الطلب. يحتاج المتقدم إلى هذا الرمز على join1616.com لفتح طلبه والتحقق من حالته. إذا رُفض الطلب، فسيظهر السبب المحفوظ أدناه. إذا لم يُذكر سبب، فتواصل مع فريق النقل.','اللغة','تسجيل الخروج','العودة إلى بوابة النقل','اسم المتقدم','ابحث عن اسم المتقدم…','تحديث القائمة','جارٍ تحميل الطلبات…','نسخ الرسالة','الرسالة غير متاحة · اسأل مسؤول النقل','الخادم','مجموعة النقل','غير مذكور','لم تُحدَّد مجموعة','جارٍ إعداد الرسالة…','نُسخت الرسالة الخاصة بـ {name}. جاهزة للصق.','حدد هذه الرسالة وانسخها للصقها في المحادثة.','نسخ رسالة المتقدم','رسالة المتقدم','إغلاق','جارٍ تسجيل الخروج…','تعذر تحميل القائمة. حاول مرة أخرى.','تعذر التحقق من صلاحية الوصول. سجّل الخروج ثم سجّل الدخول مجددًا.','رسالة هذا المتقدم غير متاحة. حدّث القائمة أو اسأل مسؤول النقل.','لا توجد طلبات بعد.','لا يوجد متقدم بهذا الاسم.','الطلبات: {count}','الطلبات: {count} · «{query}»','نسخ رسالة {name}']
};
const extraFields={pl:["Obecny lub pierwotny sojusz", "Przewidywany kolor miejsca"],

"zh-CN":[
  "当前/原始联盟",
  "预期席位颜色"
],
"zh-TW":[
  "當前/原始聯盟",
  "預期席位顏色"
],

 en:['Current / original alliance','Anticipated seat colour'],
 de:['Aktuelle / ursprüngliche Allianz','Voraussichtliche Sitzfarbe'],
 fr:['Alliance actuelle / d’origine','Couleur de place estimée'],
 es:['Alianza actual / de origen','Color de plaza estimado'],
 pt:['Aliança atual / de origem','Cor da vaga prevista'],
 ko:['현재 / 원래 연맹','예상 좌석 색상'],
 vi:['Liên minh hiện tại / ban đầu','Màu suất dự kiến'],
 ar:['التحالف الحالي / الأصلي','لون المقعد المتوقع']
};
export function messengerCopy(language='en'){
 const lang=Object.hasOwn(rows,language)?language:'en';
 return {...Object.fromEntries(keys.map((key,i)=>[key,rows[lang][i]])),currentAlliance:extraFields[lang][0],anticipatedSeat:extraFields[lang][1],application:statusCopy(lang)};
}
export function formatCopy(template,values){return template.replace(/\{(\w+)\}/g,(_,key)=>String(values[key]??''));}
export function preferredLanguage(preferences=[]){return preferences.map(languageCode).find(lang=>Object.hasOwn(languageNames,lang))||'en';}
const replies={pl:"Cześć {name}! Na join1616.com możesz edytować zgłoszenie lub sprawdzić jego status. Twój kod dostępu: {code}",

"zh-CN":"您好 {name}，您可以在 join1616.com 编辑您的申请或查看申请状态。请使用您的申请访问码：{code}",
"zh-TW":"您好 {name}，您可以在 join1616.com 編輯您的申請或檢視申請狀態。請使用您的申請訪問碼：{code}",

 en:'Hi {name}, you can edit your application or check its status at join1616.com. Use your application access code: {code}',
 de:'Hallo {name}, du kannst deine Bewerbung auf join1616.com bearbeiten oder ihren Status prüfen. Dein Zugangscode lautet: {code}',
 fr:'Bonjour {name}, vous pouvez modifier votre candidature ou consulter son statut sur join1616.com. Utilisez votre code d’accès : {code}',
 es:'Hola {name}, puedes editar tu solicitud o consultar su estado en join1616.com. Usa tu código de acceso: {code}',
 pt:'Olá {name}, pode editar a candidatura ou consultar o seu estado em join1616.com. Use o código de acesso: {code}',
 ko:'{name}님, join1616.com에서 신청서를 수정하거나 상태를 확인할 수 있습니다. 신청서 접근 코드: {code}',
 vi:'Chào {name}, bạn có thể chỉnh sửa đơn đăng ký hoặc xem trạng thái tại join1616.com. Mã truy cập đơn của bạn: {code}',
 ar:'مرحبًا {name}، يمكنك تعديل طلبك أو التحقق من حالته على join1616.com. استخدم رمز الوصول إلى طلبك: {code}'
};
export function localizedApplicantMessage(applicant,language){
 // Preserve the original text when the server message does not match our contract.
 const code=applicant.message?.match(/For your reference, this code is (1616-[A-Z0-9-]{8,60})$/)?.[1];
 if(!code||language==='en'||!Object.hasOwn(replies,language))return applicant.message;
 return formatCopy(replies[language],{name:applicant.name,code});
}

// Application choices can be saved as locale codes or language names.
export function applicantMessageLanguage(value){
 const key=String(value||'').trim().toLowerCase();
 const aliases={english:'en',korean:'ko',vietnamese:'vi',polish:'pl',german:'de',french:'fr',portuguese:'pt',spanish:'es',arabic:'ar'};
 return aliases[key]||Object.keys(languageNames).find(code=>languageNames[code].toLowerCase()===key)||preferredLanguage([key]);
}
export function applicantLanguageLabel(value){
 const text=String(value||'').trim();
 if(!text||/^(unknown|not specified|none)$/i.test(text))return 'Not specified · English default';
 const code=applicantMessageLanguage(text);
 return code==='en'&&!/^(en([_-].*)?|english)$/i.test(text)?text+' · Messages in English':languageNames[code];
}
