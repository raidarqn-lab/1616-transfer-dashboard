import {rosterPhotoUrl} from './roster-photo-url.mjs?v=1';
const copy={
 en:['Website profile','Your website picture','Your game photo appears by default. Upload a picture to use it in both hubs without changing your game profile.','Choose image','Save picture','Remove picture','Cancel','JPG, PNG or WebP · up to 5 MB. Cropped to a square.','Saving…','Picture saved.','Unable to load your picture. Try again.','Choose a JPG, PNG or WebP image under 5 MB.','Remove your website picture?','Unable to save. Please try again.','Use game photo','Remove your uploaded picture from both hubs and use your current game photo?'],
 fr:['Profil du site','Votre photo sur le site','Votre photo de jeu apparaît par défaut. Importez une autre photo pour les deux portails sans modifier votre profil de jeu.','Choisir une image','Enregistrer','Supprimer la photo','Annuler','JPG, PNG ou WebP · 5 Mo maximum. Recadrage carré.','Enregistrement…','Photo enregistrée.','Impossible de charger la photo. Réessayez.','Choisissez une image JPG, PNG ou WebP de moins de 5 Mo.','Supprimer votre photo du site ?','Échec de l’enregistrement. Réessayez.','Utiliser la photo du jeu','Supprimer la photo importée des deux portails et utiliser votre photo de jeu actuelle ?'],
 es:['Perfil del sitio','Tu foto del sitio','Por defecto se muestra tu foto del juego. Sube otra para usarla en ambos portales sin cambiar tu perfil del juego.','Elegir imagen','Guardar foto','Quitar foto','Cancelar','JPG, PNG o WebP · hasta 5 MB. Recorte cuadrado.','Guardando…','Foto guardada.','No se pudo cargar la foto. Inténtalo de nuevo.','Elige una imagen JPG, PNG o WebP de menos de 5 MB.','¿Quitar tu foto del sitio?','No se pudo guardar. Inténtalo de nuevo.','Usar foto del juego','¿Quitar la foto subida de ambos portales y usar tu foto actual del juego?'],
 pt:['Perfil do site','Sua foto no site','Por padrão, aparece sua foto do jogo. Envie outra para usar nos dois portais sem alterar seu perfil no jogo.','Escolher imagem','Salvar foto','Remover foto','Cancelar','JPG, PNG ou WebP · até 5 MB. Recorte quadrado.','Salvando…','Foto salva.','Não foi possível carregar a foto. Tente novamente.','Escolha uma imagem JPG, PNG ou WebP com menos de 5 MB.','Remover sua foto do site?','Não foi possível salvar. Tente novamente.','Usar foto do jogo','Remover a foto enviada dos dois portais e usar sua foto atual do jogo?'],
 vi:['Hồ sơ trang web','Ảnh đại diện trên trang web','Mặc định, ảnh trong trò chơi của bạn sẽ hiển thị. Tải ảnh khác lên để dùng ở cả hai cổng mà không thay đổi hồ sơ trong trò chơi.','Chọn ảnh','Lưu ảnh','Xóa ảnh','Hủy','JPG, PNG hoặc WebP · tối đa 5 MB. Cắt thành hình vuông.','Đang lưu…','Đã lưu ảnh.','Không thể tải ảnh. Vui lòng thử lại.','Chọn ảnh JPG, PNG hoặc WebP dưới 5 MB.','Xóa ảnh đại diện trên trang web?','Không thể lưu. Vui lòng thử lại.','Dùng ảnh trong trò chơi','Xóa ảnh đã tải lên khỏi cả hai cổng và dùng ảnh hiện tại trong trò chơi?'],
 ko:['웹사이트 프로필','웹사이트 프로필 사진','기본적으로 게임 프로필 사진이 표시됩니다. 다른 사진을 올리면 게임 프로필은 그대로 두고 두 허브에서만 사용할 수 있습니다.','이미지 선택','사진 저장','사진 삭제','취소','JPG, PNG 또는 WebP · 최대 5MB. 정사각형으로 자릅니다.','저장 중…','사진이 저장되었습니다.','사진을 불러올 수 없습니다. 다시 시도하세요.','5MB 이하의 JPG, PNG 또는 WebP 이미지를 선택하세요.','웹사이트 사진을 삭제할까요?','저장할 수 없습니다. 다시 시도하세요.','게임 사진 사용','두 허브에서 업로드한 사진을 삭제하고 현재 게임 사진을 사용할까요?'],
 de:['Website-Profil','Dein Website-Profilbild','Standardmäßig erscheint dein Spielbild. Lade ein anderes Bild für beide Portale hoch, ohne dein Spielprofil zu ändern.','Bild auswählen','Bild speichern','Bild entfernen','Abbrechen','JPG, PNG oder WebP · bis 5 MB. Quadratischer Zuschnitt.','Wird gespeichert…','Bild gespeichert.','Bild konnte nicht geladen werden. Bitte erneut versuchen.','Wähle ein JPG-, PNG- oder WebP-Bild unter 5 MB.','Website-Profilbild entfernen?','Speichern fehlgeschlagen. Bitte erneut versuchen.','Spielbild verwenden','Das hochgeladene Bild aus beiden Portalen entfernen und dein aktuelles Spielbild verwenden?'],
 ar:['الملف الشخصي للموقع','صورتك على الموقع','تظهر صورة اللعبة تلقائيًا. يمكنك رفع صورة أخرى لاستخدامها في البوابتين من دون تغيير ملفك في اللعبة.','اختيار صورة','حفظ الصورة','إزالة الصورة','إلغاء','JPG أو PNG أو WebP حتى 5 ميغابايت. تُقص الصورة على شكل مربع.','جارٍ الحفظ…','تم حفظ الصورة.','تعذّر تحميل الصورة. حاول مرة أخرى.','اختر صورة JPG أو PNG أو WebP بحجم أقل من 5 ميغابايت.','هل تريد إزالة صورتك من الموقع؟','تعذّر الحفظ. حاول مرة أخرى.','استخدام صورة اللعبة','هل تريد إزالة الصورة المرفوعة من البوابتين واستخدام صورة اللعبة الحالية؟']
};
const style=document.createElement('link');style.rel='stylesheet';style.href=new URL('./website-profile.css?v=portal-theme-1',import.meta.url);document.head.append(style);
export function createWebsiteProfile({request}){
 let image=null,game=null,loaded=false,loading=null,identity='',options={},revision=0;
 const words=()=>copy[window.NovaHubI18n?.language||options.lang]||copy.en.map(window.NovaHubI18n?.t||String);
 let circle;
 function paint(node,upload,size=''){
  const initial=Array.from((options.name||'N').trim())[0]?.toUpperCase()||'N';
  node.className='website-avatar '+size;
  node.textContent=initial;
  const source=upload||game;
  if(!source)return;
  const img=document.createElement('img');
  img.alt='';img.referrerPolicy='no-referrer';
  img.onerror=()=>{
   if(img.parentNode!==node)return;
   if(upload&&game)paint(node,null,size);
   else node.textContent=initial;
  };
  node.replaceChildren(img);
  img.src=source;
 }
 function apply(data){
  image=rosterPhotoUrl(data.image)||null;
  game=rosterPhotoUrl(data.gameImage)||null;
  loaded=true;
  if(circle)paint(circle,image);
 }
 function load(refresh=false){
  if(!refresh&&(loading||loaded))return loading;
  const version=++revision;
  loading=request('get').then(data=>{if(revision===version)apply(data);})
   .finally(()=>{if(revision===version)loading=null;});
  return loading;
 }
 // A late roster read must never overwrite a newer upload or removal.
 const refresh=()=>load(true).catch(()=>{});
 window.addEventListener('nova-roster-photos-refreshed',refresh);
 window.addEventListener('nova-roster-imported',event=>{if(event.detail?.photosChanged!==false)refresh();});
 async function open(){
  const w=words(),dialog=document.createElement('dialog');dialog.className='website-profile-dialog';
  dialog.lang=window.NovaHubI18n?.language||options.lang;
  dialog.dir=dialog.lang==='ar'?'rtl':'ltr';
  dialog.setAttribute('translate','no');
  dialog.setAttribute('aria-label',w[1]);
  dialog.innerHTML=`<form method="dialog"><header><h2></h2><button class="wp-close" value="cancel" aria-label="${w[6]}">×</button></header><p class="wp-help"></p><div class="wp-preview"></div><label class="wp-choose"><span></span><input type="file" accept="image/jpeg,image/png,image/webp"></label><small></small><p class="wp-status" role="status" aria-live="polite"></p><footer><button type="button" class="wp-remove"></button><button value="cancel" class="wp-cancel"></button><button type="button" class="wp-save" disabled></button></footer></form>`;
  dialog.querySelector('h2').textContent=w[1];dialog.querySelector('.wp-help').textContent=w[2];dialog.querySelector('.wp-choose span').textContent=w[3];dialog.querySelector('small').textContent=w[7];
  const preview=dialog.querySelector('.wp-preview'),save=dialog.querySelector('.wp-save'),remove=dialog.querySelector('.wp-remove'),input=dialog.querySelector('input'),status=dialog.querySelector('.wp-status');
  save.textContent=w[4];remove.textContent=w[5];dialog.querySelector('.wp-cancel').textContent=w[6];let candidate=image,busy=false;
  paint(preview,image,'wp-large');document.body.append(dialog);dialog.showModal();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  const controls=disabled=>{
   busy=disabled;
   dialog.querySelectorAll('button,input').forEach(n=>n.disabled=disabled);
   remove.hidden=!image;
   remove.textContent=game?w[14]:w[5];
   if(!disabled)save.disabled=candidate===image;
  };
  controls(true);try{await load();candidate=image;paint(preview,image,'wp-large');}catch{status.textContent=w[10];}finally{controls(false);}
  input.addEventListener('change',async()=>{const file=input.files?.[0];if(!file)return;status.textContent='';if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){status.textContent=w[11];input.value='';return;}controls(true);let bitmap;
   try{bitmap=await createImageBitmap(file);const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const ctx=canvas.getContext('2d'),side=Math.min(bitmap.width,bitmap.height);ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,256,256);candidate=canvas.toDataURL('image/webp',.85);if(candidate.length>180000)throw Error();paint(preview,candidate,'wp-large');}catch{status.textContent=w[11];}finally{bitmap?.close();controls(false);}});
  async function persist(action){
   controls(true);status.textContent=w[8];
   const account=identity;
   try{
    const result=await request(action,action==='save'?candidate:undefined);
    if(account!==identity)return;
    revision++;loading=null;
    apply(result);candidate=image;input.value='';
    paint(preview,image,'wp-large');status.textContent=w[9];
   }catch{status.textContent=w[13];}finally{controls(false);}
  }
  save.addEventListener('click',()=>persist('save'));remove.addEventListener('click',()=>{if(confirm(game?w[15]:w[12]))persist('remove');});
 }
 return {mount({target,name,lang='en',key}){
  if(!target)return;
  options={name,lang};
  if(identity!==key){
   identity=key;revision++;image=null;game=null;loaded=false;loading=null;
  }
  let button=target.querySelector('.website-profile-trigger');
  if(!button){
   button=document.createElement('button');
   button.type='button';button.className='website-profile-trigger';
   button.title=copy.en[0];button.setAttribute('aria-label',copy.en[0]);
   circle=document.createElement('span');circle.dataset.websiteAvatar='';
   button.append(circle);button.addEventListener('click',open);
   target.append(button);
  }else circle=button.querySelector('[data-website-avatar]');
  paint(circle,image);
  return load()?.catch(()=>{});
 }};
}
