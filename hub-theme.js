// Runs before styles paint. No authentication or page data is involved.
(()=>{
 const key='nova-portal-theme',root=document.documentElement;
 const valid=value=>value==='dark'?'dark':'light';
 let theme='light';try{theme=valid(localStorage.getItem(key));}catch{}
 root.dataset.hubTheme=theme;
 function paint(){const button=document.getElementById('hub-theme-toggle');if(!button)return;button.setAttribute('aria-checked',String(theme==='dark'));button.title='Switch to '+(theme==='dark'?'light':'dark')+' mode';button.querySelector('[data-theme-label]').textContent=theme==='dark'?'Dark':'Light';}
 function apply(next,persist){theme=valid(next);root.dataset.hubTheme=theme;paint();if(persist)try{localStorage.setItem(key,theme);}catch{}window.dispatchEvent(new CustomEvent('nova-theme-change',{detail:{theme}}));}
 function setup(){paint();const button=document.getElementById('hub-theme-toggle');button?.addEventListener('click',()=>{const next=theme==='dark'?'light':'dark';if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   // A second theme click can cancel the first transition before it starts.
   const transition=document.startViewTransition(()=>apply(next,true));
   transition?.ready?.catch(error=>{if(error.name!=='AbortError')throw error;});
  }else apply(next,true);});}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
 window.addEventListener('storage',event=>{if(event.key===key)apply(event.newValue,false);});
})();
