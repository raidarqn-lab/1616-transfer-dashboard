import {normalizeTrainRows} from './train-schedule.mjs?v=golden-hammer-1';
import {HUB_LANGUAGES} from './hub-i18n-core.mjs?v=2';

// A member-facing snapshot always comes from the published week, never private edits.
export function buildTrainPromo({week,published,players=[]},language='en'){
 const start=new Date(week+'T00:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!Number.isFinite(+start)||start.toISOString().slice(0,10)!==week||start.getUTCDay()!==1)throw Error('Choose a valid schedule week.');
 if(!published||!Array.isArray(published.rows))throw Error('Publish this week’s schedule before exporting.');
 const names=new Map(players.map(player=>[String(player.key),player.name]));
 const rows=normalizeTrainRows(published.rows);
 const conductor=row=>row.playerKey&&row.trainType!=='purchased'?String(names.get(String(row.playerKey))||row.name||row.currentName||''):null;
 return {week,language:Object.hasOwn(HUB_LANGUAGES,language)?language:'en',days:Array.from({length:7},(_,day)=>({
  date:new Date(+start+day*86400000).toISOString().slice(0,10),
  awards:conductor(rows.find(row=>row.day===day&&row.slot===1)),
  rotation:conductor(rows.find(row=>row.day===day&&row.slot===2)),
  goldenHammer:day===0
 }))};
}

const palette={paper:'#FFF8E8',ink:'#07565B',muted:'#59716B',line:'#D9DFD2',gold:'#AF7A22'};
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
 const W=1080,pad=72,width=W-pad*2,gap=56,columnWidth=(width-gap)/2,rtl=promo.language==='ar',edge=rtl?W-pad:pad,align=rtl?'right':'left';
 const font=(size,weight=400)=>`${weight} ${size}px ${fontFamily}`;
 const layout=(value,size,maxWidth)=>{ctx.font=font(size,600);return wrap(ctx,value,maxWidth);};
 const columns=[{key:'awards',label:translate('Alliance Awards Train')},{key:'rotation',label:translate('Alliance Rotation Train')}].map((column,i)=>({...column,x:rtl?W-pad-i*(columnWidth+gap):pad+i*(columnWidth+gap),lines:layout(column.label,30,columnWidth)}));
 const title=layout(translate('Weekly train schedule'),54,width),headerTop=230+title.length*64;
 const top=headerTop+Math.max(...columns.map(column=>column.lines.length))*36+24;
 const rowNames=promo.days.map(day=>columns.map(column=>{
  const value=day[column.key]||translate('To be announced');let size=38,lines=layout(value,size,columnWidth);
  while(lines.length>2&&size>28){size-=2;lines=layout(value,size,columnWidth);}return {value,size,lines};
 }));
 const hammer=layout(translate('Golden Hammer Award'),22,columnWidth-32);
 const heights=rowNames.map((names,i)=>Math.max(132,72+Math.max(...names.map(name=>name.lines.length*(name.size+8)))+(i===0?hammer.length*28+12:0)));
 const H=top+heights.reduce((a,b)=>a+b,0)+100;
 canvas.width=W;canvas.height=H;
 ctx.fillStyle=palette.paper;ctx.fillRect(0,0,W,H);
 const text=(value,x,y,size=24,color=palette.ink,weight=400,direction=rtl?'rtl':'ltr')=>{ctx.font=font(size,weight);ctx.fillStyle=color;ctx.direction=direction;ctx.textAlign=align;ctx.fillText(value,x,y);};
 const rule=y=>{ctx.strokeStyle=palette.line;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(W-pad,y);ctx.stroke();};
 text('NOVA SAPPHIRE / 1616',edge,80,24,palette.ink,600,'ltr');
 ctx.fillStyle=palette.gold;ctx.fillRect(rtl?W-pad-44:pad,104,44,4);
 title.forEach((line,i)=>text(line,edge,171+i*64,54,palette.ink,600));
 const date=value=>new Date(value+'T00:00:00Z');
 const dates=new Intl.DateTimeFormat(promo.language,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 const range=dates.formatRange?dates.formatRange(date(promo.week),date(promo.days[6].date)):dates.format(date(promo.week))+' – '+dates.format(date(promo.days[6].date));
 text(range,edge,headerTop-48,27,palette.muted);
 columns.forEach(column=>column.lines.forEach((line,i)=>text(line,column.x,headerTop+i*36,30,palette.ink,600)));
 let y=top;
 promo.days.forEach((day,i)=>{
  rule(y);const dayName=new Intl.DateTimeFormat(promo.language,{weekday:'long',timeZone:'UTC'}).format(date(day.date));
  text(dayName,edge,y+34,25,palette.muted,600);
  rowNames[i].forEach((name,j)=>{
   const nameDirection=/^[^A-Za-z\p{Script=Hangul}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(name.value)?'rtl':'ltr';
   name.lines.forEach((line,index)=>text(line,columns[j].x,y+82+index*(name.size+8),name.size,palette.ink,600,nameDirection));
  });
  if(day.goldenHammer){
   const x=columns[1].x,sign=rtl?-1:1,name=rowNames[i][1],labelY=y+82+(name.lines.length-1)*(name.size+8)+34;
   hammer.forEach((line,index)=>text(line,x+sign*32,labelY+index*28,22,palette.gold,600));
   ctx.save();ctx.translate(x+sign*10,labelY-9);ctx.rotate(-.45);ctx.fillStyle=palette.gold;ctx.fillRect(-3,-1,6,19);ctx.fillRect(-12,-10,24,10);ctx.restore();
  }
  y+=heights[i];
 });
 rule(y);text('JOIN1616.COM',edge,y+49,20,palette.muted,600,'ltr');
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
 const image=document.createElement('img');image.src=url;image.width=canvas.width;image.height=canvas.height;image.setAttribute('translate','no');image.alt=promo.days.map(day=>new Intl.DateTimeFormat(promo.language,{weekday:'long',timeZone:'UTC'}).format(new Date(day.date+'T00:00:00Z'))+': '+translate('Alliance Awards Train')+' — '+(day.awards||translate('To be announced'))+'; '+translate('Alliance Rotation Train')+' — '+(day.rotation||translate('To be announced'))).join('; ');
 const footer=document.createElement('footer'),close=document.createElement('button'),download=document.createElement('a');
 close.type='button';close.textContent='Close';close.onclick=()=>dialog.close();download.className='train-promo-download';download.textContent='Download PNG';download.href=url;download.download=`NvSP-Trains-${promo.week}-${promo.language}.png`;
 footer.append(close,download);dialog.append(heading,note,image,footer);document.body.append(dialog);
 dialog.addEventListener('close',()=>{dialog.remove();opener?.focus();setTimeout(()=>URL.revokeObjectURL(url),60000);},{once:true});
 try{dialog.showModal();download.focus();}catch(error){dialog.remove();URL.revokeObjectURL(url);throw error;}
 return {week:promo.week,width:canvas.width,height:canvas.height};
}
