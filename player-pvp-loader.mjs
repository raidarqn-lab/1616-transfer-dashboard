import {createReadCache} from './hub-read-cache.mjs?v=1';

// One open record owns its history. Start the data and renderer independently.
export function createStormPanel(call,playerKey,{
 load=()=>import('./player-pvp.mjs?v=3'),now=Date.now
}={}){
 const cache=createReadCache({ttl:20000,limit:1,now});
 const fetchHistory=async()=>{
  const data=await call({action:'hub-content-list',kind:'nvsp-player',playerKey});
  if(!Array.isArray(data?.events)||!Object.hasOwn(data,'uid'))throw Error('Invalid profile');
  return data;
 };
 function read(refresh=false){
  // A tab switch during Refresh must join the new read, including when it fails.
  if(refresh)cache.clear();
  return cache.load(playerKey,fetchHistory);
 }
 let renderer;
 const getRenderer=()=>renderer??=load().catch(error=>{renderer=null;throw error;});
 // A speculative failure must neither block the main record nor poison a later retry.
 function warm(){
  read().catch(()=>{});
  getRenderer().catch(()=>{});
 }
 async function mount(panel,options){
  panel.textContent='Loading…';
  const history=read();
  history.catch(()=>{});
  const {renderProfile}=await getRenderer();
  if(!panel.isConnected)return;
  // Only the first paint uses the captured request. Refresh always reads the server.
  await renderProfile(panel,{...options,read},history);
 }
 return {read,warm,mount};
}
