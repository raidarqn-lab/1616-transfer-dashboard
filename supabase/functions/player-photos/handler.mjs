// Only the private queue selects source URLs. Browser requests supply a player key.
const bucket='nova-player-photos';
const origins=new Set(['https://portal.join1616.com','https://raidarqn-lab.github.io']);
const maxBytes=2*1024*1024;
const cdn=/^https:\/\/lastwar-cdn\.akamaized\.net\/[a-zA-Z0-9/_.?=%&+-]+$/;
const objectPath=id=>'game/'+id;
const jsonHeaders={'Content-Type':'application/json'};
async function bounded(response,limit){
 if(!response.body||Number(response.headers.get('content-length'))>limit)throw Error('length');
 const chunks=[];let length=0;
 for await(const c of response.body){
  length+=c.byteLength;
  if(length>limit)throw Error('length');
  chunks.push(c);
 }
 const bytes=new Uint8Array(length);
 let i=0;for(const c of chunks){bytes.set(c,i);i+=c.byteLength;}
 return bytes;
}
function imageType(b){
 if(b.length<16)return '';
 if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if([137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n))return 'image/png';
 if(String.fromCharCode(...b.slice(0,4),...b.slice(8,12))==='RIFFWEBP')return 'image/webp';
 return '';
}
export function photoHandler({url,service,fetcher=fetch}){
 const request=(path,options)=>fetcher(url+path,{redirect:'error',signal:AbortSignal.timeout(12000),...options});
 const internal=(path,options={})=>request(path,{...options,headers:{...options.headers,apikey:service}});
 async function post(path,body){
  const res=await internal(path,{method:'POST',headers:jsonHeaders,body:JSON.stringify(body)});
  if(!res.ok)throw Error('service');
  return res;
 }
 async function archive({id,url:source}){
  if(!cdn.test(source)||source.length>2048)return 'invalid source';
  let image;
  try{
   const r=await fetcher(source,{redirect:'error',signal:AbortSignal.timeout(7000),credentials:'omit'});
   if(!r.ok)return 'source '+r.status;
   image=await bounded(r,maxBytes);
  }catch{return 'source unavailable';}
  const type=imageType(image);
  if(!type)return 'unsupported format';
  const path='/storage/v1/object/'+bucket+'/'+objectPath(id);
  try{
   const r=await internal(path,{method:'POST',headers:{'Content-Type':type,'x-upsert':'false','cache-control':'private, max-age=60'},body:image});
   if(r.ok)return null;
   // A worker may have stopped between a successful upload and its receipt.
   if((r.status===409||r.status===400)&&(await internal(path,{method:'HEAD'})).ok)return null;
   return 'upload '+r.status;
  }catch{return 'upload unavailable';}
 }
 async function work(ticket){
  const jobs=await (await post('/rest/v1/rpc/nova_photo_claim',{worker_ticket:ticket})).json();
  if(!Array.isArray(jobs))return null;
  let archived=0;
  async function run(){
   while(jobs.length){
    const job=jobs.shift(),problem=await archive(job);
    await post('/rest/v1/rpc/nova_photo_finish',{job:job.id,attempt:job.tries,problem});
    if(!problem)archived++;
   }
  }
  const claimed=jobs.length;
  await Promise.all([run(),run(),run()]);
  return {claimed,archived};
 }
 async function gallery(rows){
  const paths=[...new Set(rows.filter(r=>/^[0-9a-f-]{36}$/.test(r.asset)).map(r=>objectPath(r.asset)))];
  const links=new Map();
  for(let i=0;i<paths.length;i+=100){
   try{
    const r=await post('/storage/v1/object/sign/'+bucket,{paths:paths.slice(i,i+100),expiresIn:900});
    for(const item of await r.json()){
     if(item.signedURL?.startsWith('/object/sign/'+bucket+'/'+item.path+'?'))
      links.set(item.path,url+'/storage/v1'+item.signedURL);
    }
   }catch{/* CDN originals are still usable while Storage is unavailable. */}
  }
  return rows.map(({asset,...rest})=>({...rest,copy:links.get(objectPath(asset))}));
 }
 return async req=>{
  const origin=req.headers.get('origin');
  const headers={...jsonHeaders,'Cache-Control':'no-store',Vary:'Origin'};
  const reply=(status,data={})=>new Response(JSON.stringify(data),{status,headers});
  try{
   if(!service||!service.startsWith('sb_secret_'))return reply(503);
   const ticket=req.headers.get('x-photo-worker');
   if(!origin&&req.method==='POST'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(ticket||'')){
    const receipt=await work(ticket);
    return receipt?reply(200,receipt):reply(403);
   }
   if(!origins.has(origin))return reply(403);
   Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type,apikey,x-portal-token','Access-Control-Allow-Methods':'POST,OPTIONS'});
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
   if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reply(400);
   const token=req.headers.get('x-portal-token'),key=req.headers.get('apikey');
   if(!token||!key?.startsWith('sb_publishable_'))return reply(403);
   let playerKey;
   try{({playerKey}=JSON.parse(new TextDecoder().decode(await bounded(req,2048))));}catch{return reply(400);}
   if(typeof playerKey!=='string'||!playerKey.trim()||playerKey.length>200)return reply(400);
   // Forward only the caller's credentials to the existing authentication layer.
   const r=await request('/functions/v1/nova-bounty',{method:'POST',
    headers:{...jsonHeaders,apikey:key,origin,'X-Portal-Token':token},
    body:JSON.stringify({action:'profile',playerKey,photoHistoryOnly:true,includeActivity:false})});
   if(!r.ok)return reply(r.status===401||r.status===403?403:503);
   const data=await r.json();
   if(data.key!==playerKey||!Array.isArray(data.photoHistory))return reply(403);
   return reply(200,{photos:await gallery(data.photoHistory)});
  }catch{return reply(503);}
 };
}
