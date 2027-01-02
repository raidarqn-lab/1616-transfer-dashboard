import {mutationRoots} from './hub-dom-updates.mjs?v=1';
import {HUB_LANGUAGES,HUB_LANGUAGE_KEY,preferredLanguage,createTranslator} from './hub-i18n-core.mjs?v=3';

// Only shipped interface copy is translated. No page content is sent off-device.
const root=document.documentElement,textState=new WeakMap(),attributeState=new WeakMap(),cache=new Map([['en',{}]]);
const attributes=['label','aria-label','aria-description','aria-valuetext','placeholder','title','alt','data-tooltip'];
const protectedContent='script,style,textarea,code,pre,[contenteditable],[translate="no"],[data-i18n-preserve],.guidelines-published p,.source-evidence,#profile-heading,#directory-profile-title,.player-record-hero h2,.screenshot-source,.train-conductor-name,.train-today-name,.rw-name,.ds-matrix-name,.roster-name,.player-name,.person-name,.member-name,.ww-person strong,.ww-avatar,.ww-impact>strong,.ww-waiting strong,.member-identity-text>strong,.member-monogram,.contact-name,.player-identity strong,[data-player-name],[data-member-name],#hub-identity,[data-local-clock],[data-server-clock],#local-time,#server-time';
let language='en',translate=value=>String(value??''),request=0,queued=false;
const pending=new Set();
let saved;try{saved=localStorage.getItem(HUB_LANGUAGE_KEY);}catch{}
const initial=preferredLanguage(saved,navigator.languages||[navigator.language]);
const select=document.getElementById('hub-language'),status=document.getElementById('hub-language-status');
for(const [value,label]of Object.entries(HUB_LANGUAGES)){const option=document.createElement('option');option.value=value;option.textContent=label;option.lang=value;select.append(option);}
select.value='en';
function preserve(element){
 if(!element||element.closest(protectedContent))return true;
 const option=element.closest('option');
 // Player IDs and usernames must never become translated labels or submitted values.
 if(option&&(/^(?:[0-9]{3,}|[0-9a-f]{8}-[0-9a-f-]{27,}|(?:player|contact|uid|p):)/i.test(option.value)||option.closest('select[data-player],select[data-member],select[data-roster],select[name="playerKey"],select[name="playerId"],select[name="engineer"],select[name="warleader"]')))return true;
 return false;
}
function changeText(node){
 if(preserve(node.parentElement)||!node.nodeValue?.trim())return;
 const current=node.nodeValue;let state=textState.get(node);
 if(!state||current!==state.output)state={source:current};
 const output=translate(state.source);if(current!==output)node.nodeValue=output;
 state.output=output;textState.set(node,state);
}
function changeAttributes(element){
 if(preserve(element))return;
 const states=attributeState.get(element)||{};
 for(const attribute of attributes){
  if(!element.hasAttribute(attribute))continue;const current=element.getAttribute(attribute);let state=states[attribute];
  if(!state||state.output!==current)state={source:current};
  const output=translate(state.source);if(output!==current)element.setAttribute(attribute,output);
  state.output=output;states[attribute]=state;
 }
 attributeState.set(element,states);
}
function localize(scope=document.body){
 if(!scope)return;
 if(scope.nodeType===3){changeText(scope);return;}
 if(scope.nodeType!==1||preserve(scope))return;
 // Caption changes must never change what a native form submits.
 for(const option of scope.querySelectorAll('option:not([value])'))option.setAttribute('value',option.textContent);
 if(scope.matches('option:not([value])'))scope.setAttribute('value',scope.textContent);
 changeAttributes(scope);
 const walker=document.createTreeWalker(scope,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{acceptNode(node){return node.nodeType===1&&preserve(node)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT;}});
 let node;while(node=walker.nextNode()){if(node.nodeType===3)changeText(node);else changeAttributes(node);}
}
const observer=new MutationObserver(records=>{
 for(const record of records){
  if(record.type==='childList')record.addedNodes.forEach(node=>pending.add(node));else pending.add(record.target);
 }
 if(queued||!pending.size)return;queued=true;
 requestAnimationFrame(()=>{queued=false;if(language==='en')return;observer.disconnect();const nodes=mutationRoots(pending);pending.clear();for(const node of nodes)localize(node);observe();});
});
function observe(){observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});}
async function apply(next,{persist=true}={}){
 next=preferredLanguage(next);const currentRequest=++request;
 select.setAttribute('aria-busy','true');status.textContent='';
 try{
  if(!cache.has(next)){
   const [response,members,war,report,eligibility,train]=await Promise.all([
    fetch(new URL('./locales/hub/'+next+'.json?v=name-history-1',import.meta.url)),
    import('./locales/hub/member-logs.mjs?v=1').catch(()=>null),
    import('./locales/hub/war-logs.mjs?v=10').catch(()=>null),
    import('./locales/hub/war-report.mjs?v=1').catch(()=>null),
    import('./locales/hub/eligibility.mjs?v=1').catch(()=>null),
    import('./locales/hub/train-times.mjs?v=1').catch(()=>null)
   ]);
   if(!response.ok)throw Error('language');const data=await response.json();if(!data||typeof data!=='object'||Array.isArray(data)||Object.values(data).some(value=>typeof value!=='string'))throw Error('language');cache.set(next,{...members?.memberLabels(next),...war?.warLabels(next),...report?.reportLabels(next),...eligibility?.eligibilityLabels(next),...data,...train?.trainLabels(next)});
  }
  if(currentRequest!==request)return false;
  const previous=language;observer.disconnect();pending.clear();language=next;translate=createTranslator(cache.get(next),{language:next});root.lang=next;root.dir=next==='ar'?'rtl':'ltr';select.value=next;
  document.getElementById('hub-language-code').textContent=({'zh-CN':'简中','zh-TW':'繁中'})[next]||next.toUpperCase();
  document.getElementById('hub-language-name').textContent=HUB_LANGUAGES[next];
  if(persist)try{localStorage.setItem(HUB_LANGUAGE_KEY,next);}catch{}
  // English is the source text. Restore it once when switching back, then
  // avoid walking every new table row, menu item and clock tick.
  if(next!=='en'||previous!=='en'){localize();localize(document.querySelector('title'));}
  // Native selectedcontent may keep a clone in the old language after
  // changing option text. Refresh its label without changing the selection.
  for(const label of document.querySelectorAll('select > button[data-hub-select-button] > selectedcontent')){
   const option=label.closest('select').selectedOptions[0];
   if(option&&label.textContent!==option.textContent)label.replaceChildren(...Array.from(option.childNodes,n=>n.cloneNode(true)));
  }
  select.setAttribute('aria-label',translate('Interface language'));
  if(next!=='en')observe();
  window.dispatchEvent(new CustomEvent('nova-language-change',{detail:{language:next}}));return true;
 }catch{
  if(currentRequest!==request)return false;select.value=language;status.textContent=translate('Could not load this language. Please try again.');return false;
 }finally{if(currentRequest===request)select.removeAttribute('aria-busy');}
}
select.addEventListener('change',()=>apply(select.value));
window.addEventListener('storage',event=>{if(event.key===HUB_LANGUAGE_KEY)apply(event.newValue,{persist:false});});
// Native confirmations are part of the interface too; default input values stay intact.
for(const method of ['alert','confirm','prompt']){const native=window[method].bind(window);window[method]=(message,...args)=>native(translate(message),...args);}
function source(node){if(!node)return '';if(node.nodeType===3){const state=textState.get(node);return state&&node.nodeValue===state.output?state.source:node.nodeValue;}return node.childNodes?[...node.childNodes].map(source).join(''):node.textContent||'';}
function attributeSource(element,name){const current=element?.getAttribute(name),state=attributeState.get(element)?.[name];return state&&state.output===current?state.source:current;}
window.NovaHubI18n=Object.freeze({get language(){return language;},t:value=>translate(value),source,attributeSource,setLanguage:apply});
apply(initial,{persist:false});
