import {PASSPORT_LANGUAGES} from './passport-edit-core.mjs?v=zh-1';

// Measure in the same font used for the final canvas. Split long names and
// unspaced scripts on grapheme boundaries, keeping Arabic runs intact.
function lines(ctx,text,width){
 const result=[];
 for(const paragraph of text.split('\n')){
  let line='';
  for(const word of paragraph.split(/(\s+)/u)){
   if(ctx.measureText(line+word).width<=width){line+=word;continue;}
   if(line.trim())result.push(line.trim());
   line='';
   if(ctx.measureText(word).width<=width){line=word.trimStart();continue;}
   for(const {segment} of new Intl.Segmenter().segment(word)){
    if(ctx.measureText(line+segment).width>width){result.push(line);line='';}
    line+=segment;
   }
  }
  if(line.trim())result.push(line.trim());
 }
 return result;
}
export async function letterPNG(replies){
 const logo=new Image();
 logo.src=new URL('./vendor/nvsp/nova-blue.png',import.meta.url).href;
 await logo.decode().catch(()=>{});
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const width=1120,ink='#132f50',blue='#125d99',muted='#435d76';
 canvas.width=width;
 function block(text,font,color,y,step,rtl=false,x=84){
  ctx.font=font;ctx.fillStyle=color;ctx.textAlign=rtl?'right':'left';ctx.direction=rtl?'rtl':'ltr';
  for(const line of lines(ctx,text,width-2*x)){
   ctx.fillText(line,rtl?width-x:x,y+step*.76);y+=step;
  }
  return y;
 }
 function paper(y,h,fill,x=40){
  ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,width-2*x,h,20);ctx.fill();
 }
 function page({language,body,link,letterRecord},y,draw){
  const rtl=language==='ar',[hello,title,rule,...rest]=body;
  const closing=rest.pop();
  if(draw)paper(y,draw-y-24,'#fffefa');
  y=block(PASSPORT_LANGUAGES[language],'bold 28px system-ui',blue,y+32,38,rtl);
  y=block(hello,'bold 40px system-ui',ink,y+12,56,rtl);
  if(rest.length){
   const font='600 31px system-ui';
   ctx.font=font;
   const record=letterRecord||rest[0],h=lines(ctx,record,width-216).length*46;
   paper(y+20,h+36,'#e8f3fb',80);
   y=block(record,font,ink,y+38,46,rtl,108)+18;
  }
  y=block(rule,'34px system-ui',ink,y+15,49,rtl);
  y=block(closing,'33px system-ui',muted,y+20,47,rtl);
  return block(link,'600 25px system-ui',blue,y+18,40)+62;
 }
 const ends=[];let top=156;
 for(const reply of replies){top=page(reply,top);ends.push(top);}
 canvas.height=top+16;
 const grad=ctx.createLinearGradient(0,0,width,canvas.height);
 grad.addColorStop(0,'#102440');grad.addColorStop(1,'#135884');
 ctx.fillStyle=grad;ctx.fillRect(0,0,width,canvas.height);
 if(logo.naturalWidth)ctx.drawImage(logo,30,6,144,144);
 ctx.fillStyle='#ffffff';ctx.font='bold 42px system-ui';
 ctx.fillText('Nova Sapphire',184,77);
 ctx.fillStyle='#aad9fa';ctx.font='600 26px system-ui';ctx.fillText('NvSP   /   1616',185,116);
 ctx.textAlign='right';ctx.fillStyle='#fff2c1';ctx.font='bold 34px system-ui';
 ctx.fillText(replies[0].body[1],width-56,92,510);
 replies.forEach((reply,i)=>page(reply,i?ends[i-1]:156,ends[i]));
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error()),'image/png'));
}
