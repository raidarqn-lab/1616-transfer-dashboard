// One queue per document, including in-flight work from a superseded overview.
// Shield checks and all user-initiated saves keep their own independent paths.
export function createReadQueue(){
 const reports=[],extras=[];
 let running=0,background=false;
 function drain(){
  while(running<3){
   const task=reports.shift()||(!background&&extras.shift());
   if(!task)return;
   const {read,secondary,signal,cancel,resolve,reject}=task;
   signal?.removeEventListener('abort',cancel);
   running++;
   if(secondary)background=true;
   Promise.resolve().then(()=>{
    signal?.throwIfAborted();
    return read();
   }).then(resolve,reject).finally(()=>{
    running--;
    if(secondary)background=false;
    drain();
   });
  }
 }
 return (read,{secondary=false,firstPage=false,signal}={})=>new Promise((resolve,reject)=>{
  signal?.throwIfAborted();
  const line=secondary?extras:reports;
  const task={read,secondary,signal,resolve,reject,cancel(){
   line.splice(line.indexOf(task),1);
   reject(signal.reason);
  }};
  signal?.addEventListener('abort',task.cancel,{once:true});
  // Start the roster page that determines which other pages are needed
  // before filling spare slots with reports that take a single request.
  if(firstPage)line.unshift(task);
  else line.push(task);
  drain();
 });
}

// Opt in only at a known read site. The underlying transport also accepts
// writes, so never infer retry safety from a URL, status or HTTP method.
export async function recoverRead(read,{signal,visible=()=>!globalThis.document?.hidden}={}){
 try{return await read();}
 catch(error){
  if(!error?.transient||signal?.aborted||!visible())throw error;
  // Back off outside the queue so other cards can continue to load.
  await new Promise(resolve=>setTimeout(resolve,450+Math.random()*450));
  if(signal?.aborted||!visible())throw error;
  return read();
 }
}
