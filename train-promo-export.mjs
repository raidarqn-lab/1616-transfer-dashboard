import {normalizeTrainRows} from './train-schedule.mjs?v=golden-hammer-1';
import {HUB_LANGUAGES} from './hub-i18n-core.mjs?v=2';

import {trainTimes} from './train-messages.mjs?v=times-1';
const GAME_DAYS=['Radar Day','Building Day','Research Day','Hero Day','Troop Day','Enemy Buster','Preparation Day'];

// A member-facing snapshot always comes from the published week, never private edits.
export function buildTrainPromo({week,published,players=[]},language='en'){
 const start=new Date(week+'T00:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!Number.isFinite(+start)||start.toISOString().slice(0,10)!==week||start.getUTCDay()!==1)throw Error('Choose a valid schedule week.');
 if(!published||!Array.isArray(published.rows))throw Error('Publish this week’s schedule before exporting.');
 const names=new Map(players.map(player=>[String(player.key),player.name]));
 const rows=normalizeTrainRows(published.rows);
 const conductor=row=>row.playerKey&&row.trainType!=='purchased'?String(names.get(String(row.playerKey))||row.name||row.currentName||''):null;
 const details=(row,slot,day)=>conductor(row)?{
  title:String(row.award|| (slot===1?'Alliance Awards Train':day===0?'Golden Hammer Award':'Alliance Rotation')).trim(),
  reason:String(row.reason|| (slot===2?(day===0?'Selected by leadership.':'Regular member rotation turn.'):'')).trim()
 }:{title:'',reason:''};
 return {week,language:Object.hasOwn(HUB_LANGUAGES,language)?language:'en',days:Array.from({length:7},(_,day)=>{
  const awards=rows.find(row=>row.day===day&&row.slot===1),rotation=rows.find(row=>row.day===day&&row.slot===2),a=details(awards,1,day),r=details(rotation,2,day);
  return {date:new Date(+start+day*86400000).toISOString().slice(0,10),gameDay:GAME_DAYS[day],awards:conductor(awards),rotation:conductor(rotation),awardsTitle:a.title,awardsReason:a.reason,rotationTitle:r.title,rotationReason:r.reason,goldenHammer:day===0};
 })};
}

const palette={paper:'#FFF8E8',ink:'#07565B',muted:'#566865',line:'#D8DFD5',gold:'#8C601A',tint:'#EDF1E8'};
const fontFamily='"Source Sans 3", "Noto Sans Arabic", "Noto Sans KR", system-ui, sans-serif';
const segments=value=>typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(value)].map(part=>part.segment):Array.from(value);
function wrap(ctx,value,width){
 const lines=[];let line='';
 for(const word of String(value).split(/\s+/)){
  if(line&&ctx.measureText(line+' '+word).width<=width){line+=' '+word;continue;}
  if(line){lines.push(line);line='';}
  for(const char of segments(word)){if(line&&ctx.measureText(line+char).width>width){lines.push(line);line='';}line+=char;}
 }
 if(line)lines.push(line);return lines;
}
export function renderTrainPromo(promo,{translate=value=>value,createCanvas=()=>document.createElement('canvas')}={}){
 const canvas=createCanvas(),ctx=canvas.getContext('2d');if(!ctx)throw Error('Image export is unavailable in this browser.');
 const W=1440,pad=64,gap=38,dayWidth=224,contentWidth=W-pad*2,columnWidth=(contentWidth-dayWidth-gap*2)/2;
 const rtl=promo.language==='ar',align=rtl?'right':'left',edge=offset=>rtl?W-pad-offset:pad+offset;
 const font=(size,weight=400)=>`${weight} ${size}px ${fontFamily}`;
 const block=(value,size,width,weight=400)=>{ctx.font=font(size,weight);return {value:String(value),size,weight,lines:wrap(ctx,value,width),leading:Math.ceil(size*1.3)};};
 const height=b=>b.lines.length*b.leading;
 const name=value=>{let b=block(value||translate('To be announced'),34,columnWidth,700);while(b.lines.length>2&&b.size>28)b=block(b.value,b.size-2,columnWidth,700);return b;};
 const directions=value=>/^[^A-Za-z\p{Script=Hangul}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(value)?'rtl':'ltr';
 const columns=[{key:'awards',label:'Alliance Awards Train',description:'Performance awards, recognition and R4 or R3+ turns.'},{key:'rotation',label:'Alliance Rotation Train',description:'Monday: Golden Hammer, chosen by leadership. Tuesday–Sunday: regular member turns.'}];
 const title=block(translate('Your week on the rails.'),64,contentWidth,700),resetNote=block(translate(trainTimes),23,contentWidth),heroHeight=150+height(title)+70+height(resetNote)+10;
 const introWidth=(contentWidth-gap)/2,intros=columns.map(c=>({title:block(translate(c.label),29,introWidth,700),description:block(translate(c.description),23,introWidth)}));
 const introHeight=56+Math.max(...intros.map(i=>height(i.title)+12+height(i.description)))+32;
 const headings=[block(translate('Day / date'),24,dayWidth,700),...columns.map(c=>block(translate(c.label),24,columnWidth,700))];
 const headerHeight=Math.max(...headings.map(height))+36,tableY=heroHeight+introHeight;
 const date=value=>new Date(value+'T00:00:00Z');
 const weekday=new Intl.DateTimeFormat(promo.language,{weekday:'long',timeZone:'UTC'}),shortDate=new Intl.DateTimeFormat(promo.language,{day:'2-digit',month:'short',timeZone:'UTC'});
 const rows=promo.days.map(day=>{
  const dayName=block(weekday.format(date(day.date)),34,dayWidth,700),gameDay=block(translate(day.gameDay),25,dayWidth,600),dayDate=block(shortDate.format(date(day.date)),22,dayWidth);
  const cells=columns.map(c=>({name:name(day[c.key]),title:block(translate(day[c.key+'Title']),24,columnWidth,600),reason:block(translate(day[c.key+'Reason']),23,columnWidth)}));
  return {dayName,gameDay,dayDate,cells,height:Math.max(height(dayName)+8+height(gameDay)+8+height(dayDate),...cells.map(c=>height(c.name)+(c.title.value?12+height(c.title):0)+(c.reason.value?6+height(c.reason):0)))+56};
 });
 const H=tableY+headerHeight+rows.reduce((sum,row)=>sum+row.height,0)+102;
 canvas.width=W;canvas.height=H;ctx.fillStyle=palette.paper;ctx.fillRect(0,0,W,H);
 const draw=(b,x,y,color=palette.ink,direction=rtl?'rtl':'ltr')=>{ctx.font=font(b.size,b.weight);ctx.fillStyle=color;ctx.direction=direction;ctx.textAlign=align;ctx.textBaseline='top';b.lines.forEach((line,i)=>ctx.fillText(line,x,y+i*b.leading));};
 const rule=y=>{ctx.strokeStyle=palette.line;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(W-pad,y);ctx.stroke();};
 ctx.fillStyle=palette.ink;ctx.fillRect(0,0,W,heroHeight);
 draw(block('NOVA SAPPHIRE / 1616',22,contentWidth,600),edge(0),48,palette.paper,'ltr');
 draw(title,edge(0),115,palette.paper);
 const dates=new Intl.DateTimeFormat(promo.language,{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
 const range=dates.formatRange?dates.formatRange(date(promo.week),date(promo.days[6].date)):dates.format(date(promo.week))+' – '+dates.format(date(promo.days[6].date));
 draw(block(range,26,contentWidth),edge(0),127+height(title),palette.paper);
 draw(resetNote,edge(0),169+height(title),palette.paper);
 intros.forEach((intro,i)=>{const x=edge(i*(introWidth+gap));draw(intro.title,x,heroHeight+38);draw(intro.description,x,heroHeight+50+height(intro.title),palette.muted);});
 ctx.fillStyle=palette.tint;ctx.fillRect(pad-20,tableY,contentWidth+40,headerHeight);ctx.fillStyle=palette.ink;ctx.fillRect(pad-20,tableY,contentWidth+40,4);
 const offsets=[0,dayWidth+gap,dayWidth+gap+columnWidth+gap];
 headings.forEach((heading,i)=>draw(heading,edge(offsets[i]),tableY+18,i===2?palette.gold:palette.ink));
 let y=tableY+headerHeight;
 rows.forEach(row=>{
  draw(row.dayName,edge(0),y+28);draw(row.gameDay,edge(0),y+36+height(row.dayName));draw(row.dayDate,edge(0),y+44+height(row.dayName)+height(row.gameDay),palette.muted);
  row.cells.forEach((cell,i)=>{const x=edge(offsets[i+1]);let cellY=y+28;draw(cell.name,x,cellY,palette.ink,directions(cell.name.value));cellY+=height(cell.name);if(cell.title.value){cellY+=12;draw(cell.title,x,cellY,i===1?palette.gold:palette.ink);cellY+=height(cell.title);}if(cell.reason.value)draw(cell.reason,x,cellY+6,palette.muted);});
  y+=row.height;rule(y);
 });
 draw(block('JOIN1616.COM',20,contentWidth,600),edge(0),y+35,palette.muted,'ltr');
 return canvas;
}

export async function openTrainPromo(input,{language='en',translate=value=>value,opener=document.activeElement}={}){
 const promo=buildTrainPromo(input,language);
 await document.fonts?.ready;
 const canvas=renderTrainPromo(promo,{translate}),blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!blob)throw Error('The promo image could not be created. Please try again.');
 const url=URL.createObjectURL(blob),dialog=document.createElement('dialog');dialog.className='train-publish-review train-promo-preview';
 const heading=document.createElement('h2');heading.id='train-promo-title';heading.textContent='Weekly train promo';dialog.setAttribute('aria-labelledby',heading.id);
 const note=document.createElement('p');note.textContent='Both published trains · image uses your hub language.';
 const image=document.createElement('img');image.src=url;image.width=canvas.width;image.height=canvas.height;image.setAttribute('translate','no');image.alt=promo.days.map(day=>new Intl.DateTimeFormat(promo.language,{weekday:'long',timeZone:'UTC'}).format(new Date(day.date+'T00:00:00Z'))+' — '+translate(day.gameDay)+': '+translate('Alliance Awards Train')+' — '+(day.awards||translate('To be announced'))+' — '+translate(day.awardsTitle)+'; '+translate(day.awardsReason)+'; '+translate('Alliance Rotation Train')+' — '+(day.rotation||translate('To be announced'))+' — '+translate(day.rotationTitle)+'; '+translate(day.rotationReason)).join('; ');
 const footer=document.createElement('footer'),close=document.createElement('button'),download=document.createElement('a');
 close.type='button';close.textContent='Close';close.onclick=()=>dialog.close();download.className='train-promo-download';download.textContent='Download PNG';download.href=url;download.download=`NvSP-Trains-${promo.week}-${promo.language}.png`;
 footer.append(close,download);dialog.append(heading,note,image,footer);document.body.append(dialog);
 dialog.addEventListener('close',()=>{dialog.remove();opener?.focus();setTimeout(()=>URL.revokeObjectURL(url),60000);},{once:true});
 try{dialog.showModal();download.focus();}catch(error){dialog.remove();URL.revokeObjectURL(url);throw error;}
 return {week:promo.week,width:canvas.width,height:canvas.height};
}
