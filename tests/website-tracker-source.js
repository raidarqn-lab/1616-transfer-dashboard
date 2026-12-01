/* First-party anonymous counts. Never send URLs, codes, names or form values. */
(function(){
 'use strict';
 const endpoint='https://dycbjythqwumyzseskfh.supabase.co/rest/v1/rpc/record_website_event';
 const key='sb_publishable_DPRrMoxgV0zEFoH9SKNZFQ_jde16Nzk';
 const languages=['en','fr','de','es','pt','ko','vi','ar'];
 const events=['page_view','language_selected','application_start','application_submitted','application_lookup','application_edit'];
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const page=location.pathname.endsWith('application.html')?'application':'home';
 if(!['join1616.com','www.join1616.com','raidarqn-lab.github.io'].includes(location.hostname)||navigator.doNotTrack==='1'||navigator.globalPrivacyControl===true)return;
 const read=(storage,k)=>{try{return JSON.parse(storage.getItem(k));}catch{return null;}};
 const write=(storage,k,v)=>{try{storage.setItem(k,JSON.stringify(v));}catch{}};
 const storage=name=>{try{return window[name];}catch{return null;}};
 const local=storage('localStorage'),sessionStore=storage('sessionStorage');
 let visitor=read(local,'join1616-analytics-visitor'),session=read(sessionStore,'join1616-analytics-session');
 const now=Date.now();
 if(!uuid.test(visitor?.id||'')||!Number.isFinite(visitor?.expires)||visitor.expires<now){visitor={id:crypto.randomUUID(),expires:now+30*86400000};write(local,'join1616-analytics-visitor',visitor);}
 const source=()=>{try{const h=new URL(document.referrer).hostname;if(h===location.hostname||h==='www.join1616.com'||h==='join1616.com')return 'direct';if(/(^|\.)discord\.(com|gg)$/.test(h))return 'discord';if(/(^|\.)(facebook\.com|fb\.com)$/.test(h))return 'facebook';if(/(^|\.)google\.[a-z.]+$/.test(h))return 'google';return 'other';}catch{return 'direct';}};
 const refreshSession=()=>{if(!uuid.test(session?.id||'')||!Number.isFinite(session?.last)||!Array.isArray(session?.sent)||!['direct','discord','facebook','google','other'].includes(session?.source)||Date.now()-session.last>30*60000){session={id:crypto.randomUUID(),last:Date.now(),source:source(),sent:[]};}session.last=Date.now();write(sessionStore,'join1616-analytics-session',session);};
 let currentLanguage=languages.includes(new URLSearchParams(location.search).get('lang'))?new URLSearchParams(location.search).get('lang'):'unknown';
 function track(event,details={}){
  try{
   if(!events.includes(event))return;
   refreshSession();
   if(languages.includes(details.language))currentLanguage=details.language;
   const once=event==='language_selected'?event+':'+currentLanguage:event;
   if(event!=='page_view'&&session.sent.includes(once))return;
   if(event!=='page_view'){session.sent.push(once);write(sessionStore,'join1616-analytics-session',session);}
   const data={id:crypto.randomUUID(),visitor:visitor.id,session:session.id,event,page,language:currentLanguage,source:session.source};
   fetch(endpoint,{method:'POST',credentials:'omit',keepalive:true,headers:{'Content-Type':'application/json',apikey:key},body:JSON.stringify({event_data:data})}).catch(()=>{});
  }catch{/* Analytics must never interrupt an application. */}
 }
 window.frontierAnalytics={track};
 track('page_view');
 if(page==='application'&&new URLSearchParams(location.search).get('mode')==='lookup')track('application_lookup');
 document.addEventListener('click',event=>{const language=event.target.closest('[data-lang]')?.dataset.lang;if(language)track('language_selected',{language});});
})();
