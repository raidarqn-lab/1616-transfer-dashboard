import {customTimes,departureTime,byDeparture} from './train-departures.mjs?v=times-1';
import {normalizeTrainRows} from './train-schedule.mjs?v=golden-hammer-1';
import {posterLanguages,departureMap} from './night-express.mjs?v=gold-line-1';
import {loadGoldArt,renderGoldLine} from './train-gold-line.mjs?v=times-1';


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
 return {week,...departureMap(rows),...(customTimes(rows)?{times:[...rows].sort(byDeparture).map(departureTime)}:{}),language:Object.hasOwn(posterLanguages,language)?language:'en',days:Array.from({length:7},(_,day)=>{
  const awards=rows.find(row=>row.day===day&&row.slot===1),rotation=rows.find(row=>row.day===day&&row.slot===2),a=details(awards,1,day),r=details(rotation,2,day);
  return {date:new Date(+start+day*86400000).toISOString().slice(0,10),gameDay:GAME_DAYS[day],
   awards:conductor(awards),awardsVip:vip(awards),rotation:conductor(rotation),rotationVip:vip(rotation),
   awardsTitle:a.title,awardsReason:a.reason,rotationTitle:r.title,rotationReason:r.reason,goldenHammer:day===0};
 })};
}

const png=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('The promo image could not be created. Please try again.')),'image/png'));

export async function openTrainPromo(input,{opener=document.activeElement}={}){
 const promo=buildTrainPromo(input);
 const [art]=await Promise.all([loadGoldArt(),document.fonts?.ready]);
 const canvas=renderGoldLine(promo,art);
 const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
 const dialog=el('dialog'),heading=el('h2','Gold Line');
 dialog.className='train-publish-review train-promo-preview';
 heading.translate=false;heading.id='train-promo-title';dialog.setAttribute('aria-labelledby',heading.id);
 const note=el('p');note.hidden=true;note.setAttribute('role','alert');
 const footer=el('footer'),close=el('button','Close'),download=el('button','Download PNG');
 close.onclick=()=>dialog.close();download.className='train-primary';
 download.onclick=async()=>{
  download.disabled=true;note.hidden=true;
  try{
   const blob=await png(canvas);
   if(!dialog.open)return;
   const link=el('a');link.href=URL.createObjectURL(blob);
   link.download='NvSP-Gold-Line-'+promo.week+'.png';
   dialog.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  }catch{if(dialog.open){note.hidden=false;note.textContent='The promo image could not be created. Please try again.';}}
  finally{download.disabled=false;}
 };
 footer.append(close,download);dialog.append(heading,canvas,note,footer);document.body.append(dialog);
 dialog.addEventListener('close',()=>{dialog.remove();opener?.focus();},{once:true});
 try{dialog.showModal();download.focus({preventScroll:true});}catch(error){dialog.remove();throw error;}
 return {week:promo.week,width:canvas.width,height:canvas.height};
}
