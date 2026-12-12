// Lazy initialization is shared across rapid clicks; failed downloads can retry.
export function createFeatureLoader(load,initialize){
 let pending=null,ready=false;
 return async()=>{
  if(ready)return;
  if(!pending)pending=Promise.resolve().then(load).then(initialize).then(()=>{ready=true;}).catch(error=>{pending=null;throw error;});
  return pending;
 };
}

// Existing link positions preserve the cascade; unused sections don't block paint.
const styles=new WeakMap();
export function loadSectionStyles(document,view){
 return Promise.all([...document.querySelectorAll('[data-hub-style~="'+view+'"]')].map(link=>{
  if(styles.has(link))return styles.get(link);
  const pending=new Promise((resolve,reject)=>{
   const finish=error=>{clearTimeout(timer);link.removeEventListener('load',onLoad);link.removeEventListener('error',onError);if(error){styles.delete(link);link.removeAttribute('href');reject(error);}else resolve();};
   const onLoad=()=>finish(),onError=()=>finish(Error('This section could not be opened.'));
   const timer=setTimeout(onError,30000);
   link.addEventListener('load',onLoad,{once:true});link.addEventListener('error',onError,{once:true});link.href=link.dataset.href;
  });styles.set(link,pending);return pending;
 }));
}
