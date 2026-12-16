import {normalizeTrainRows} from './train-schedule.mjs?v=golden-hammer-1';
import {posterLanguages,renderNightExpress,departureMap} from './night-express.mjs?v=gold-line-1';
import {loadGoldArt,renderGoldLine} from './train-gold-line.mjs?v=gold-line-1';


const GAME_DAYS=['Radar Day','Building Day','Research Day','Hero Day','Troop Day','Enemy Buster','Preparation Day'];

// A member-facing snapshot always comes from the published week, never private edits.
export function buildTrainPromo({week,published,players=[]},language='shared'){
 const start=new Date(week+'T00:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!Number.isFinite(+start)||start.toISOString().slice(0,10)!==week||start.getUTCDay()!==1)throw Error('Choose a valid schedule week.');
 if(!published||!Array.isArray(published.rows))throw Error('Publish this week’s schedule before exporting.');
 const names=new Map(players.map(player=>[String(player.key),player.name]));
 const rows=normalizeTrainRows(published.rows);
 const assigned=(row,key,fallback)=>key&&row.trainType!=='purchased'?String(names.get(String(key))||fallback||''):null;
 const conductor=row=>row.playerKey&&row.giftPlayerKey?assigned(row,row.giftPlayerKey,row.giftName):assigned(row,row.playerKey,row.name||row.currentName);
 const vip=row=>assigned(row,row.vipPlayerKey,row.vipName);
 const details=(row,slot,day)=>conductor(row)?{
  title:String(row.award|| (slot===1?'Alliance Awards Train':day===0?'Golden Hammer Award':'Alliance Rotation')).trim(),
  reason:(row.giftPlayerKey?'Gift from '+(names.get(String(row.playerKey))||row.name)+' · ':'')+String(row.reason|| (slot===2?(day===0?'Selected by leadership.':'Regular member rotation turn.'):'')).trim()
 }:{title:'',reason:''};
 return {week,...departureMap(rows),language:Object.hasOwn(posterLanguages,language)?language:'en',days:Array.from({length:7},(_,day)=>{
  const awards=rows.find(row=>row.day===day&&row.slot===1),rotation=rows.find(row=>row.day===day&&row.slot===2),a=details(awards,1,day),r=details(rotation,2,day);
  return {date:new Date(+start+day*86400000).toISOString().slice(0,10),gameDay:GAME_DAYS[day],
   awards:conductor(awards),awardsVip:vip(awards),rotation:conductor(rotation),rotationVip:vip(rotation),
   awardsTitle:a.title,awardsReason:a.reason,rotationTitle:r.title,rotationReason:r.reason,goldenHammer:day===0};
 })};
}

export const renderTrainPromo=(promo,{createCanvas,art}={})=>promo.language==='shared'
 ?renderGoldLine(promo,art,createCanvas):renderNightExpress(promo,createCanvas);
const png=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('The promo image could not be created. Please try again.')),'image/png'));

// PNGs are already compressed. Store the twelve small files directly, one at a time.
const crcTable=Uint32Array.from({length:256},(_,crc)=>{
 for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 return crc>>>0;
});
function fields(...pairs){
 const data=new Uint8Array(pairs.reduce((sum,[size])=>sum+size,0)),view=new DataView(data.buffer);
 let offset=0;
 for(const [size,value] of pairs){
  if(size===2)view.setUint16(offset,value,true);else view.setUint32(offset,value,true);
  offset+=size;
 }
 return data;
}
export async function posterArchive(week,makeImage,onProgress=()=>{}){
 const files=[],directory=[],langs=Object.keys(posterLanguages);
 let offset=0;
 const [year,month,day]=week.split('-').map(Number);
 const date=(year-1980)<<9|month<<5|day;
 for(const lang of langs){
  onProgress(lang);
  const data=new Uint8Array(await (await makeImage(lang)).arrayBuffer());
  const name=new TextEncoder().encode('NvSP-Trains-'+week+'-'+lang+'.png');
  let crc=0xffffffff;
  for(const byte of data)crc=crcTable[(crc^byte)&255]^(crc>>>8);
  const common=fields([2,20],[2,0],[2,0],[2,0],[2,date],[4,crc^0xffffffff],[4,data.length],[4,data.length],[2,name.length],[2,0]);
  files.push(fields([4,0x04034b50]),common,name,data);
  directory.push(fields([4,0x02014b50],[2,20]),common,fields([2,0],[2,0],[2,0],[4,0],[4,offset]),name);
  offset+=30+name.length+data.length;
 }
 const size=directory.reduce((sum,chunk)=>sum+chunk.length,0);
 return new Blob([...files,...directory,fields([4,0x06054b50],[4,0],[2,langs.length],[2,langs.length],[4,size],[4,offset],[2,0])],{type:'application/zip'});
}
export async function openTrainPromo(input,{language='shared',opener=document.activeElement}={}){
 const promo=buildTrainPromo(input,language);
 const [art]=await Promise.all([loadGoldArt(),document.fonts?.ready]);
 const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
 const dialog=el('dialog'),heading=el('h2','Weekly train promo'),pick=el('select'),label=el('label'),view=el('div');
 dialog.className='train-publish-review train-promo-preview';
 heading.id='train-promo-title';dialog.setAttribute('aria-labelledby',heading.id);
 for(const [key,name] of Object.entries(posterLanguages)){
  const option=el('option',key==='shared'?'Gold Line · '+(window.NovaHubI18n?.t('Shared poster')||'Shared poster'):name);
  option.value=key;option.translate=false;if(key!=='shared')option.lang=key;pick.append(option);
 }
 pick.value=promo.language;label.append(el('span','Poster language'),pick);
 const note=el('p','Custom notes stay in their original language.'),status=el('span');
 status.setAttribute('role','status');status.translate=false;
 const footer=el('footer'),close=el('button','Close'),download=el('button','Download PNG'),all=el('button','Export all languages');
 close.onclick=()=>dialog.close();download.className='train-primary';
 const render=lang=>renderTrainPromo({...promo,language:lang},{art});
 function refresh(){
  view.replaceChildren(render(pick.value));
  note.hidden=pick.value==='shared';
  note.textContent='Custom notes stay in their original language.';
 }
 pick.onchange=refresh;refresh();
 async function save(bundle){
  pick.disabled=download.disabled=all.disabled=true;
  try{
   const blob=bundle?await posterArchive(promo.week,async lang=>{
    if(!dialog.open)throw Error();
    const canvas=render(lang);
    try{return await png(canvas);}finally{canvas.width=canvas.height=0;}
   },lang=>{status.textContent=posterLanguages[lang]+'…';}):await png(view.firstChild);
   if(!dialog.open)return;
   status.textContent='';
   const link=el('a');link.href=URL.createObjectURL(blob);
   link.download='NvSP-Trains-'+promo.week+(bundle?'-all.zip':'-'+pick.value+'.png');
   dialog.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  }catch{if(dialog.open){note.hidden=false;note.textContent='The promo image could not be created. Please try again.';}}
  finally{status.textContent='';pick.disabled=download.disabled=all.disabled=false;}
 }
 download.onclick=()=>save(false);all.onclick=()=>save(true);
 footer.append(status,close,all,download);dialog.append(heading,label,view,note,footer);document.body.append(dialog);
 dialog.addEventListener('close',()=>{dialog.remove();opener?.focus();},{once:true});
 try{dialog.showModal();pick.focus();}catch(error){dialog.remove();throw error;}
 return {week:promo.week,width:view.firstChild.width,height:view.firstChild.height};
}
