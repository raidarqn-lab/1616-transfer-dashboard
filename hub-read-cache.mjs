// Session-local reads only. Writes and invalidation cannot be undone by an older response.
export function createReadCache({ttl=30000,limit=20,now=Date.now}={}){
 const saved=new Map(),pending=new Map();let generation=0;
 return {
  clear(){generation++;saved.clear();pending.clear();},
  async load(key,read,{force=false}={}){
   const cached=saved.get(key);if(!force&&cached&&now()-cached.at<ttl)return cached.value;
   if(pending.has(key))return pending.get(key);
   const version=generation;
   const job=Promise.resolve().then(read).then(value=>{
    if(version===generation){if(saved.size>=limit&&!saved.has(key))saved.delete(saved.keys().next().value);saved.set(key,{value,at:now()});}
    return value;
   });pending.set(key,job);
   try{return await job;}finally{if(pending.get(key)===job)pending.delete(key);}
  }
 };
}
