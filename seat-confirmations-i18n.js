import {messengerCopy} from './applicant-messenger-i18n.js?v=zh-1';
const keys=['title','guidance','all','unconfirmed','confirmed','seat','by','chooseSeat','chooseName','save','saved','saving','pending','empty','dirty','savedNotice','changed','invalidConfirmer','capacity','unavailable','legacy','loadError'];
const rows={pl:["Potwierdzenia miejsc siedzących","Potwierdź kolor siedzenia graczem, wybierz go poniżej, wybierz nazwę i zapisz.","Wszystko","Niepotwierdzone","Potwierdzone","Kolor siedzenia","Potwierdzone przez","Wybierz miejsce","Imię i nazwisko","Zapisz","Zapisano","Zapisywanie informacji","Niepotwierdzone","Żaden kandydat nie pasuje do tego widoku.","Niezapisane zmiany","Potwierdzenie siedzenia zachowane.","Ten wnioskodawca zmienił. Odśwież listę przed zapisaniem.","Ten potwierdzenie jest już niedostępny. Odśwież listę.","Nie ma miejsc tego koloru, lub możliwości wymagają aktualizacji. Skontaktuj się z zespołem transferowym.","Wnioskodawca ten nie jest już dostępny do potwierdzenia.","Poprzednio potwierdzone przez {name}","Nie można wczytać potwierdzenia fotela. Proszę spróbować ponownie."],

"zh-CN":[
  "席位确认",
  "与玩家确认席位颜色，在下方选择，选择您的姓名，然后保存。",
  "全部",
  "未确认",
  "确认的",
  "席位颜色",
  "已确认",
  "选择席位",
  "你的名字……",
  "保存",
  "已保存",
  "保存…",
  "尚未确认",
  "没有申请人符合此观点。",
  "未保存的更改",
  "席位确认已保存。",
  "该申请人信息已更改。请刷新列表后再保存。",
  "此确认工具已失效。请刷新列表。",
  "目前没有此颜色的席位可用，或者席位容量需要更新。请联系转机团队。",
  "该申请人已无法进行身份确认。",
  "此前已由{name}确认",
  "席位确认信息无法加载，请稍后再试。"
],
"zh-TW":[
  "席位確認",
  "與玩家確認席位顏色，在下方選擇，選擇您的姓名，然後儲存。",
  "全部",
  "未確認",
  "確認的",
  "席位顏色",
  "已確認",
  "選擇席位",
  "你的名字……",
  "儲存",
  "已儲存",
  "儲存…",
  "尚未確認",
  "沒有申請人符合此觀點。",
  "未儲存的更改",
  "席位確認已儲存。",
  "該申請人資訊已更改。請重新整理列表後再儲存。",
  "此確認工具已失效。請重新整理列表。",
  "目前沒有此顏色的席位可用，或者席位容量需要更新。請聯絡轉機團隊。",
  "該申請人已無法進行身份確認。",
  "此前已由{name}確認",
  "席位確認資訊無法載入，請稍後再試。"
],

 en:['Seat confirmations','Confirm the seat colour with the player, select it below, choose your name, and save.','All','Unconfirmed','Confirmed','Seat colour','Confirmed by','Choose seat','Your name…','Save','Saved','Saving…','Not confirmed','No applicants match this view.','Unsaved changes','Seat confirmation saved.','This applicant changed. Refresh the list before saving.','This confirmer is no longer available. Refresh the list.','No seats of this colour are available, or capacities need updating. Contact the transfer team.','This applicant is no longer available for confirmation.','Previously confirmed by {name}','Unable to load seat confirmations. Please try again.'],
 de:['Sitzbestätigungen','Bestätige die Sitzfarbe mit dem Spieler, wähle sie und deinen Namen aus und speichere.','Alle','Unbestätigt','Bestätigt','Sitzfarbe','Bestätigt von','Sitz wählen','Dein Name…','Speichern','Gespeichert','Speichern…','Nicht bestätigt','Keine passenden Bewerbungen.','Ungespeicherte Änderungen','Sitzbestätigung gespeichert.','Diese Bewerbung wurde geändert. Aktualisiere die Liste vor dem Speichern.','Diese Person ist nicht mehr verfügbar. Aktualisiere die Liste.','Keine Sitze dieser Farbe verfügbar oder Kapazitäten müssen aktualisiert werden. Frage das Transferteam.','Diese Bewerbung kann nicht mehr bestätigt werden.','Zuvor bestätigt von {name}','Sitzbestätigungen konnten nicht geladen werden. Bitte erneut versuchen.'],
 fr:['Confirmation des places','Confirmez la couleur avec le joueur, sélectionnez-la, choisissez votre nom et enregistrez.','Tous','Non confirmés','Confirmés','Couleur','Confirmé par','Choisir','Votre nom…','Enregistrer','Enregistré','Enregistrement…','Non confirmé','Aucun candidat ne correspond.','Modifications non enregistrées','Confirmation enregistrée.','Cette candidature a changé. Actualisez la liste avant d’enregistrer.','Cette personne n’est plus disponible. Actualisez la liste.','Aucune place de cette couleur disponible ou capacités à mettre à jour. Contactez l’équipe.','Cette candidature ne peut plus être confirmée.','Confirmé précédemment par {name}','Impossible de charger les confirmations. Réessayez.'],
 es:['Confirmación de plazas','Confirma el color con el jugador, selecciónalo, elige tu nombre y guarda.','Todos','Sin confirmar','Confirmados','Color','Confirmado por','Elegir plaza','Tu nombre…','Guardar','Guardado','Guardando…','Sin confirmar','No hay solicitudes que coincidan.','Cambios sin guardar','Confirmación guardada.','La solicitud ha cambiado. Actualiza la lista antes de guardar.','Esta persona ya no está disponible. Actualiza la lista.','No quedan plazas de este color o hay que actualizar la capacidad. Contacta con el equipo.','Esta solicitud ya no se puede confirmar.','Confirmado anteriormente por {name}','No se pudieron cargar las confirmaciones. Inténtalo de nuevo.'],
 pt:['Confirmação de vagas','Confirme a cor com o jogador, selecione-a, escolha o seu nome e guarde.','Todos','Não confirmados','Confirmados','Cor da vaga','Confirmado por','Escolher vaga','O seu nome…','Guardar','Guardado','A guardar…','Não confirmado','Nenhuma candidatura corresponde.','Alterações por guardar','Confirmação guardada.','Esta candidatura mudou. Atualize a lista antes de guardar.','Esta pessoa já não está disponível. Atualize a lista.','Não há vagas desta cor ou é necessário atualizar a capacidade. Contacte a equipa.','Esta candidatura já não pode ser confirmada.','Confirmado anteriormente por {name}','Não foi possível carregar as confirmações. Tente novamente.'],
 ko:['좌석 확정','플레이어에게 좌석 색상을 확인한 뒤 색상과 본인 이름을 선택하고 저장하세요.','전체','미확정','확정','좌석 색상','확인 담당자','좌석 선택','본인 이름…','저장','저장됨','저장 중…','미확정','조건에 맞는 신청자가 없습니다.','저장하지 않은 변경 사항','좌석 확정이 저장되었습니다.','신청 정보가 변경되었습니다. 목록을 새로고침한 뒤 저장하세요.','이 담당자는 더 이상 선택할 수 없습니다. 목록을 새로고침하세요.','해당 색상의 좌석이 없거나 정원 업데이트가 필요합니다. 이전 담당 팀에 문의하세요.','이 신청은 더 이상 좌석을 확정할 수 없습니다.','이전 확인 담당자: {name}','좌석 확정 목록을 불러올 수 없습니다. 다시 시도하세요.'],
 vi:['Xác nhận suất','Xác nhận màu suất với người chơi, chọn màu và tên của bạn rồi lưu.','Tất cả','Chưa xác nhận','Đã xác nhận','Màu suất','Người xác nhận','Chọn suất','Tên của bạn…','Lưu','Đã lưu','Đang lưu…','Chưa xác nhận','Không có người đăng ký phù hợp.','Thay đổi chưa lưu','Đã lưu xác nhận suất.','Đơn này đã thay đổi. Làm mới danh sách trước khi lưu.','Người xác nhận này không còn khả dụng. Làm mới danh sách.','Không còn suất màu này hoặc cần cập nhật số lượng. Liên hệ đội phụ trách.','Không thể xác nhận suất cho đơn này nữa.','Đã được {name} xác nhận trước đó','Không thể tải danh sách xác nhận. Vui lòng thử lại.'],
 ar:['تأكيد المقاعد','أكد لون المقعد مع اللاعب، ثم اختر اللون واسمك واحفظ.','الكل','غير مؤكد','مؤكد','لون المقعد','تم التأكيد بواسطة','اختر المقعد','اسمك…','حفظ','تم الحفظ','جارٍ الحفظ…','غير مؤكد','لا توجد طلبات مطابقة.','تغييرات غير محفوظة','تم حفظ تأكيد المقعد.','تغير هذا الطلب. حدّث القائمة قبل الحفظ.','هذا الشخص لم يعد متاحًا. حدّث القائمة.','لا توجد مقاعد بهذا اللون أو يلزم تحديث السعة. تواصل مع فريق النقل.','لم يعد هذا الطلب متاحًا للتأكيد.','تم التأكيد سابقًا بواسطة {name}','تعذر تحميل تأكيدات المقاعد. حاول مجددًا.']
};
const leadCopy={pl:["Ołów do transferu","Brak przydziału"],

"zh-CN":[
  "转移线索",
  "未分配"
],
"zh-TW":[
  "轉移線索",
  "未分配"
],
en:['Transfer lead','Not assigned'],de:['Transfer-Gruppenleitung','Nicht zugewiesen'],fr:['Responsable du groupe de transfert','Non attribué'],es:['Líder del grupo de traslado','Sin asignar'],pt:['Líder do grupo de transferência','Não atribuído'],ko:['이전 그룹 리더','미지정'],vi:['Trưởng nhóm chuyển server','Chưa chỉ định'],ar:['قائد مجموعة النقل','غير معيّن']};
const imageKeys=["uploadImage", "viewImage", "replaceImage", "screenshot", "uploadingImage", "loadingImage", "imageSaved", "imageBy", "invalidImage", "imageTooLarge", "imageMissing", "imageChanged", "imageError"];
const imageCopy={pl:["Wyślij obraz", "Wyświetl obraz", "Zastąp obrazek", "Zrzut ekranu siedzenia", "Wysyłanie zrzutu ekranu", "Wczytywanie zrzutu ekranu", "Zrzut ekranu zapisany.", "Wgrany przez {name} · {date}", "Wybierz poprawny obraz JPG, PNG lub WebP.", "Wybierz obrazek poniżej 15 MB. W razie potrzeby podnieś go do ekranu koloru siedzenia.", "Nie jest załączony żaden zrzut ekranu.", "Inny pomocnik zmienił ten zrzut ekranu. Odśwież listę przed jej zastąpieniem.", "Nie można zapisać lub wczytać zrzutu ekranu. Proszę spróbować ponownie."],

"zh-CN":[
  "上传图片",
  "查看图片",
  "替换图片",
  "席位截图",
  "正在上传屏幕截图……",
  "正在加载屏幕截图…",
  "屏幕截图已保存。",
  "上传者：{name} · {date}",
  "请选择有效的 JPG、PNG 或 WebP 图像。",
  "选择一张小于 15 MB 的图片。如果需要，将其裁剪成与席位颜色相同的屏幕大小。",
  "未附上屏幕截图。请刷新列表。",
  "另一位助手修改了这张截图。请刷新列表后再进行替换。",
  "无法保存或加载屏幕截图。请重试。"
],
"zh-TW":[
  "上傳圖片",
  "檢視圖片",
  "替換圖片",
  "席位截圖",
  "正在上傳螢幕截圖……",
  "正在載入螢幕截圖…",
  "螢幕截圖已儲存。",
  "上傳者：{name} · {date}",
  "請選擇有效的 JPG、PNG 或 WebP 影象。",
  "選擇一張小於 15 MB 的圖片。如果需要，將其裁剪成與席位顏色相同的螢幕大小。",
  "未附上螢幕截圖。請重新整理列表。",
  "另一位助手修改了這張截圖。請重新整理列表後再進行替換。",
  "無法儲存或載入螢幕截圖。請重試。"
],
"en": ["Upload image", "View image", "Replace image", "Seat screenshot", "Uploading screenshot…", "Loading screenshot…", "Screenshot saved.", "Uploaded by {name} · {date}", "Choose a valid JPG, PNG or WebP image.", "Choose an image under 15 MB. If needed, crop it to the seat-colour screen.", "No screenshot is attached. Refresh the list.", "Another helper changed this screenshot. Refresh the list before replacing it.", "Unable to save or load the screenshot. Please try again."], "de": ["Bild hochladen", "Bild ansehen", "Bild ersetzen", "Sitz-Screenshot", "Screenshot wird hochgeladen…", "Screenshot wird geladen…", "Screenshot gespeichert.", "Hochgeladen von {name} · {date}", "Wähle ein gültiges JPG-, PNG- oder WebP-Bild.", "Wähle ein Bild unter 15 MB. Schneide es bei Bedarf auf die Sitzfarbe zu.", "Kein Screenshot vorhanden. Aktualisiere die Liste.", "Jemand hat den Screenshot geändert. Aktualisiere die Liste vor dem Ersetzen.", "Screenshot konnte nicht gespeichert oder geladen werden. Bitte erneut versuchen."], "fr": ["Ajouter une image", "Voir l’image", "Remplacer l’image", "Capture de la place", "Envoi de la capture…", "Chargement de la capture…", "Capture enregistrée.", "Ajoutée par {name} · {date}", "Choisissez une image JPG, PNG ou WebP valide.", "Choisissez une image de moins de 15 Mo. Recadrez-la sur la couleur de la place si nécessaire.", "Aucune capture jointe. Actualisez la liste.", "Une autre personne a changé cette capture. Actualisez la liste avant de la remplacer.", "Impossible d’enregistrer ou de charger la capture. Réessayez."], "es": ["Subir imagen", "Ver imagen", "Reemplazar imagen", "Captura de la plaza", "Subiendo captura…", "Cargando captura…", "Captura guardada.", "Subida por {name} · {date}", "Elige una imagen JPG, PNG o WebP válida.", "Elige una imagen de menos de 15 MB. Si es necesario, recórtala para mostrar el color de la plaza.", "No hay ninguna captura. Actualiza la lista.", "Otra persona cambió esta captura. Actualiza la lista antes de reemplazarla.", "No se pudo guardar o cargar la captura. Inténtalo de nuevo."], "pt": ["Enviar imagem", "Ver imagem", "Substituir imagem", "Captura da vaga", "A enviar captura…", "A carregar captura…", "Captura guardada.", "Enviada por {name} · {date}", "Escolha uma imagem JPG, PNG ou WebP válida.", "Escolha uma imagem com menos de 15 MB. Se necessário, recorte-a para mostrar a cor da vaga.", "Nenhuma captura anexada. Atualize a lista.", "Outra pessoa alterou esta captura. Atualize a lista antes de a substituir.", "Não foi possível guardar ou carregar a captura. Tente novamente."], "ko": ["이미지 업로드", "이미지 보기", "이미지 교체", "좌석 스크린샷", "스크린샷 업로드 중…", "스크린샷 불러오는 중…", "스크린샷이 저장되었습니다.", "업로드: {name} · {date}", "올바른 JPG, PNG 또는 WebP 이미지를 선택하세요.", "15MB 미만의 이미지를 선택하세요. 필요하면 좌석 색상 화면만 잘라내세요.", "첨부된 스크린샷이 없습니다. 목록을 새로고침하세요.", "다른 담당자가 스크린샷을 변경했습니다. 교체하기 전에 목록을 새로고침하세요.", "스크린샷을 저장하거나 불러올 수 없습니다. 다시 시도하세요."], "vi": ["Tải ảnh lên", "Xem ảnh", "Thay ảnh", "Ảnh chụp màu suất", "Đang tải ảnh lên…", "Đang tải ảnh…", "Đã lưu ảnh chụp.", "Người tải lên: {name} · {date}", "Chọn ảnh JPG, PNG hoặc WebP hợp lệ.", "Chọn ảnh dưới 15 MB. Nếu cần, cắt ảnh để chỉ hiển thị màn hình màu suất.", "Chưa có ảnh chụp. Làm mới danh sách.", "Người khác đã thay đổi ảnh này. Làm mới danh sách trước khi thay ảnh.", "Không thể lưu hoặc tải ảnh chụp. Vui lòng thử lại."], "ar": ["رفع صورة", "عرض الصورة", "استبدال الصورة", "لقطة شاشة المقعد", "جارٍ رفع الصورة…", "جارٍ تحميل الصورة…", "تم حفظ الصورة.", "رفعها {name} · {date}", "اختر صورة JPG أو PNG أو WebP صالحة.", "اختر صورة أصغر من 15 ميغابايت. يمكنك قصها لإظهار لون المقعد فقط.", "لا توجد صورة مرفقة. حدّث القائمة.", "غيّر شخص آخر هذه الصورة. حدّث القائمة قبل استبدالها.", "تعذر حفظ الصورة أو تحميلها. حاول مجددًا."]};
const outreachKeys=["mine", "available", "awaiting", "working", "claim", "messageSent", "release", "contactOwner", "reassign", "needsFollowup", "outreachSaved", "alreadyClaimed", "claimRequired", "outreachChanged", "alreadyConfirmed", "outreachGuidance"];
const outreachCopy={pl:["Moje", "Dostępne", "Oczekiwanie na odpowiedź", "Pracuję nad tym.", "Odbierz", "Wiadomość wysłana", "Wypuść", "Kontaktowy właściciel", "Przydziel atrybut", "Konieczne działania następcze", "Aktualizacja zasięgu.", "Ktoś inny jest właścicielem tej listy.", "Zgłoś się do tego wnioskodawcy przed skopiowaniem wiadomości.", "Ta informacja się zmieniła, odśwież listę.", "To miejsce jest już potwierdzone.", "Zaznacz wiadomość wysłaną po skontaktowaniu się z nimi, a następnie zachowaj ich kolor fotela i potwierdzenie odpowiedzi."],

"zh-CN":[
  "矿",
  "可用的",
  "等待回复",
  "正在处理中",
  "宣称",
  "消息已发送",
  "发布",
  "联系所有者",
  "重新分配…",
  "需要跟进",
  "外联工作已更新。",
  "此推广活动由其他人负责。请刷新列表。",
  "复制此消息前，请先认领此申请人。",
  "此次推广活动有所调整，请更新列表。",
  "这个席位已经确定了。",
  "在联系申请人之前先认领该申请人。联系申请人后标记已发送的消息，然后在他们回复时保存他们的席位颜色和确认信息。"
],
"zh-TW":[
  "礦",
  "可用的",
  "等待回覆",
  "正在處理中",
  "宣稱",
  "訊息已傳送",
  "釋出",
  "聯絡所有者",
  "重新分配…",
  "需要跟進",
  "外聯工作已更新。",
  "此推廣活動由其他人負責。請重新整理列表。",
  "複製此訊息前，請先認領此申請人。",
  "此次推廣活動有所調整，請更新列表。",
  "這個席位已經確定了。",
  "在聯絡申請人之前先認領該申請人。聯絡申請人後標記已傳送的訊息，然後在他們回覆時儲存他們的席位顏色和確認資訊。"
],
"en": ["Mine", "Available", "Awaiting reply", "Working on it", "Claim", "Message sent", "Release", "Contact owner", "Reassign…", "Needs follow-up", "Outreach updated.", "Someone else owns this outreach. Refresh the list.", "Claim this applicant before copying the message.", "This outreach changed. Refresh the list.", "This seat is already confirmed.", "Claim an applicant before reaching out. Mark Message sent after contacting them, then save their seat colour and confirmer when they reply."], "de": ["Meine", "Verfügbar", "Warte auf Antwort", "In Bearbeitung", "Übernehmen", "Nachricht gesendet", "Freigeben", "Kontaktperson", "Neu zuweisen…", "Nachfassen nötig", "Kontaktstatus aktualisiert.", "Jemand anderes betreut diesen Kontakt. Liste aktualisieren.", "Übernimm diesen Kontakt, bevor du die Nachricht kopierst.", "Dieser Kontakt wurde geändert. Liste aktualisieren.", "Dieser Sitz ist bereits bestätigt.", "Übernimm einen Bewerber vor der Kontaktaufnahme. Markiere danach „Nachricht gesendet“. Speichere nach der Antwort die Sitzfarbe und den Bestätiger."], "fr": ["Les miens", "Disponibles", "En attente de réponse", "En cours", "Prendre en charge", "Message envoyé", "Libérer", "Responsable du contact", "Réattribuer…", "À relancer", "Suivi mis à jour.", "Une autre personne gère ce contact. Actualisez la liste.", "Prenez ce contact en charge avant de copier le message.", "Ce suivi a changé. Actualisez la liste.", "Cette place est déjà confirmée.", "Prenez un candidat en charge avant de le contacter. Indiquez ensuite « Message envoyé », puis enregistrez sa couleur et la personne ayant confirmé à sa réponse."], "es": ["Los míos", "Disponibles", "Esperando respuesta", "En curso", "Asignarme", "Mensaje enviado", "Liberar", "Responsable del contacto", "Reasignar…", "Requiere seguimiento", "Seguimiento actualizado.", "Otra persona gestiona este contacto. Actualiza la lista.", "Asígnate este contacto antes de copiar el mensaje.", "Este seguimiento ha cambiado. Actualiza la lista.", "Esta plaza ya está confirmada.", "Asígnate un solicitante antes de contactarlo. Marca Mensaje enviado después y guarda el color y quién lo confirmó cuando responda."], "pt": ["Os meus", "Disponíveis", "A aguardar resposta", "Em curso", "Assumir", "Mensagem enviada", "Libertar", "Responsável pelo contacto", "Reatribuir…", "Precisa de seguimento", "Contacto atualizado.", "Outra pessoa está a tratar deste contacto. Atualize a lista.", "Assuma este contacto antes de copiar a mensagem.", "Este contacto mudou. Atualize a lista.", "Esta vaga já está confirmada.", "Assuma um candidato antes de o contactar. Marque Mensagem enviada depois e guarde a cor e o nome de quem confirmou quando responder."], "ko": ["내 담당", "담당자 없음", "답변 대기", "진행 중", "담당하기", "메시지 보냄", "담당 해제", "연락 담당자", "재배정…", "후속 연락 필요", "연락 상태가 업데이트되었습니다.", "다른 담당자가 연락 중입니다. 목록을 새로고침하세요.", "메시지를 복사하기 전에 담당하기를 누르세요.", "연락 정보가 변경되었습니다. 목록을 새로고침하세요.", "이미 확정된 좌석입니다.", "연락하기 전에 담당하기를 누르세요. 연락 후 메시지 보냄을 누르고, 답변을 받으면 좌석 색상과 확인 담당자를 저장하세요."], "vi": ["Của tôi", "Chưa nhận", "Chờ phản hồi", "Đang xử lý", "Nhận phụ trách", "Đã gửi tin", "Bỏ phụ trách", "Người liên hệ", "Phân công lại…", "Cần theo dõi", "Đã cập nhật liên hệ.", "Người khác đang phụ trách. Hãy làm mới danh sách.", "Nhận phụ trách trước khi sao chép tin nhắn.", "Thông tin liên hệ đã thay đổi. Hãy làm mới danh sách.", "Suất này đã được xác nhận.", "Nhận phụ trách trước khi liên hệ. Đánh dấu Đã gửi tin sau khi liên hệ, rồi lưu màu suất và người xác nhận khi nhận được phản hồi."], "ar": ["المسندة إليّ", "متاح", "بانتظار الرد", "قيد العمل", "تولّي التواصل", "تم إرسال الرسالة", "إلغاء التعيين", "مسؤول التواصل", "إعادة التعيين…", "يحتاج إلى متابعة", "تم تحديث التواصل.", "شخص آخر مسؤول عن هذا التواصل. حدّث القائمة.", "تولّ مسؤولية التواصل قبل نسخ الرسالة.", "تغيّرت معلومات التواصل. حدّث القائمة.", "تم تأكيد هذا المقعد بالفعل.", "تولّ مسؤولية الطلب قبل التواصل. حدّد تم إرسال الرسالة بعد التواصل، ثم احفظ لون المقعد واسم المؤكّد عند وصول الرد."]};
export function seatCopy(language='en'){const lang=Object.hasOwn(rows,language)?language:'en';return {...Object.fromEntries(outreachKeys.map((key,i)=>[key,outreachCopy[lang][i]])),...Object.fromEntries(imageKeys.map((key,i)=>[key,imageCopy[lang][i]])),transferLead:leadCopy[lang][0],noLead:leadCopy[lang][1],...messengerCopy(lang),...Object.fromEntries(keys.map((key,i)=>[key,rows[lang][i]]))};}
export function seatErrorKey(code){return ({already_claimed:'alreadyClaimed',claim_required:'claimRequired',outreach_changed:'outreachChanged',already_confirmed:'alreadyConfirmed',invalid_image:'invalidImage',image_too_large:'imageTooLarge',image_missing:'imageMissing',image_changed:'imageChanged',access_denied:'accessError',record_changed:'changed',invalid_confirmer:'invalidConfirmer',capacity_full:'capacity',capacity_unavailable:'capacity',applicant_unavailable:'unavailable'})[code]||'loadError';}
