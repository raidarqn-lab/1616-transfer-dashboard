import {HUB_LANGUAGES,HUB_LANGUAGE_KEY,preferredLanguage} from './hub-i18n-core.mjs?v=3';

const $=selector=>document.querySelector(selector);
const token=location.hash.slice(1),language=$('#lang'),form=$('form'),fields=$('fieldset'),name=$('#ign'),tag=$('#alliance');
const closed='This link is invalid, expired or already used.',thanks='Thanks! Your reply is ready for review.';
let title=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(token)?'Still playing Last War?':closed;
let saved,copy={};
try{saved=localStorage.getItem(HUB_LANGUAGE_KEY)}catch{}
const labels=Array.from(form.querySelectorAll('span,p,button'),el=>[el,el.textContent]);
for(const [key,label] of Object.entries(HUB_LANGUAGES))language.append(new Option(label,key));
language.value=preferredLanguage(saved,navigator.languages);
function paint(){
 $('#title').textContent=copy[title]||title;
 for(const [el,label] of labels)el.textContent=copy[label]||label;
 form.hidden=title===closed||title===thanks;
}
async function translate(){
 const lang=language.value;
 let next={};
 try{
  if(lang!=='en'){
   const res=await fetch('./locales/hub/'+lang+'.json?v=game-info-1',{credentials:'omit'});
   if(!res.ok)throw Error();
   next=await res.json();
  }
 }catch{if(language.value===lang)language.value=document.documentElement.lang;return}
 if(language.value!==lang)return;
 copy=next;document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';paint();
}
function update(){
 const active=form.elements.playing.value==='yes';
 $('#details').hidden=name.disabled=tag.disabled=!active;
 $('button').disabled=!form.elements.playing.value||active&&(!name.value.trim()||!tag.value.trim());
}
form.oninput=update;
form.onsubmit=async event=>{
 event.preventDefault();
 if(fields.disabled||form.hidden||$('button').disabled)return;
 fields.disabled=true;$('#error').hidden=true;
 const playing=form.elements.playing.value==='yes';
 try{
  const response=await fetch('https://dycbjythqwumyzseskfh.supabase.co/functions/v1/nova-family/game-info',{
   method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({token,playing,...playing?{ign:name.value,alliance:tag.value.trim()}:{}}),signal:AbortSignal.timeout(12000)});
  if(response.status===410)title=closed;
  else if(response.ok&&(await response.json()).ok)title=thanks;
  else throw Error();
  form.reset();history.replaceState(null,'',location.pathname);paint();
 }catch{$('#error').hidden=false;fields.disabled=false}
};
language.onchange=translate;
update();paint();translate();
