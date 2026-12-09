// Loaded only when an export is requested. All rendering stays in the browser.
export function exportPages(pairs,format){
 if(!['png','jpg','pdf'].includes(format))throw Error('Choose PNG, JPG or PDF.');
 if(!pairs.length)throw Error('There are no matched pairs to export yet.');
 const ordered=[...pairs].sort((a,b)=>String(a.warLeaderName).localeCompare(String(b.warLeaderName),undefined,{sensitivity:'base'}));
 if(format!=='pdf')return [ordered];
 return Array.from({length:Math.ceil(ordered.length/15)},(_,i)=>ordered.slice(i*15,(i+1)*15));
}
function safePhoto(value){if(typeof value==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))return value;try{const u=new URL(value);if(u.protocol==='https:'&&u.hostname==='lastwar-cdn.akamaized.net')return u.href;}catch{}return '';}
async function readPhotos(pairs,photos){
 const keys=[...new Set(pairs.flatMap(p=>[String(p.engineerKey),String(p.warLeaderKey)]))],loaded=new Map();let index=0;
 await Promise.all(Array.from({length:Math.min(6,keys.length)},async()=>{while(index<keys.length){const key=keys[index++],source=safePhoto(photos.get(key));if(!source)continue;const img=await new Promise(resolve=>{const image=new Image();let timer;const done=value=>{clearTimeout(timer);image.onload=image.onerror=null;resolve(value);};image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';image.onload=()=>done(image);image.onerror=()=>done(null);timer=setTimeout(()=>{image.src='';done(null);},4000);image.src=source;});if(img)loaded.set(key,img);}}));return loaded;
}
export function renderPairingCanvas(pairs,{photos=new Map(),generated=new Date(),total=pairs.length,page=1,pages=1,pdf=false}={}){
 const canvas=document.createElement('canvas'),width=1200,pad=52,rowHeight=82,top=360;
 canvas.width=width;canvas.height=pdf?1697:top+pairs.length*rowHeight+106;
 const c=canvas.getContext('2d'),ink='#392f26',teal='#07565b',muted='#71614f';
 const rect=(x,y,w,h,color,r=0)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();};
 const text=(value,x,y,size=23,color=ink,weight=500)=>{c.font=`${weight} ${size}px "Source Sans 3",system-ui,sans-serif`;c.fillStyle=color;c.fillText(String(value),x,y);};
 const name=(value,x,y,max)=>{const wrap=size=>{c.font=`650 ${size}px "Source Sans 3",system-ui,sans-serif`;const lines=[];let line='';for(const word of String(value||'Unnamed player').split(/\s+/)){if(line&&c.measureText(line+' '+word).width<=max){line+=' '+word;continue;}if(line){lines.push(line);line='';}for(const char of word){if(line&&c.measureText(line+char).width>max){lines.push(line);line='';}line+=char;}}if(line)lines.push(line);return lines;};let size=25,lines=wrap(size);while(lines.length>2&&size>16){size--;lines=wrap(size);}const lineHeight=size+3,start=y-(lines.length-1)*lineHeight/2;lines.forEach((line,i)=>text(line,x,start+i*lineHeight,size,ink,650));};
 const circle=(x,y,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();};
 const line=(points,color='#d3e4cd',stroke=3)=>{c.strokeStyle=color;c.lineWidth=stroke;c.lineCap='round';c.lineJoin='round';c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();};
 const spark=(x,y,size,color)=>{c.fillStyle=color;c.beginPath();c.moveTo(x,y-size);c.quadraticCurveTo(x+2,y-2,x+size,y);c.quadraticCurveTo(x+2,y+2,x,y+size);c.quadraticCurveTo(x-2,y+2,x-size,y);c.quadraticCurveTo(x-2,y-2,x,y-size);c.fill();};
 const bolt=(x,y,scale,color)=>{c.save();c.translate(x,y);c.scale(scale,scale);c.fillStyle=color;c.beginPath();c.moveTo(5,-20);c.lineTo(-13,3);c.lineTo(-2,3);c.lineTo(-6,22);c.lineTo(15,-5);c.lineTo(3,-5);c.closePath();c.fill();c.restore();};
 const buddy=(x,y,engineer)=>{c.save();c.translate(x,y);c.rotate(engineer?-.07:.07);rect(-66,-81,132,181,'#012f332d',24);rect(-66,-87,132,181,engineer?'#dcebcf':'#ead5aa',24);
  // Small illustrated field buddies: hard hat and goggles / helmet and shield.
  rect(-46,30,92,50,engineer?'#397c77':'#697b55',22);rect(-26,39,52,41,engineer?'#1d6264':'#526442',7);line([[-31,37],[-31,75]],'#e9e6bd',7);line([[31,37],[31,75]],'#e9e6bd',7);
  circle(-35,3,9,'#d8a274');circle(35,3,9,'#d8a274');rect(-34,-40,68,77,'#efc99d',28);circle(-25,17,7,'#dfaa88');circle(25,17,7,'#dfaa88');
  if(engineer){rect(-43,-49,86,30,'#dba843',17);rect(-48,-23,96,12,'#eac56e',6);rect(-5,-55,10,33,'#f2d799',4);rect(-29,-11,25,19,'#fff7da',7);rect(4,-11,25,19,'#fff7da',7);line([[-3,-3],[3,-3]],'#765e38',3);}
  else{rect(-42,-49,84,38,'#7d9463',20);rect(-43,-22,86,12,'#a9b58a',5);rect(-7,-46,14,26,'#d9be7b',4);spark(0,-32,6,'#fff3c7');}
  circle(-16,0,3,ink);circle(16,0,3,ink);c.strokeStyle='#77563f';c.lineWidth=3;c.beginPath();c.arc(0,13,10,.25,Math.PI-.25);c.stroke();
  if(engineer){line([[30,70],[44,44]],'#d2ded2',8);circle(47,39,9,'#d2ded2');circle(50,35,6,engineer?'#dcebcf':'#ead5aa');}
  else{c.fillStyle='#e8cf8e';c.beginPath();c.moveTo(27,42);c.lineTo(46,47);c.lineTo(44,65);c.quadraticCurveTo(37,77,27,79);c.quadraticCurveTo(17,72,16,60);c.lineTo(16,47);c.fill();spark(31,59,7,'#697b55');}
  c.textAlign='center';text(engineer?'ENGINEER':'WAR LEADER',0,119,15,'#e5eddb',700);c.textAlign='left';c.restore();};
 rect(0,0,width,canvas.height,'#fff6df');rect(0,0,width,280,teal);circle(1010,75,210,'#ffffff05');circle(818,238,135,'#ffffff05');
 for(const [x,y,r] of [[720,37,9],[1146,60,12],[1088,243,8],[755,224,8],[969,35,6]])spark(x,y,r,'#dac286');
 text('NvSP  /  NOVA SAPPHIRE  /  1616',pad,47,18,'#dbe9d8',650);text('Win Win',pad,118,66,'#fff6df',800);text('better together.',pad,177,45,'#dfc787',700);
 text('Your alliance buddy list',pad,218,22,'#e3eedc');
 buddy(827,128,true);buddy(1065,128,false);circle(947,127,36,'#c7d9b6');circle(947,127,28,'#fff1c6');bolt(947,127,1,'#b8832b');line([[896,128],[906,128]],'#c7d9b6',3);line([[988,128],[997,128]],'#c7d9b6',3);
 // A scalloped paper edge softens the poster into a seasonal field note.
 for(let x=0;x<width;x+=28)circle(x,281,9,'#fff6df');
 const stamp=generated.toISOString().slice(0,16).replace('T',' ')+' UTC';
 rect(pad,300,198,35,'#dfead4',17);text(`${total} buddy pairs`,pad+17,324,21,teal,700);c.textAlign='right';text('Exported '+stamp,width-pad,324,17,muted);c.textAlign='left';
 rect(pad,top-12,490,36,'#e1ecda',18);rect(604,top-12,544,36,'#eee0c3',18);text('ENGINEER · GIVES WIN WIN',pad+78,top+12,16,teal,700);text('WAR LEADER · YOUR BUDDY',669,top+12,16,'#795d31',700);
 const avatar=(key,label,x,y,tone)=>{rect(x,y,48,48,tone,10);const image=photos.get(String(key));if(image){c.save();c.beginPath();c.roundRect(x,y,48,48,10);c.clip();const side=Math.min(image.naturalWidth,image.naturalHeight);c.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,x,y,48,48);c.restore();}else{c.textAlign='center';text(Array.from(label||'?')[0],x+24,y+32,25,teal,700);c.textAlign='left';}};
 pairs.forEach((pair,i)=>{const y=top+30+i*rowHeight;rect(pad,y,width-pad*2,rowHeight-7,i%2?'#f2ecdc':'#fffbf1',15);avatar(pair.engineerKey,pair.engineerName,pad+14,y+14,'#dfece3');name(pair.engineerName,pad+78,y+45,400);avatar(pair.warLeaderKey,pair.warLeaderName,605,y+14,'#eee1ca');name(pair.warLeaderName,669,y+45,440);c.strokeStyle='#86a58f';c.lineWidth=2.5;c.beginPath();c.moveTo(552,y+38);c.lineTo(577,y+38);c.lineTo(570,y+31);c.moveTo(577,y+38);c.lineTo(570,y+45);c.stroke();});
 const bottom=canvas.height-28;text('Engineers: keep your buddy supplied with Win Win!',pad,bottom,18,muted);c.textAlign='right';text(pages>1?`NvSP · ${page} / ${pages}`:'NvSP · Win Win',width-pad,bottom,18,teal,650);return canvas;
}
// Compact image-backed PDF: the browser renders every script with its native fonts.
export function pairingPdf(canvases){
 const encoder=new TextEncoder(),chunks=[],offsets=[0];let length=0;
 const append=value=>{const b=typeof value==='string'?encoder.encode(value):value;chunks.push(b);length+=b.length;};
 const obj=(id,body)=>{offsets[id]=length;append(`${id} 0 obj\n${body}\nendobj\n`);};
 append('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,`<< /Type /Pages /Count ${canvases.length} /Kids [${canvases.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);
 canvases.forEach((canvas,i)=>{const page=3+i*3,image=page+1,content=page+2;obj(page,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${content} 0 R >>`);const bytes=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.94).split(',')[1]),x=>x.charCodeAt(0));offsets[image]=length;append(`${image} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`);append(bytes);append('\nendstream\nendobj\n');const stream='q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';obj(content,`<< /Length ${encoder.encode(stream).length} >>\nstream\n${stream}\nendstream`);});const xref=length;append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);offsets.slice(1).forEach(offset=>append(`${String(offset).padStart(10,'0')} 00000 n \n`));append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);return new Blob(chunks,{type:'application/pdf'});
}
export async function exportPairings(pairs,photos,format){
 const pages=exportPages(pairs,format),generated=new Date();
 await document.fonts.ready;const images=await readPhotos(pairs,photos);
 const canvases=pages.map((rows,i)=>renderPairingCanvas(rows,{photos:images,generated,total:pairs.length,page:i+1,pages:pages.length,pdf:format==='pdf'}));
 const blob=format==='pdf'?pairingPdf(canvases):await new Promise(resolve=>canvases[0].toBlob(resolve,format==='jpg'?'image/jpeg':'image/png',.94));
 if(!blob)throw Error('The export could not be created. Please try again.');
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`NvSP-Win-Win-Pairings-${generated.toISOString().slice(0,10)}.${format}`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 return {count:pairs.length,photos:images.size};
}
