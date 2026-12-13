// All eight languages and all pairs share one Field Ledger poster.
export const posterLanguages=Object.freeze([
{code:'en',name:'English',engineer:'Engineer',leader:'War Leader',duty:'Engineers: regularly give Win Win to your paired War Leader.'},
{code:'fr',name:'Français',engineer:'Ingénieur',leader:'Chef de guerre',duty:'Ingénieurs : donnez régulièrement Win Win à votre chef de guerre partenaire.'},
{code:'de',name:'Deutsch',engineer:'Ingenieur',leader:'Kriegsführer',duty:'Ingenieure: Gebt eurem zugeteilten Kriegsführer regelmäßig Win Win.'},
{code:'es',name:'Español',engineer:'Ingeniero',leader:'Líder de guerra',duty:'Ingenieros: den Win Win regularmente a su líder de guerra asignado.'},
{code:'pt',name:'Português',engineer:'Engenheiro',leader:'Líder de guerra',duty:'Engenheiros: deem Win Win regularmente ao seu líder de guerra parceiro.'},
{code:'ar',name:'العربية',engineer:'مهندس',leader:'قائد حرب',dir:'rtl',duty:'أيها المهندسون، امنحوا قائد الحرب المقترن بكم تعزيز Win Win بانتظام.'},
{code:'ko',name:'한국어',engineer:'엔지니어',leader:'전쟁 지도자',duty:'엔지니어는 짝을 이룬 전쟁 지도자에게 정기적으로 Win Win을 제공하세요.'},
{code:'zh-CN',name:'简体中文',engineer:'工程师',leader:'战争统领',duty:'工程师请定期为配对的战争统领施放 Win Win。'},
{code:'zh-TW',name:'繁體中文',engineer:'工程師',leader:'戰爭統領',duty:'工程師請定期為配對的戰爭統領施放 Win Win。'},
{code:'vi',name:'Tiếng Việt',engineer:'Kỹ sư',leader:'Thủ lĩnh chiến tranh',duty:'Kỹ sư: thường xuyên cấp Win Win cho thủ lĩnh chiến tranh được ghép cặp.'}
]);
export function exportPages(pairs,format){
 if(!['png','jpg','pdf'].includes(format))throw Error('Choose PNG, JPG or PDF.');
 if(!Array.isArray(pairs)||!pairs.length)throw Error('There are no matched pairs to export yet.');
 return [[...pairs].sort((a,b)=>String(a.warLeaderName).localeCompare(String(b.warLeaderName),undefined,{sensitivity:'base'}))];
}
const P={teal:'#07565B',gold:'#E9A62B',ivory:'#FFF8E8',paper:'#FFF5DF',ink:'#392C23',muted:'#6B5843',brass:'#D6AE65'};
const family='"Source Sans 3", "Noto Sans Arabic", "Noto Sans KR", system-ui, sans-serif';
const graphemes=s=>typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s),x=>x.segment):Array.from(s);
function wrapText(c,value,width){const lines=[];let line='';for(const word of String(value).split(/\s+/)){if(line&&c.measureText(line+' '+word).width<=width){line+=' '+word;continue;}if(line){lines.push(line);line='';}for(const char of graphemes(word)){if(line&&c.measureText(line+char).width>width){lines.push(line);line='';}line+=char;}}if(line)lines.push(line);return lines;}
const rtl=s=>/^[^A-Za-z\p{Script=Hangul}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(String(s));
export function renderPairingCanvas(pairs,{photos=new Map(),generated=new Date(),artwork={},preview=false}={}){
 const canvas=document.createElement('canvas'),c=canvas.getContext('2d');if(!c)throw Error('Canvas export is unavailable in this browser.');
 const W=1800,pad=34,side=300,gap=28,left=side+62,right=W-pad,bodyW=right-left;
 const columns=pairs.length>60?3:pairs.length>14?2:1,columnW=(bodyW-(columns-1)*gap)/columns,perColumn=Math.ceil(pairs.length/columns),photo=34,numberW=34,nameW=columnW/2-112;
 const font=(size,weight=400)=>`${weight} ${size}px ${family}`;
 const nameLayout=value=>{c.font=font(25,600);return wrapText(c,String(value||'—'),nameW);};
 const maxNameLines=Math.max(1,...pairs.flatMap(p=>[nameLayout(p.engineerName).length,nameLayout(p.warLeaderName).length]));
 const rowH=Math.max(48,maxNameLines*29+14),tableTop=124,headerH=38,tableBottom=tableTop+headerH+perColumn*rowH;
 const legendTop=tableBottom+34,legendGap=20,legendW=(bodyW-3*legendGap)/4;
 c.font=font(21);const legends=posterLanguages.map(l=>({l,e:wrapText(c,l.engineer,legendW-50),w:wrapText(c,l.leader,legendW-50),d:wrapText(c,l.duty,legendW-24)}));
 const legendH=Math.max(...legends.map(x=>43+(x.e.length+x.w.length)*25+16+x.d.length*27+20));
 const H=Math.max(1180,legendTop+(legendH+14)*Math.ceil(legends.length/4)+58),scale=Math.min(2,Math.sqrt(26000000/(W*H)));
 if(scale<1)throw Error('This roster is too large for one poster. Please contact support.');
 canvas.width=Math.round(W*scale);canvas.height=Math.round(H*scale);c.scale(scale,scale);
 const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
 const text=(s,x,y,size=22,color=P.ink,weight=400,dir='ltr',align='left')=>{c.font=font(size,weight);c.fillStyle=color;c.direction=dir;c.textAlign=align;c.fillText(String(s),x,y);};
 const rule=(x,y,x2,y2,color=P.brass,width=1)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();};
 const artFit=(image,x,y,w,h)=>{if(!image)return;const r=Math.min(w/image.naturalWidth,h/image.naturalHeight);c.drawImage(image,x+(w-image.naturalWidth*r)/2,y+(h-image.naturalHeight*r)/2,image.naturalWidth*r,image.naturalHeight*r);};
 const arrow=(x,y)=>{rule(x,y,x+24,y,P.teal,1.8);rule(x+18,y-5,x+24,y,P.teal,1.8);rule(x+18,y+5,x+24,y,P.teal,1.8);};
 box(0,0,W,H,P.paper);c.strokeStyle=P.brass;c.strokeRect(18,18,W-36,H-36);box(18,18,side,H-36,P.teal);
 text('NOVA SAPPHIRE',40,65,24,P.ivory,600);text('1616 / S5',40,99,21,P.ivory);box(40,123,55,4,P.gold);
 c.font='67px Bevan, Georgia, serif';c.fillStyle=P.ivory;c.fillText('Win',38,217);c.fillText('Win',38,294);
 box(40,345,256,260,P.paper);artFit(artwork.winwin,55,360,226,230);
 text('E  →  W',168,653,34,P.ivory,600,'ltr','center');text(String(pairs.length).padStart(2,'0'),168,727,53,P.ivory,600,'ltr','center');
 text('EN · FR · DE · ES',168,H-122,19,P.ivory,600,'ltr','center');text('PT · AR · KO · VI · 简 · 繁',168,H-91,19,P.ivory,600,'ltr','center');text('JOIN1616.COM',168,H-51,17,P.ivory,600,'ltr','center');
 text('WIN WIN  /  NVSP',left,65,24,P.teal,600);text(generated.toISOString().slice(0,16).replace('T',' ')+' UTC',right,65,18,P.muted,400,'ltr','right');rule(left,88,right,88);
 const avatar=(key,label,x,y)=>{box(x,y,photo,photo,'#E2E8D7');const img=photos.get(String(key));if(img){c.save();c.beginPath();c.rect(x,y,photo,photo);c.clip();const s=Math.min(img.naturalWidth,img.naturalHeight);c.drawImage(img,(img.naturalWidth-s)/2,(img.naturalHeight-s)/2,s,s,x,y,photo,photo);c.restore();}else text(graphemes(String(label||'?'))[0],x+photo/2,y+25,24,P.teal,600,'ltr','center');};
 for(let col=0;col<columns;col++){
  const x=left+col*(columnW+gap),eX=x+numberW+10,wX=x+columnW/2+28;
  box(x,tableTop,columnW,headerH,P.teal);text('#',x+8,tableTop+27,18,P.ivory,600);text('E',eX,tableTop+28,23,P.ivory,600);text('W',wX,tableTop+28,23,P.ivory,600);
  pairs.slice(col*perColumn,(col+1)*perColumn).forEach((pair,i)=>{
   const y=tableTop+headerH+i*rowH;if(i%2===0)box(x,y,columnW,rowH,P.ivory);
   text(String(col*perColumn+i+1).padStart(2,'0'),x+7,y+rowH/2+7,17,P.muted);
   for(const [key,name,nx] of [[pair.engineerKey,pair.engineerName,eX],[pair.warLeaderKey,pair.warLeaderName,wX]]){
    avatar(key,name,nx,y+(rowH-photo)/2);const lines=nameLayout(name),start=y+(rowH-lines.length*29)/2+23,isRTL=rtl(name);
    lines.forEach((line,j)=>text(line,isRTL?nx+photo+10+nameW:nx+photo+10,start+j*29,25,P.teal,600,isRTL?'rtl':'ltr',isRTL?'right':'left'));
   }
   arrow(x+columnW/2-18,y+rowH/2);rule(x,y+rowH,x+columnW,y+rowH,'#E4D4B5',.6);
  });
 }
 legends.forEach(({l,e,w,d},i)=>{
  const x=left+(i%4)*(legendW+legendGap),y=legendTop+Math.floor(i/4)*(legendH+14),isRTL=l.dir==='rtl',tx=isRTL?x+legendW-12:x+12,dir=isRTL?'rtl':'ltr',align=isRTL?'right':'left';
  box(x,y,legendW,legendH,P.ivory);box(x,y,4,legendH,P.gold);text(l.name,tx,y+28,23,P.teal,600,dir,align);
  let by=y+57;
  for(const [key,lines] of [['E',e],['W',w]]){text(key,isRTL?x+legendW-14:x+14,by,21,P.teal,600,'ltr',align);lines.forEach((line,j)=>text(line,isRTL?x+legendW-42:x+40,by+j*25,21,P.ink,600,dir,align));by+=lines.length*25;}
  by+=15;d.forEach((line,j)=>text(line,tx,by+j*27,21,P.ink,400,dir,align));
 });
 if(preview)text('DESIGN PREVIEW · FICTIONAL NAMES',left,H-31,16,P.muted,600);
 text('NVSP / WIN WIN',right,H-31,16,P.muted,600,'ltr','right');return canvas;
}
// Image-backed PDF preserves native shaping and the poster's aspect ratio.
export function pairingPdf(canvases){
 const encoder=new TextEncoder(),chunks=[],offsets=[0];let length=0;
 const append=value=>{const b=typeof value==='string'?encoder.encode(value):value;chunks.push(b);length+=b.length;};const obj=(id,body)=>{offsets[id]=length;append(`${id} 0 obj\n${body}\nendobj\n`);};
 append('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,`<< /Type /Pages /Count ${canvases.length} /Kids [${canvases.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);
 canvases.forEach((canvas,i)=>{const page=3+i*3,image=page+1,content=page+2,pw=1190.55,ph=Number((pw*canvas.height/canvas.width).toFixed(2));obj(page,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${content} 0 R >>`);const bytes=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.97).split(',')[1]),x=>x.charCodeAt(0));offsets[image]=length;append(`${image} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`);append(bytes);append('\nendstream\nendobj\n');const stream=`q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;obj(content,`<< /Length ${encoder.encode(stream).length} >>\nstream\n${stream}\nendstream`);});
 const xref=length;append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);offsets.slice(1).forEach(offset=>append(`${String(offset).padStart(10,'0')} 00000 n \n`));append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);return new Blob(chunks,{type:'application/pdf'});
}
let artworkPromise;
export function loadSeasonArtwork(){if(!artworkPromise)artworkPromise=new Promise((resolve,reject)=>{const img=new Image();let timer;const fail=()=>{clearTimeout(timer);img.onload=img.onerror=null;reject(Error('Season 5 artwork could not load. Please retry the export.'));};img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';img.onload=()=>{clearTimeout(timer);resolve({winwin:img});};img.onerror=fail;timer=setTimeout(fail,8000);img.src='https://join1616.com/S5bg/assets/flat-teal/svg/game-acd2d0f8ca310b3c--line.svg';}).catch(error=>{artworkPromise=null;throw error;});return artworkPromise;}
let fontPromise;
export function loadPosterFonts(){if(!fontPromise)fontPromise=(async()=>{for(const [name,file,weight] of [['Bevan','bevan-Bevan-Regular.ttf','400'],['Source Sans 3','SourceSans3-Regular.ttf','400'],['Source Sans 3','SourceSans3-Semibold.ttf','600']]){const face=new FontFace(name,`url(https://join1616.com/S5bg/fonts/${file})`,{weight});await face.load();document.fonts.add(face);}await document.fonts.ready;})().catch(error=>{fontPromise=null;throw Error('Poster fonts could not load. Please retry. '+error.message);});return fontPromise;}
// Only public game-CDN photos use the thumbnail cache; private data images stay local.
function safePhoto(value){if(typeof value==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))return value;try{const u=new URL(value);if(u.protocol==='https:'&&u.hostname==='lastwar-cdn.akamaized.net')return 'https://wsrv.nl/?'+new URLSearchParams({url:u.href,w:'96',h:'96',fit:'cover',output:'png'});}catch{}return '';}
async function readPhotos(pairs,photos){
 const keys=[...new Set(pairs.flatMap(p=>[String(p.engineerKey),String(p.warLeaderKey)]))],loaded=new Map();let index=0;
 await Promise.all(Array.from({length:Math.min(6,keys.length)},async()=>{while(index<keys.length){const key=keys[index++],source=safePhoto(photos.get(key));if(!source)continue;const img=await new Promise(resolve=>{const image=new Image();let timer;const done=value=>{clearTimeout(timer);image.onload=image.onerror=null;resolve(value);};image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';image.onload=()=>done(image);image.onerror=()=>done(null);timer=setTimeout(()=>{image.src='';done(null);},8000);image.src=source;});if(img)loaded.set(key,img);}}));return loaded;
}

export async function exportPairings(pairs,photos,format){
 const pages=exportPages(pairs,format),generated=new Date();const [images,artwork]=await Promise.all([readPhotos(pairs,photos),loadSeasonArtwork(),loadPosterFonts()]);
 const canvases=pages.map(rows=>renderPairingCanvas(rows,{photos:images,artwork,generated}));
 const blob=format==='pdf'?pairingPdf(canvases):await new Promise(resolve=>canvases[0].toBlob(resolve,format==='jpg'?'image/jpeg':'image/png',.97));if(!blob)throw Error('The export could not be created. Please try again.');
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`NvSP-Win-Win-Multilingual-${generated.toISOString().slice(0,10)}.${format}`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);return {count:pairs.length,photos:images.size,languages:posterLanguages.length};
}
