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
export function renderPairingCanvas(pairs,{photos=new Map(),generated=new Date(),total=pairs.length,page=1,pages=1,pdf=false,artwork={}}={}){
 const canvas=document.createElement('canvas'),width=1200,pad=52,rowHeight=82,top=360;
 canvas.width=width;canvas.height=pdf?1697:top+pairs.length*rowHeight+106;
 const c=canvas.getContext('2d'),ink='#392f26',teal='#07565b',muted='#71614f';
 const rect=(x,y,w,h,color,r=0)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();};
 const text=(value,x,y,size=23,color=ink,weight=500)=>{c.font=`${weight} ${size}px "Source Sans 3",system-ui,sans-serif`;c.fillStyle=color;c.fillText(String(value),x,y);};
 const name=(value,x,y,max)=>{const wrap=size=>{c.font=`650 ${size}px "Source Sans 3",system-ui,sans-serif`;const lines=[];let line='';for(const word of String(value||'Unnamed player').split(/\s+/)){if(line&&c.measureText(line+' '+word).width<=max){line+=' '+word;continue;}if(line){lines.push(line);line='';}for(const char of word){if(line&&c.measureText(line+char).width>max){lines.push(line);line='';}line+=char;}}if(line)lines.push(line);return lines;};let size=25,lines=wrap(size);while(lines.length>2&&size>16){size--;lines=wrap(size);}const lineHeight=size+3,start=y-(lines.length-1)*lineHeight/2;lines.forEach((line,i)=>text(line,x,start+i*lineHeight,size,ink,650));};
 rect(0,0,width,canvas.height,'#FFF5DF');
 rect(18,18,width-36,266,'#FFF8E8',14);c.strokeStyle='#D6AE65';c.lineWidth=2;c.strokeRect(28,28,width-56,246);
 text('NOVA SAPPHIRE  /  SERVER 1616  /  SEASON 5',pad+12,66,17,teal,700);
 c.font='52px Bevan,Georgia,serif';c.fillStyle=teal;c.fillText('Win Win Pairings',pad+12,139);
 text('Good company. Shared strength.',pad+12,185,27,'#392C23',600);
 text('Your Season 5 buddy list',pad+12,222,21,'#6B5843');
 const artFit=(image,x,y,w,h)=>{if(!image)return;const ratio=Math.min(w/image.naturalWidth,h/image.naturalHeight);const iw=image.naturalWidth*ratio,ih=image.naturalHeight*ratio;c.drawImage(image,x+(w-iw)/2,y+(h-ih)/2,iw,ih);};
 artFit(artwork.winwin,851,32,273,230);
 artFit(artwork.divider,400,263,400,66);
 const stamp=generated.toISOString().slice(0,16).replace('T',' ')+' UTC';
 rect(pad,313,178,32,'#e1ecda',5);text(`${total} matched pairs`,pad+13,336,20,teal,700);c.textAlign='right';text('Exported '+stamp,width-pad,336,17,'#6B5843');c.textAlign='left';
 rect(pad,top-5,490,36,'#e1ecda',8);rect(604,top-5,544,36,'#eee0c3',8);text('ENGINEER · GIVES WIN WIN',pad+78,top+19,16,teal,700);text('WAR LEADER · YOUR BUDDY',669,top+19,16,'#795d31',700);
 const avatar=(key,label,x,y,tone)=>{rect(x,y,48,48,tone,10);const image=photos.get(String(key));if(image){c.save();c.beginPath();c.roundRect(x,y,48,48,10);c.clip();const side=Math.min(image.naturalWidth,image.naturalHeight);c.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,x,y,48,48);c.restore();}else{c.textAlign='center';text(Array.from(label||'?')[0],x+24,y+32,25,teal,700);c.textAlign='left';}};
 pairs.forEach((pair,i)=>{const y=top+38+i*rowHeight;rect(pad,y,width-pad*2,rowHeight-7,i%2?'#f2ecdc':'#fffbf1',15);avatar(pair.engineerKey,pair.engineerName,pad+14,y+14,'#dfece3');name(pair.engineerName,pad+78,y+45,400);avatar(pair.warLeaderKey,pair.warLeaderName,605,y+14,'#eee1ca');name(pair.warLeaderName,669,y+45,440);c.strokeStyle='#86a58f';c.lineWidth=2.5;c.beginPath();c.moveTo(552,y+38);c.lineTo(577,y+38);c.lineTo(570,y+31);c.moveTo(577,y+38);c.lineTo(570,y+45);c.stroke();});
 artFit(artwork.seal,width-210,canvas.height-85,64,65);const bottom=canvas.height-28;text('Engineers: keep your buddy supplied with Win Win!',pad,bottom,18,muted);c.textAlign='right';text(pages>1?`NvSP · ${page} / ${pages}`:'NvSP · Win Win',width-pad,bottom,18,teal,650);return canvas;
}
// Compact image-backed PDF: the browser renders every script with its native fonts.
export function pairingPdf(canvases){
 const encoder=new TextEncoder(),chunks=[],offsets=[0];let length=0;
 const append=value=>{const b=typeof value==='string'?encoder.encode(value):value;chunks.push(b);length+=b.length;};
 const obj=(id,body)=>{offsets[id]=length;append(`${id} 0 obj\n${body}\nendobj\n`);};
 append('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,`<< /Type /Pages /Count ${canvases.length} /Kids [${canvases.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);
 canvases.forEach((canvas,i)=>{const page=3+i*3,image=page+1,content=page+2;obj(page,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${content} 0 R >>`);const bytes=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.94).split(',')[1]),x=>x.charCodeAt(0));offsets[image]=length;append(`${image} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`);append(bytes);append('\nendstream\nendobj\n');const stream='q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';obj(content,`<< /Length ${encoder.encode(stream).length} >>\nstream\n${stream}\nendstream`);});const xref=length;append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);offsets.slice(1).forEach(offset=>append(`${String(offset).padStart(10,'0')} 00000 n \n`));append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);return new Blob(chunks,{type:'application/pdf'});
}
const seasonAssets={winwin:'https://join1616.com/S5bg/assets/flat-teal/svg/game-acd2d0f8ca310b3c--classic.svg',divider:'https://join1616.com/S5bg/assets/expansion/flourishes-ornate-divider--classic.webp',seal:'https://join1616.com/S5bg/assets/expansion/flourishes-ornate-seal--classic.webp'};
let artworkPromise;
function loadSeasonArtwork(){if(!artworkPromise)artworkPromise=Promise.all(Object.entries(seasonAssets).map(([key,src])=>new Promise((resolve,reject)=>{const img=new Image();let timer;const fail=()=>{clearTimeout(timer);img.onload=img.onerror=null;reject(Error('Season 5 artwork could not load. Please retry the export.'));};img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';img.onload=()=>{clearTimeout(timer);resolve([key,img]);};img.onerror=fail;timer=setTimeout(fail,8000);img.src=src;}))).then(Object.fromEntries).catch(error=>{artworkPromise=null;throw error;});return artworkPromise;}
export async function exportPairings(pairs,photos,format){
 const pages=exportPages(pairs,format),generated=new Date();
 const [images,artwork]=await Promise.all([readPhotos(pairs,photos),loadSeasonArtwork(),document.fonts.load('52px Bevan'),document.fonts.ready]);
 const canvases=pages.map((rows,i)=>renderPairingCanvas(rows,{photos:images,artwork,generated,total:pairs.length,page:i+1,pages:pages.length,pdf:format==='pdf'}));
 const blob=format==='pdf'?pairingPdf(canvases):await new Promise(resolve=>canvases[0].toBlob(resolve,format==='jpg'?'image/jpeg':'image/png',.94));
 if(!blob)throw Error('The export could not be created. Please try again.');
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`NvSP-Win-Win-Pairings-${generated.toISOString().slice(0,10)}.${format}`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 return {count:pairs.length,photos:images.size};
}
