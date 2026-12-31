import {gameIcons,glyphs,validDepartureOrder} from './night-express.mjs?v=gold-line-1';

export const roleText={pl:["Konduktor","Gość VIP"],

 en:['Conductor','VIP guest'],es:['Conductor','Invitado VIP'],fr:['Conducteur','Invité VIP'],pt:['Condutor','Convidado VIP'],
 de:['Zugführer','VIP-Gast'],id:['Kondektur','Tamu VIP'],vi:['Trưởng tàu','Khách VIP'],
 ar:['قائد القطار','ضيف مميز'],ko:['차장','VIP 승객'],'zh-CN':['列车长','贵宾'],'zh-TW':['列車長','貴賓']
};

export async function loadGoldArt(){
 const art={};
 const files={train:'./notice-art/train.webp',cap:'./train-art/conductor.svg?v=gold-line-1',vip:'./train-art/vip.svg?v=gold-line-1'};
 await Promise.all(Object.entries(files).map(async ([key,path])=>{
  const img=new Image();
  img.src=new URL(path,import.meta.url).href;
  await img.decode();
  art[key]=img;
 }));
 return art;
}

// Move the entire crew to the published departure, keeping the calendar fixed.
export function goldLineDays({days,departures}){
 const order=validDepartureOrder(departures)?departures:null;
 const calendar=days.map(({date})=>({date,row:[]}));
 days.forEach((day,i)=>{
  ['awards','rotation'].forEach((type,slot)=>{
   const src=i*2+slot,dest=order?.[src]??src;
   calendar[Math.floor(dest/2)].row[dest%2]={conductor:day[type],vip:day[type+'Vip'],slot};
  });
 });
 return calendar;
}

export function renderGoldLine(promo,art,createCanvas=()=>document.createElement('canvas')){
 const days=goldLineDays(promo),end=days[6].date;
 const changesMonth=promo.week.slice(0,7)!==end.slice(0,7);
 const range=promo.week+' → '+(promo.week.slice(0,4)===end.slice(0,4)?end.slice(5):end);
 const time=['00:00','06:00'],server='UTC−02:00';
 const clocks=promo.times;
 const mixed=days.some(d=>d.row[0].slot!==0||d.row[1].slot!==1);
 const types=['trophy','repeat-2'];
 const canvas=createCanvas(),w=1000,mainH=967,footer=186,h=mainH+footer;
 canvas.width=w*2;canvas.height=h*2;
 const ctx=canvas.getContext('2d');ctx.scale(2,2);
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 const ink='#143a3c',muted='#546a67',teal='#076160',warm='#835112',gold='#f4c573',line='#dad8c8',paper='#fffdf6';
 const fam='system-ui, "Helvetica Neue", "PingFang SC", "Apple SD Gothic Neo", sans-serif';
 function rect(x,y,width,height,color){
  ctx.fillStyle=color;ctx.fillRect(x,y,width,height);
 }
 function stroke(x,y,x2,y2,color,size){
  ctx.strokeStyle=color;ctx.lineWidth=size;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();
 }
 function text(s,x,y,max,px,weight,color,align='left',forceDir){
  if(!s)return;
  ctx.save();
  ctx.direction=forceDir||(/[\u0600-\u06ff]/u.test(s)?'rtl':'ltr');
  ctx.textAlign=align;ctx.textBaseline='middle';
  ctx.font=weight+' '+px+'px '+fam;
  const wide=ctx.measureText(s).width;
  if(wide>max)ctx.font=weight+' '+Math.max(14,Math.floor(px*max/wide))+'px '+fam;
  ctx.fillStyle=color;ctx.fillText(s,x,y,max);ctx.restore()
 }
 function symbol(key,x,y,size,color){
  ctx.save();ctx.strokeStyle=color;ctx.lineWidth=1.9;ctx.lineCap=ctx.lineJoin='round';
  ctx.translate(x-size/2,y-size/2);ctx.scale(size/24,size/24);ctx.stroke(new Path2D(glyphs[key]));ctx.restore()
 }
 function icon(role,x,y,size){
  ctx.drawImage(role?art.vip:art.cap,x-size/2,y-size*.375,size,size*.75);
 }
 function clock(x,y,c){
  ctx.strokeStyle=c;ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.moveTo(x,y-6);ctx.lineTo(x,y);ctx.lineTo(x+5,y+2);ctx.stroke();
 }
 function member(name,role,x,y,width,size){
  const iconSize=size*1.28;
  icon(role,x+iconSize/2,y,iconSize);
  text(name||'?',x+iconSize+10,y,width-iconSize-10,size,name?(role?550:760):450,name&&!role?ink:muted);
 }

 rect(0,0,w,h,paper);
 rect(0,0,w,154,'#075251');
 stroke(0,5,w,5,gold,3);
 text('NOVA SAPPHIRE    /    1616',35,49,635,37,800,'#fff6d7');
 text(range,35,105,370,30,680,'#fff9ef','left','ltr');
 clock(433,104,gold);
 text(server,455,105,245,19,640,gold);
 ctx.drawImage(art.train,707,9,272,136);
 rect(0,154,w,91,'#f4ead0');
 symbol('clipboard-check',103,199,34,warm);
 for(let j=0;j<2;j++){
  const mid=205+397*(j+.5);
  if(clocks){
   if(!mixed)symbol(types[j],mid,199,36,teal);
   else clock(mid,199,teal);
   continue;
  }
  if(!mixed)symbol(types[j],mid-72,199,29,teal);
  text(time[j],mid+(mixed?0:19),199,142,34,770,teal,'center');
 }
 days.forEach(({date,row},i)=>{
  const y=245+i*103;
  rect(0,y,w,103,i%2?'#f4f7ef':paper);
  rect(0,y,205,103,i%2?'#e0eee5':'#ebf4ec');
  symbol(gameIcons[i],changesMonth?34:53,y+51,29,teal);
  text(date.slice(changesMonth?5:8),131,y+51,changesMonth?128:104,changesMonth?31:37,750,teal,'center');
  row.forEach(({conductor,vip,slot},j)=>{
   const x=233+397*j;
   if(clocks){
    text(clocks[i*2+j],x+40,y+(mixed?32:51),83,25,760,teal,'center');
    if(mixed)symbol(types[slot],x+40,y+71,24,warm);
    member(conductor,0,x+98,y+32,254,27);
    member(vip,1,x+98,y+71,254,23);
    return;
   }
   if(mixed)symbol(types[slot],x+339,y+51,24,warm);
   member(conductor,0,x,y+32,mixed?314:352,29);
   member(vip,1,x,y+71,mixed?314:352,24);
  });
  stroke(0,y,w,y,line,1.2);
 });
 for(const x of [205,602])stroke(x,155,x,mainH,line,1.5);

 // Keep the two role keys together in every shared image. Isolate Arabic in the mixed script line.
 const y=mainH;
 stroke(0,y,w,y,'#bb9651',3);
 const groups=[['en','es','fr','pt','de','id'],['vi','ar','ko','zh-CN','zh-TW']];
 for(const r of [0,1]){
  const middle=y+(r+.5)*footer*.5;
  icon(r,53,middle,52);
  for(let j=0;j<2;j++){
   const labels=[...new Set(groups[j].map(k=>roleText[k][r]))];
   const words=labels.map(s=>'\u2068'+s+'\u2069').join('   ·   ');
   text(words,104,middle+(j?17:-16),w-132,23,610,r?warm:ink,'left','ltr')
  }
 }
 stroke(27,y+footer*.5,w-27,y+footer*.5,line,1.4)

 canvas.setAttribute('lang','mul');canvas.setAttribute('role','img');
 canvas.setAttribute('aria-label',['Gold Line',range,server,...days.map(({date,row},i)=>
  [date,...row.map((c,j)=>[clocks?.[i*2+j]??time[j],roleText.en[0],c.conductor||'?',roleText.en[1],c.vip||'?'].join(' '))].join(' · ')
 )].join('. '));
 return canvas;
}
