const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
// Only a non-exportable signing key and its public registration are durable.
// Every tab still uses its own short-lived server session.
export function keyStore(operation,id,record){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('nova-portal-devices',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('keys');
  open.onblocked=open.onerror=()=>reject(Error('Device storage unavailable'));
  open.onsuccess=()=>{
   const db=open.result;
   try{
    const tx=db.transaction('keys',operation==='get'?'readonly':'readwrite');
    const store=tx.objectStore('keys');
    const req=operation==='put'?store.put(record,id):store[operation](id);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
   }catch(error){reject(error)}finally{db.close()}
  };
 });
}
export async function generate(){
 const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
 return {privateKey:keys.privateKey,publicKey:hex(await crypto.subtle.exportKey('raw',keys.publicKey))};
}
export async function resume(id,manualAuth,forget){
  const record=await keyStore('get',id);
  if(!record||Date.parse(record.expiresAt)<=Date.now()){await forget(id);return null}
  const {nonce}=await manualAuth('device-start',{deviceId:id});
  if(!/^[0-9a-f]{64}$/.test(nonce))throw Error('Invalid challenge');
  const message=new TextEncoder().encode('nova-portal-device-v1|'+id+'|'+nonce);
  const signature=hex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},record.privateKey,message));
  return manualAuth('device-resume',{deviceId:id,deviceKey:record.publicKey,nonce,signature});
}
