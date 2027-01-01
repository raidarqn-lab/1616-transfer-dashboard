// Passport public/eligibility-copy.js, passport-storms.js (event names) and
// eligibility-model.js. Keep this snapshot aligned with the member renderer.
// Do not import member-session or wire the review action from the member site.
// Reason codes are translated locally. Leadership notes never belong in this catalogue.
const labels={
 pl:'Moje uprawnienia|Brak aktywnych ograniczeń|Aktywne ograniczenia|Kolejka do pociągu sojuszu|Pociąg nagród|Powrót od|Pozycja w kolejce|Pozycja do ustalenia|Poproś o weryfikację|Opcjonalna wiadomość do liderów Sapphire|Wyślij prośbę|Anuluj|Wysłano prośbę o weryfikację|Po weryfikacji utrzymano ograniczenie|Niedostępne|Spróbuj ponownie|Nieobecność mimo zapisu|Zbyt późna rezygnacja|Brak zapisu w terminie|Niespełnione wymagania strategii VS|Niespełnione wymagania frekwencji|Decyzja liderów|Nie potwierdzono wysłania. Odśwież, aby sprawdzić stan.|Odśwież|Niestety, obecnie nie możesz uczestniczyć.|Twoja kolej została przesunięta.|Data zdarzenia|Wielokrotna rezygnacja|Obecne i przyszłe ograniczenia|Od dnia|Nie spełniono tygodniowego wymogu darowizn|Nie spełniono wymogów strategii VS i tygodniowych darowizn|Nadchodzące ograniczenie|Wszystkie pociągi nagród',
 en:'My eligibility|No active restrictions|Active restrictions|Alliance Train rotation|Awards Train|Eligible again|Queue position|Position pending|Request a review|Optional message to Sapphire leadership|Send request|Cancel|Review requested|Reviewed · restriction upheld|Unavailable|Retry|Registered but did not attend|Late withdrawal|Missed signup|VS strategy requirements were not met|Attendance requirements were not met|Leadership decision|Could not confirm submission. Refresh to check the review status.|Refresh|We’re sorry, you’re currently ineligible.|Your turn has been moved.|Recorded on|Repeated withdrawal|Current and upcoming restrictions|Starts on|The weekly donation requirement was not met|VS strategy and weekly donation requirements were not met|Upcoming restriction|All Awards Trains',
 fr:'Mon admissibilité|Aucune restriction active|Restrictions actives|Rotation du train de l’alliance|Train des récompenses|Retour le|Position dans la file|Position en attente|Demander un réexamen|Message facultatif aux responsables de Sapphire|Envoyer la demande|Annuler|Réexamen demandé|Restriction confirmée après examen|Indisponible|Réessayer|Absence après inscription|Retrait tardif|Inscription manquée|Consignes VS non respectées|Présence insuffisante|Décision des responsables|Envoi non confirmé. Actualisez pour vérifier la demande.|Actualiser|Désolés, vous ne pouvez pas participer pour le moment.|Votre tour a été décalé.|Date des faits|Retraits répétés|Restrictions en cours et à venir|À partir du|Objectif de dons hebdomadaire non atteint|Consignes VS et objectif de dons hebdomadaire non respectés|Restriction à venir|Tous les trains des récompenses',
 de:'Meine Teilnahmeberechtigung|Keine aktiven Einschränkungen|Aktive Einschränkungen|Allianzzug-Rotation|Belohnungszug|Wieder berechtigt ab|Wartelistenplatz|Platz noch offen|Überprüfung anfordern|Optionale Nachricht an die Sapphire-Leitung|Anfrage senden|Abbrechen|Überprüfung angefordert|Geprüft · Einschränkung bestätigt|Nicht verfügbar|Erneut versuchen|Angemeldet, aber nicht erschienen|Zu spät abgemeldet|Anmeldung verpasst|VS-Vorgaben nicht erfüllt|Teilnahmevorgaben nicht erfüllt|Entscheidung der Leitung|Versand unbestätigt. Zum Prüfen aktualisieren.|Aktualisieren|Leider bist du derzeit nicht teilnahmeberechtigt.|Dein Zugtermin wurde verschoben.|Vorfall am|Wiederholte Abmeldung|Aktuelle und kommende Einschränkungen|Beginn|Wöchentliches Spendenziel nicht erreicht|VS-Vorgaben und wöchentliches Spendenziel nicht erfüllt|Künftige Einschränkung|Alle Belohnungszüge',
 pt:'Minha elegibilidade|Sem restrições ativas|Restrições ativas|Rodízio do trem da aliança|Trem de prêmios|Elegível a partir de|Posição na fila|Posição pendente|Solicitar revisão|Mensagem opcional à liderança da Sapphire|Enviar solicitação|Cancelar|Revisão solicitada|Revisão concluída · restrição mantida|Indisponível|Tentar novamente|Inscrição sem comparecimento|Desistência tardia|Inscrição perdida|Estratégia VS não cumprida|Requisitos de presença não cumpridos|Decisão da liderança|Envio não confirmado. Atualize para conferir a solicitação.|Atualizar|Infelizmente, você não pode participar no momento.|Sua vez foi adiada.|Ocorrência em|Desistências repetidas|Restrições atuais e futuras|Início|Meta semanal de doações não atingida|Estratégia VS e meta semanal de doações não cumpridas|Restrição futura|Todos os trens de prêmios',
 vi:'Điều kiện tham gia của tôi|Không có hạn chế|Hạn chế hiện tại|Lượt tàu liên minh|Tàu thưởng|Được tham gia lại từ|Vị trí trong hàng|Đang chờ vị trí|Yêu cầu xem xét|Lời nhắn cho ban lãnh đạo Sapphire (không bắt buộc)|Gửi yêu cầu|Hủy|Đã yêu cầu xem xét|Đã xem xét · giữ nguyên hạn chế|Không khả dụng|Thử lại|Đã đăng ký nhưng vắng mặt|Rút lui muộn|Bỏ lỡ đăng ký|Chưa đạt yêu cầu chiến lược VS|Chưa đạt yêu cầu tham dự|Quyết định của ban lãnh đạo|Chưa xác nhận được yêu cầu. Làm mới để kiểm tra.|Làm mới|Rất tiếc, hiện bạn chưa đủ điều kiện tham gia.|Lượt của bạn đã bị dời lại.|Ngày xảy ra|Rút lui nhiều lần|Hạn chế hiện tại và sắp tới|Bắt đầu từ|Chưa đạt yêu cầu đóng góp hằng tuần|Chưa đạt yêu cầu về chiến lược VS và đóng góp hằng tuần|Hạn chế sắp tới|Tất cả các chuyến tàu thưởng',
 ko:'내 참가 자격|현재 제한 없음|현재 제한|연맹 열차 순번|보상 열차|참가 가능일|대기 순번|순번 미정|검토 요청|Sapphire 운영진에게 보낼 메시지 (선택)|요청 보내기|취소|검토 요청 완료|검토 완료 · 제한 유지|확인 불가|다시 시도|등록 후 불참|늦은 참가 취소|등록 누락|VS 전략 요건 미충족|참석 요건 미충족|운영진 결정|요청 전송을 확인할 수 없습니다. 새로고침하여 확인하세요.|새로고침|죄송하지만 현재 참가할 수 없습니다.|순번이 뒤로 이동했습니다.|발생일|반복적인 참가 취소|현재 및 예정된 제한|시작일|주간 기부 요건 미충족|VS 전략 및 주간 기부 요건 미충족|제한 예정|모든 보상 열차',
 id:'Kelayakan saya|Tidak ada pembatasan aktif|Pembatasan aktif|Rotasi Kereta Aliansi|Kereta Penghargaan|Bisa ikut lagi mulai|Posisi antrean|Posisi belum ditentukan|Minta peninjauan|Pesan opsional untuk pimpinan Sapphire|Kirim permintaan|Batal|Peninjauan diminta|Ditinjau · pembatasan tetap berlaku|Tidak tersedia|Coba lagi|Terdaftar tetapi tidak hadir|Terlambat mengundurkan diri|Melewatkan pendaftaran|Tidak memenuhi strategi VS|Tidak memenuhi syarat kehadiran|Keputusan pimpinan|Pengiriman belum dikonfirmasi. Muat ulang untuk memeriksa.|Muat ulang|Maaf, saat ini Anda tidak dapat ikut.|Giliran Anda ditunda.|Tanggal kejadian|Berulang kali mengundurkan diri|Pembatasan aktif dan mendatang|Mulai|Target donasi mingguan tidak tercapai|Strategi VS dan target donasi mingguan tidak terpenuhi|Pembatasan mendatang|Semua Kereta Penghargaan',
 es:'Mi participación|Sin restricciones activas|Restricciones activas|Rotación del tren de alianza|Tren de premios|Podrás participar desde|Posición en la cola|Posición pendiente|Solicitar revisión|Mensaje opcional para los líderes de Sapphire|Enviar solicitud|Cancelar|Revisión solicitada|Revisión finalizada · restricción confirmada|No disponible|Reintentar|Inscripción sin asistencia|Retirada tardía|Falta de inscripción|No se cumplieron los requisitos de VS|No se cumplieron los requisitos de asistencia|Decisión de los líderes|Envío sin confirmar. Actualiza para comprobar la solicitud.|Actualizar|Lo sentimos, ahora no puedes participar.|Se ha aplazado tu turno.|Fecha del incidente|Retiradas repetidas|Restricciones actuales y próximas|Inicio|No se cumplió el requisito semanal de donaciones|No se cumplieron los requisitos de la estrategia VS y las donaciones semanales|Próxima restricción|Todos los trenes de premios',
 ar:'أهلية المشاركة|لا توجد قيود حالية|القيود الحالية|دور قطار التحالف|قطار الجوائز|تتاح المشاركة من|الترتيب في الطابور|بانتظار الترتيب|طلب مراجعة|رسالة اختيارية إلى قيادة Sapphire|إرسال الطلب|إلغاء|تم طلب المراجعة|تمت المراجعة وأُبقي القيد|غير متاح|إعادة المحاولة|التسجيل دون حضور|انسحاب متأخر|فوات التسجيل|لم تتحقق متطلبات استراتيجية VS|لم تتحقق متطلبات الحضور|قرار القيادة|لم يتأكد الإرسال. حدّث الصفحة للتحقق من الطلب.|تحديث|عذراً، لا يمكنك المشاركة حالياً.|تم تأجيل دورك.|تاريخ الواقعة|انسحاب متكرر|القيود الحالية والقادمة|تبدأ في|لم يتحقق شرط التبرعات الأسبوعية|لم تتحقق متطلبات استراتيجية VS والتبرعات الأسبوعية|قيد قادم|جميع قطارات الجوائز',
 'zh-CN':'我的参与资格|当前无限制|当前限制|联盟列车轮班|奖励列车|恢复资格日期|排队位置|位置待定|申请复核|给 Sapphire 管理团队留言（选填）|提交申请|取消|已申请复核|已复核，维持限制|暂不可用|重试|报名后缺席|退出过晚|错过报名|未满足 VS 策略要求|未满足出勤要求|管理团队决定|无法确认提交结果。请刷新查看申请状态。|刷新|很抱歉，你目前无法参与。|你的顺序已后移。|发生日期|多次退出|当前及即将生效的限制|开始日期|未满足每周捐献要求|未满足 VS 策略和每周捐献要求|即将生效的限制|所有奖励列车',
 'zh-TW':'我的參與資格|目前無限制|目前限制|聯盟列車輪班|獎勵列車|恢復資格日期|排隊位置|位置待定|申請覆核|給 Sapphire 管理團隊留言（選填）|送出申請|取消|已申請覆核|已覆核，維持限制|暫時無法使用|重試|報名後缺席|退出過晚|錯過報名|未達 VS 策略要求|未達出席要求|管理團隊決定|無法確認送出結果。請重新整理查看申請狀態。|重新整理|很抱歉，你目前無法參與。|你的順序已後移。|發生日期|多次退出|目前及即將生效的限制|開始日期|未達每週捐獻要求|未達 VS 策略和每週捐獻要求|即將生效的限制|所有獎勵列車'
};
const eligibilityCopy=lang=>(labels[lang]||labels.en).split('|');

const stormNames={
 "pl": [
  "Burza w kanionie",
  "Pustynna burza"
 ],
 "en": [
  "Canyon Storm",
  "Desert Storm"
 ],
 "fr": [
  "Tempête du canyon",
  "Tempête du Désert"
 ],
 "de": [
  "Canyonsturm",
  "Wüstensturm"
 ],
 "pt": [
  "Tempestade do Cânion",
  "Tempestade do Deserto"
 ],
 "vi": [
  "Bão Hẻm Núi",
  "Bão Sa Mạc"
 ],
 "ko": [
  "협곡 폭풍",
  "사막폭풍 전장"
 ],
 "id": [
  "Badai Ngarai",
  "Badai Gurun"
 ],
 "es": [
  "Tormenta del Cañón",
  "Tormenta del Desierto"
 ],
 "ar": [
  "عاصفة الوادي",
  "عاصفة الصحراء"
 ],
 "zh-CN": [
  "峡谷风暴",
  "沙漠风暴"
 ],
 "zh-TW": [
  "峽谷風暴",
  "沙漠風暴"
 ]
};

const warnings={
 en:'Train warning|This warning does not suspend you or change your queue position.|Expires|Warning upheld',
 fr:'Avertissement de train|Cet avertissement ne suspend pas tes droits et ne change pas ta place.|Expiration|Avertissement maintenu',
 de:'Zugwarnung|Diese Warnung sperrt dich nicht und ändert deinen Platz nicht.|Gültig bis|Warnung bestätigt',
 es:'Aviso de tren|Este aviso no te suspende ni cambia tu puesto en la cola.|Caduca|Aviso confirmado',
 pt:'Aviso de trem|Este aviso não suspende você nem altera sua posição na fila.|Expira em|Aviso mantido',
 vi:'Cảnh báo tàu|Cảnh báo này không đình chỉ lượt lái hay đổi vị trí của bạn.|Hết hạn|Giữ nguyên cảnh báo',
 ko:'열차 경고|이 경고로는 탑승 자격이나 대기 순번이 바뀌지 않습니다.|만료일|경고 유지',
 id:'Peringatan kereta|Peringatan ini tidak menangguhkan hak atau mengubah posisi antreanmu.|Berakhir|Peringatan tetap berlaku',
 ar:'تنبيه القطار|لا يوقفك هذا التنبيه ولا يغيّر مكانك في الطابور.|ينتهي في|تأكيد التنبيه',
 pl:'Ostrzeżenie dotyczące pociągu|To ostrzeżenie nie zawiesza uprawnień ani nie zmienia miejsca w kolejce.|Wygasa|Ostrzeżenie utrzymane',
 'zh-CN':'列车警告|本次警告不会暂停资格或改变排队位置。|到期日|维持警告',
 'zh-TW':'列車警告|本次警告不會暫停資格或改變排隊位置。|到期日|維持警告',
};
const categories=['warning','canyon','desert','rotation','awards'];
const reasons=new Map([['no-show',16],['late-withdrawal',17],['missed-signup',18],['vs-strategy',19],
 ['attendance',20],['leadership',21],['repeated-withdrawal',27],['vs-over',19],['vs-under',19],
 ['donations',30],['donations-under',30],['performance',31]]);
const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s);

// Never pass a raw response through to the DOM or send identity fields with a request.
function restrictions(result){
 if(result?.allowed!==true||!date(result.today)||!Array.isArray(result.entries))throw Error('Unavailable');
 const seen=new Set();
 return result.entries.map(({id,version,category,reason,award,incidentOn,eligibleOn,position,startsOn=null,reviewStatus})=>{
  const openRotation=category==='rotation'&&eligibleOn===null;
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)||seen.has(id)||
     !Number.isSafeInteger(version)||version<1||!categories.includes(category)||!reasons.has(reason)||
     !openRotation&&(!date(eligibleOn)||eligibleOn<=result.today)||
     incidentOn!=null&&(!date(incidentOn)||incidentOn>result.today)||
     category==='awards'&&!['top-vs','all'].includes(award)||
     position!=null&&(!Number.isSafeInteger(position)||position<1||category!=='rotation')||
     startsOn!=null&&(!date(startsOn)||category!=='awards'||startsOn>=eligibleOn)||
     ![null,'pending','upheld'].includes(reviewStatus))throw Error('Invalid restriction');
  seen.add(id);
  return {id,version,category,reasonIndex:reasons.get(reason),topVS:category==='awards'&&award==='top-vs',
   incidentOn:['no-show','late-withdrawal','missed-signup','attendance','repeated-withdrawal'].includes(reason)
    &&['desert','canyon'].includes(category)?incidentOn:null,eligibleOn,position,startsOn,upcoming:startsOn!=null&&startsOn>result.today,reviewStatus};
 });
}

function node(tag,cls,text){
 const n=document.createElement(tag);
 if(cls)n.className=cls;
 if(text!==undefined)n.textContent=text;
 return n;
}

// Replace just the eligibility host when the preview language changes.
export function renderEligibility(host,data,lang){
 const language=Object.hasOwn(labels,lang)?lang:'en';
 const c=eligibilityCopy(language),w=warnings[language].split('|');
 const unavailable=node('p','mp-status',c[14]);
 unavailable.lang=language;
 unavailable.dir=language==='ar'?'rtl':'ltr';
 unavailable.translate=false;
 let rows;
 try{rows=restrictions(data);}catch{
  host.replaceChildren(unavailable);
  return false;
 }
 const [canyon,desert]=stormNames[language];
 const names={warning:w[0],canyon,desert,rotation:c[3],awards:c[4]};
 const format=new Intl.DateTimeFormat(language,{dateStyle:'medium',timeZone:'UTC'});
 const date=value=>format.format(new Date(value));
 const panel=node('details','mp-eligibility');
 panel.open=rows.length>0;
 panel.lang=language;
 panel.dir=unavailable.dir;
 panel.translate=false;
 const summary=node('summary');
 const count=rows.filter(row=>row.category==='warning').length;
 const status=[count&&w[0]+' · '+count,rows.length>count&&c[rows.some(row=>row.upcoming)?28:2]+' · '+(rows.length-count)].filter(Boolean).join(' / ')||c[1];
 summary.append(node('strong','',c[0]),node('span','',status));
 panel.append(summary);
 for(const row of rows){
  const {category,reviewStatus}=row;
  const item=node('article'),text=node('div'),rotation=category==='rotation';
  const activity=category==='awards'&&!row.topVS?c[33]:names[category]+(row.topVS?' · Top VS':'');
  text.append(node('h3','',activity),
   node('p','',category==='warning'?c[row.reasonIndex]+' · '+w[1]:(row.upcoming?c[32]+' ·':rotation?(row.position?c[25]:''):c[24])+' '+c[row.reasonIndex]));
  if(row.incidentOn)text.append(node('small','',c[26]+' · '+date(row.incidentOn)));
  const next=node('div','mp-date');
  if(rotation)next.append(node('strong','',row.position?c[6]+' · '+row.position:c[7]));
  if(row.upcoming)next.append(node('span','',c[29]),node('bdi','',date(row.startsOn)));
  if(row.eligibleOn)next.append(node('span','',category==='warning'?w[2]:c[5]),node('bdi','',date(row.eligibleOn)));
  item.append(text,next);
  if(reviewStatus){
   item.append(node('strong','mp-review',reviewStatus==='upheld'&&category==='warning'?w[3]:c[reviewStatus==='pending'?12:13]));
  }else{
   const review=node('button','mp-review',c[8]);
   review.type='button';
   review.disabled=true;
   item.append(review);
  }
  panel.append(item);
 }
 if(!rows.length){
  const empty=node('div','mp-empty');
  empty.lang=language;
  empty.dir=panel.dir;
  empty.translate=false;
  empty.append(...summary.childNodes);
  host.replaceChildren(empty);
 }else host.replaceChildren(panel);
 return true;
}
