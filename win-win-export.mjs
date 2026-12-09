// Loaded only when an export is requested. All rendering stays in the browser.
export function exportPages(pairs,format){
 if(!['png','jpg','pdf'].includes(format))throw Error('Choose PNG, JPG or PDF.');
 if(!pairs.length)throw Error('There are no matched pairs to export yet.');
 const ordered=[...pairs].sort((a,b)=>String(a.warLeaderName).localeCompare(String(b.warLeaderName),undefined,{sensitivity:'base'}));
 if(format!=='pdf')return [ordered];
 return Array.from({length:Math.ceil(ordered.length/24)},(_,i)=>ordered.slice(i*24,(i+1)*24));
}
// Only public game-CDN photos use the thumbnail cache; private data images stay local.
function safePhoto(value){if(typeof value==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))return value;try{const u=new URL(value);if(u.protocol==='https:'&&u.hostname==='lastwar-cdn.akamaized.net')return 'https://wsrv.nl/?'+new URLSearchParams({url:u.href,w:'96',h:'96',fit:'cover',output:'png'});}catch{}return '';}
async function readPhotos(pairs,photos){
 const keys=[...new Set(pairs.flatMap(p=>[String(p.engineerKey),String(p.warLeaderKey)]))],loaded=new Map();let index=0;
 await Promise.all(Array.from({length:Math.min(6,keys.length)},async()=>{while(index<keys.length){const key=keys[index++],source=safePhoto(photos.get(key));if(!source)continue;const img=await new Promise(resolve=>{const image=new Image();let timer;const done=value=>{clearTimeout(timer);image.onload=image.onerror=null;resolve(value);};image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';image.onload=()=>done(image);image.onerror=()=>done(null);timer=setTimeout(()=>{image.src='';done(null);},8000);image.src=source;});if(img)loaded.set(key,img);}}));return loaded;
}
export function renderPairingCanvas(pairs,{photos=new Map(),generated=new Date(),total=pairs.length,page=1,pages=1,pdf=false,artwork={}}={}){
 const canvas=document.createElement('canvas'),width=1200,pad=52,rowHeight=48,top=370;
 canvas.width=width;canvas.height=pdf?1697:Math.max(1200,top+pairs.length*rowHeight+160);
 const c=canvas.getContext('2d'),ink='#392f26',teal='#07565b',muted='#71614f';
 const rect=(x,y,w,h,color,r=0)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();};
 const text=(value,x,y,size=23,color=ink,weight=500)=>{c.font=`${weight} ${size}px "Source Sans 3",system-ui,sans-serif`;c.fillStyle=color;c.fillText(String(value),x,y);};
 const name=(value,x,y,max)=>{const wrap=size=>{c.font=`650 ${size}px "Source Sans 3",system-ui,sans-serif`;const lines=[];let line='';for(const word of String(value||'Unnamed player').split(/\s+/)){if(line&&c.measureText(line+' '+word).width<=max){line+=' '+word;continue;}if(line){lines.push(line);line='';}for(const char of word){if(line&&c.measureText(line+char).width>max){lines.push(line);line='';}line+=char;}}if(line)lines.push(line);return lines;};let size=23,lines=wrap(size);if(lines.length>1){size=19;lines=wrap(size);}while(lines.length>2&&size>16){size--;lines=wrap(size);}const lineHeight=size+3,start=y-(lines.length-1)*lineHeight/2;lines.forEach((line,i)=>text(line,x,start+i*lineHeight,size,ink,650));};
 const artFit=(image,x,y,w,h)=>{if(!image)return;const ratio=Math.min(w/image.naturalWidth,h/image.naturalHeight);const iw=image.naturalWidth*ratio,ih=image.naturalHeight*ratio;c.drawImage(image,x+(w-iw)/2,y+(h-ih)/2,iw,ih);};
 rect(0,0,width,canvas.height,'#FFF5DF');rect(0,0,16,canvas.height,teal);
 rect(52,40,106,34,teal,4);text('NvSP',72,65,22,'#FFF8E8',750);text('SEASON 5  /  ALLIANCE SUPPORT',178,64,17,teal,650);
 c.font='64px Bevan,Georgia,serif';c.fillStyle=teal;c.fillText('Win Win',pad,157);c.fillText('pairings.',pad,234);
 text('Good company. Shared strength.',pad,281,25,ink,550);
 // One official game illustration, with the Classic engraved flourish as its base.
 artFit(artwork.winwin,826,27,278,259);artFit(artwork.divider,802,275,332,57);
 rect(52,317,6,27,'#E9A62B',2);text(String(total).padStart(2,'0'),70,340,29,teal,750);text('MATCHED PAIRS',119,339,17,muted,650);
 c.textAlign='right';text('ONE ENGINEER  →  ONE WAR LEADER',1148,339,17,teal,650);c.textAlign='left';
 const bodyBottom=top+50+pairs.length*rowHeight;
 rect(pad,top,width-pad*2,bodyBottom-top,'#FFF8E8',12);
 // Calm reading columns replace the repeated boxes. Names and photos share a baseline.
 rect(pad,top,width-pad*2,44,teal,7);text('ENGINEER',110,top+29,18,'#FFF8E8',700);text('Provides Win Win',265,top+29,17,'#d9e6d8');text('WAR LEADER',662,top+29,18,'#FFF8E8',700);text('Paired buddy',856,top+29,17,'#d9e6d8');
 const avatar=(key,label,x,y,tone)=>{rect(x,y,34,34,tone,7);const image=photos.get(String(key));if(image){c.save();c.beginPath();c.roundRect(x,y,34,34,7);c.clip();const side=Math.min(image.naturalWidth,image.naturalHeight);c.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,x,y,34,34);c.restore();}else{c.textAlign='center';text(Array.from(label||'?')[0],x+17,y+24,22,teal,700);c.textAlign='left';}};
 pairs.forEach((pair,i)=>{const y=top+49+i*rowHeight;
  if(i%2===1)rect(pad+1,y,width-pad*2-2,rowHeight,'#f4efdf');
  text(String((page-1)*24+i+1).padStart(2,'0'),pad+12,y+31,14,'#95876f',500);
  avatar(pair.engineerKey,pair.engineerName,110,y+8,'#dfece3');name(pair.engineerName,157,y+32,375);
  avatar(pair.warLeaderKey,pair.warLeaderName,662,y+8,'#eee1ca');name(pair.warLeaderName,709,y+32,412);
  c.strokeStyle='#a0b29a';c.lineWidth=2;c.beginPath();c.moveTo(586,y+25);c.lineTo(610,y+25);c.lineTo(604,y+19);c.moveTo(610,y+25);c.lineTo(604,y+31);c.stroke();
 });
 const foot=canvas.height-84;c.strokeStyle='#D6AE65';c.lineWidth=1;c.beginPath();c.moveTo(pad,foot-14);c.lineTo(width-pad,foot-14);c.stroke();
 text('Engineers: keep your paired War Leader supplied with Win Win.',pad,foot+15,21,teal,650);
 const stamp=generated.toISOString().slice(0,16).replace('T',' ')+' UTC';text('EXPORTED '+stamp,pad,foot+48,15,muted,500);
 artFit(artwork.seal,width-112,foot-4,58,59);c.textAlign='right';text(pages>1?`NvSP  /  ${page} of ${pages}`:'NvSP  /  Stronger together',width-134,foot+47,16,muted,600);return canvas;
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
