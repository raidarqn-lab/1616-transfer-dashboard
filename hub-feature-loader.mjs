// Lazy initialization is shared across rapid clicks; failed downloads can retry.
export function createFeatureLoader(load,initialize){
 let pending=null,ready=false;
 return async()=>{
  if(ready)return;
  if(!pending)pending=Promise.resolve().then(load).then(initialize).then(()=>{ready=true;}).catch(error=>{pending=null;throw error;});
  return pending;
 };
}
