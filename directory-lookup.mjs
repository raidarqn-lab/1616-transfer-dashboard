// Share identical in-flight searches. While two reads are running, only the
// latest still-visible query should start when a slot opens. No result cache.
export function createDirectoryLookup(){
 const active=new Map();
 return async function lookup(key,current,read){
  while(current()){
   if(active.has(key))return active.get(key);
   if(active.size<2){
    const job=Promise.resolve().then(read);
    active.set(key,job);
    try{return await job;}finally{active.delete(key);}
   }
   await Promise.race(active.values()).catch(()=>{});
  }
 };
}
