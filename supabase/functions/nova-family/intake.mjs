import {languages} from '../../../discord-policy.mjs';
export const guild='1459979477693239328';
export const snowflake=x=>typeof x==='string'&&/^\d{17,20}$/.test(x);
const copy={
 en:['Join Nova Family','In-game name','Server number','Alliance or Guest','Player ID (optional)','Sent to leadership for review. No access has been granted yet.','Check your details and try again.','Your account has already been reviewed. Contact leadership for changes.','Could not confirm delivery. Please contact leadership.'],
 es:['Únete a Nova Family','Nombre en el juego','Número de servidor','Alianza o invitado','ID de jugador (opcional)','Solicitud enviada a los líderes. El acceso está pendiente.','Revisa los datos e inténtalo de nuevo.','Tu cuenta ya se revisó. Pide cambios a los líderes.','No se pudo confirmar el envío. Contacta con los líderes.'],
 pt:['Entre na Nova Family','Nome no jogo','Número do servidor','Aliança ou visitante','ID do jogador (opcional)','Pedido enviado à liderança. O acesso aguarda aprovação.','Confira os dados e tente novamente.','Conta já analisada. Fale com a liderança para alterar.','Não foi possível confirmar o envio. Fale com a liderança.'],
 fr:['Rejoindre Nova Family','Nom dans le jeu','Numéro du serveur','Alliance ou invité','ID de joueur (facultatif)','Demande envoyée aux responsables. Accès en attente.','Vérifiez les données et réessayez.','Compte déjà examiné. Contactez les responsables pour tout changement.','Envoi non confirmé. Contactez les responsables.'],
 de:['Nova Family beitreten','Spielername','Servernummer','Allianz oder Gast','Spieler-ID (optional)','Anfrage an die Leitung gesendet. Zugang noch nicht freigegeben.','Prüfe deine Angaben und versuche es erneut.','Konto bereits geprüft. Wende dich für Änderungen an die Leitung.','Versand nicht bestätigt. Bitte kontaktiere die Leitung.'],
 ar:['الانضمام إلى Nova Family','اسمك في اللعبة','رقم الخادم','التحالف أو ضيف','معرّف اللاعب (اختياري)','أُرسل الطلب إلى القيادة للمراجعة. بانتظار الموافقة.','تحقق من البيانات وحاول مجددًا.','تمت مراجعة حسابك. تواصل مع القيادة للتعديل.','تعذر تأكيد الإرسال. تواصل مع القيادة.'],
 vi:['Tham gia Nova Family','Tên trong trò chơi','Số máy chủ','Liên minh hoặc khách','ID người chơi (không bắt buộc)','Đã gửi yêu cầu đến ban lãnh đạo. Đang chờ duyệt.','Hãy kiểm tra thông tin và thử lại.','Tài khoản đã được xét duyệt. Liên hệ lãnh đạo để thay đổi.','Không thể xác nhận đã gửi. Vui lòng liên hệ lãnh đạo.'],
 id:['Gabung Nova Family','Nama dalam game','Nomor server','Aliansi atau tamu','ID pemain (opsional)','Permintaan terkirim ke pemimpin. Akses menunggu persetujuan.','Periksa data dan coba lagi.','Akun sudah ditinjau. Hubungi pemimpin untuk perubahan.','Pengiriman tidak dapat dikonfirmasi. Hubungi pemimpin.'],
 ko:['Nova Family 가입','게임 내 이름','서버 번호','연맹 또는 방문자','플레이어 ID (선택 사항)','운영진에게 신청을 보냈습니다. 승인 대기 중입니다.','정보를 확인하고 다시 시도해 주세요.','이미 검토된 계정입니다. 변경은 운영진에게 문의하세요.','전송을 확인할 수 없습니다. 운영진에게 문의하세요.'],
 'zh-CN':['加入 Nova Family','游戏昵称','服务器编号','联盟或访客','玩家 ID（选填）','申请已提交给管理团队，正在等待批准。','请核对信息后重试。','账号已经审核，如需更改请联系管理团队。','无法确认是否发送成功，请联系管理团队。'],
 pl:['Dołącz do Nova Family','Nazwa w grze','Numer serwera','Sojusz lub gość','ID gracza (opcjonalnie)','Wysłano do weryfikacji przez dowództwo. Dostęp nie został jeszcze przyznany.','Sprawdź dane i spróbuj ponownie.','Konto już zweryfikowano. W sprawie zmian skontaktuj się z dowództwem.','Nie udało się potwierdzić wysłania. Skontaktuj się z dowództwem.'],
 'zh-TW':['加入 Nova Family','遊戲暱稱','伺服器編號','聯盟或訪客','玩家 ID（選填）','申請已送交管理團隊，正在等待核准。','請確認資料後再試。','帳號已經審核，如需更改請聯絡管理團隊。','無法確認是否傳送成功，請聯絡管理團隊。']
};
export function welcome(id){
 return {content:(id?'<@'+id+'> ':'')+'Welcome to **Nova Family**! Choose your language below to open the private join form. Leadership will review your request.',allowed_mentions:{parse:[],users:id?[id]:[]},
 components:[{type:1,components:[{type:3,custom_id:'nova:language',placeholder:'🌐  Language · Idioma · 언어 · 语言 · اللغة',min_values:1,max_values:1,
 options:Object.entries(languages).map(([value,label])=>({value,label,description:copy[value][0]}))}]}]};
}
const instructions={
 en:'Copy and paste your name exactly as it appears in the game.',
 es:'Copia y pega tu nombre exactamente como aparece en el juego.',
 pt:'Copie e cole seu nome exatamente como aparece no jogo.',
 fr:'Copiez et collez votre nom exactement comme dans le jeu.',
 de:'Kopiere deinen Namen genau wie im Spiel und füge ihn hier ein.',
 ar:'انسخ اسمك والصقه تمامًا كما يظهر في اللعبة.',
 vi:'Sao chép và dán tên chính xác như hiển thị trong trò chơi.',
 id:'Salin dan tempel nama persis seperti yang muncul di game.',
 ko:'게임에 표시된 이름을 그대로 복사하여 붙여 넣으세요.',
 'zh-CN':'请直接复制并粘贴游戏中的完整昵称，保留所有空格和符号。',
 pl:'Skopiuj z gry pełną nazwę gracza i wklej ją ze wszystkimi spacjami i symbolami.',
 'zh-TW':'請直接複製並貼上遊戲中的完整暱稱，保留所有空格和符號。'
};
const fields=[['ign',48],['server',6],['alliance',32],['game_id',24]];
const modal=lang=>({type:9,data:{custom_id:'nova:join:'+lang,title:copy[lang][0],components:fields.map(([custom_id,max_length],i)=>({
 type:18,label:copy[lang][i+1],...(i===0?{description:instructions[lang]}:{}),component:{type:4,custom_id,style:1,required:i<3,max_length}
}))}});
const digits=s=>s.normalize('NFKC').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16));
export async function interact(e,{app,channel,save}){
 const deny=()=>new Response(null,{status:403});
 if(e?.application_id!==app)return deny();
 if(e.type===1)return Response.json({type:1});
 const user=e.member?.user,d=e.data;
 if(!snowflake(channel)||e.guild_id!==guild||e.channel_id!==channel||!snowflake(user?.id)||user.bot||!snowflake(e.id)||!d)return deny();
 if(e.type===3&&d.component_type===3&&d.custom_id==='nova:language'&&d.values?.length===1&&Object.hasOwn(copy,d.values[0]))
  return Response.json(modal(d.values[0]));
 const lang=/^nova:join:([a-zA-Z-]+)$/.exec(d.custom_id)?.[1];
 if(e.type!==5||!Object.hasOwn(copy,lang))return deny();
 const reply=i=>Response.json({type:4,data:{flags:64,content:copy[lang][i],allowed_mentions:{parse:[]}}});
 const input={id:user.id,interaction:e.id,lang,username:user.username,display:e.member.nick||user.global_name||user.username,joined_at:e.member.joined_at};
 if(!Array.isArray(d.components)||!input.joined_at)return reply(6);
 for(const [key,max] of fields){
  const items=d.components.map(x=>x?.component).filter(c=>c?.custom_id===key);
  if(key==='game_id'&&!items.length)continue;
  const c=items[0];
  if(items.length!==1||c.type!==4||typeof c.value!=='string'||c.value.length>max||/[\x00-\x1f]/.test(c.value))return reply(6);
  input[key]=key==='ign'?c.value:c.value.trim();
 }
 input.server=digits(input.server);
 input.game_id=digits(input.game_id||'');
 if(!input.ign.trim()||!input.alliance||!/^\d{1,6}$/.test(input.server)||!/^\d{0,24}$/.test(input.game_id))return reply(6);
 try{
  const r=await save(input);
  return reply(r?.ok?5:r?.locked?7:8);
 }catch{return reply(8)}
}
const bytes=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
export async function signed(request,config){
 const stamp=request.headers.get('x-signature-timestamp'),sig=request.headers.get('x-signature-ed25519');
 const denied=()=>new Response(null,{status:401});
 if(!/^\d{10}$/.test(stamp)||Math.abs(Date.now()/1000-Number(stamp))>300||!/^\w{128}$/.test(sig)||!/^[a-f0-9]+$/i.test(sig))return denied();
 const raw=new Uint8Array(await request.arrayBuffer());
 if(raw.length>65536)return denied();
 const msg=new Uint8Array(raw.length+10);
 msg.set(new TextEncoder().encode(stamp));msg.set(raw,10);
 const key=await crypto.subtle.importKey('raw',bytes(config.key),'Ed25519',false,['verify']);
 if(!await crypto.subtle.verify('Ed25519',key,bytes(sig),msg))return denied();
 return interact(JSON.parse(new TextDecoder().decode(raw)),config);
}
