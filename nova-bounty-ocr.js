const TESSERACT_URL='https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js';

const clean=value=>String(value??'').replace(/\s+/g,' ').trim();
export const cleanOcrName=value=>clean(value).normalize('NFC').replace(/(\p{Script=Han})\s+(?=\p{Script=Han})/gu,'$1');
const digits=value=>clean(value).normalize('NFKC').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0)).replace(/[^0-9]/g,'');

function wordsFromTsv(tsv){
 const lines=String(tsv||'').trim().split(/\r?\n/);if(lines.length<2)return [];
 const hasHeader=lines[0].startsWith('level\t');
 const headers=hasHeader?lines[0].split('\t'):['level','page_num','block_num','par_num','line_num','word_num','left','top','width','height','conf','text'];
 return lines.slice(hasHeader?1:0).map(line=>{const values=line.split('\t'),row=Object.fromEntries(headers.map((key,index)=>[key,values[index]??'']));return {...row,left:Number(row.left),top:Number(row.top),width:Number(row.width),height:Number(row.height),conf:Number(row.conf)};}).filter(word=>word.level==='5'&&clean(word.text)&&Number.isFinite(word.left)&&Number.isFinite(word.top));
}

function groupLines(words){
 const groups=new Map();
 for(const word of words){const key=[word.block_num,word.par_num,word.line_num].join(':');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(word);}
 return [...groups.values()].map(items=>{// TSV word order preserves right-to-left and mixed-script reading order.
 items.sort((a,b)=>Number(a.word_num)-Number(b.word_num));return {text:clean(items.map(item=>item.text).join(' ')),left:Math.min(...items.map(item=>item.left)),top:Math.min(...items.map(item=>item.top)),right:Math.max(...items.map(item=>item.left+item.width)),bottom:Math.max(...items.map(item=>item.top+item.height)),confidence:items.reduce((sum,item)=>sum+Math.max(0,item.conf),0)/items.length};}).sort((a,b)=>a.top-b.top||a.left-b.left);
}

export function parseLeaderboardTsv(tsv,{page=1,width,height,includeSlots=false,bands=null,donations=false,strictRanks=false}){
 const words=wordsFromTsv(tsv),rows=[];
 const regions=bands||Array.from({length:7},(_,slot)=>({top:height*slot/7,bottom:height*(slot+1)/7}));
 for(let slot=0;slot<regions.length;slot++){
  const {top,bottom}=regions[slot];
  const inSlot=words.filter(word=>{const y=word.top+word.height/2;return y>=top&&y<bottom;});
  const rankText=groupLines(inSlot.filter(word=>word.left+word.width/2<width*.19)).filter(line=>!strictRanks||(line.confidence>=70&&/^[\p{N} ]+$/u.test(line.text))).map(line=>digits(line.text)).find(value=>value&&Number(value)>0&&Number(value)<10000);
  const scoreText=groupLines(inSlot.filter(word=>word.left+word.width/2>width*.72)).map(line=>digits(line.text)).filter(value=>/^\d{1,12}$/.test(value)).sort((a,b)=>b.length-a.length)[0];
  const middle=groupLines(inSlot.filter(word=>{const x=word.left+word.width/2;return x>width*(donations ? .368 : .325)&&x<width*.72;})).filter(line=>line.text.length>0);
  const allianceIndex=middle.findIndex(line=>/\[[^\]]{1,12}\]|\b(?:NvSP|UNIi)\b/i.test(line.text));
  const allianceLine=donations?null:allianceIndex>=0?middle[allianceIndex]:middle.length>1?middle.at(-1):null;
  const nameLine=middle.find((line,index)=>index!==allianceIndex&&line!==allianceLine);
  if(!bands&&!rankText&&scoreText===undefined&&!nameLine)continue;
  rows.push({...includeSlots?{slot,ocrSlot:slot,slotBounds:{top,bottom},nameBounds:nameLine?{left:nameLine.left,top:nameLine.top,right:nameLine.right,bottom:nameLine.bottom}:null}: {},rank:Number(rankText)||0,name:cleanOcrName(nameLine?.text),alliance:clean(allianceLine?.text||''),score:scoreText??'',ocrIncomplete:!nameLine||scoreText===undefined,page,playerKey:'',playerName:'',playerAlliance:'',playerChecked:false,allianceChecked:false,scoreChecked:false,excluded:false,ocrConfidence:Math.round(Math.min(nameLine?.confidence??0,allianceLine?.confidence??nameLine?.confidence??0))});
 }
 return rows;
}

export function recoverRanks(rows,observations){
 // A leaderboard position must be read, never inferred from neighbouring players.
 return rows.map(row=>({...row,rank:row.rank||observations[row.slot]||0}));
}
export function detectLeaderboardBands({width,height,data}){
 const runs=[];let start=null;
 for(let y=Math.floor(height*.15);y<Math.floor(height*.9);y++){
  let hits=0;
  for(const x of [.055,.95,.68]){const i=(y*width+Math.floor(width*x))*4,r=data[i],g=data[i+1],b=data[i+2];if((r>130&&r<240&&b-r>=8&&b-r<65&&g>=r-5&&b>=g)||(r>235&&g>190&&b<140)||(r>235&&g>165&&g<235&&b>145&&b<205))hits++;}
  if(hits>=2){if(start===null)start=y;}else if(start!==null){runs.push({top:start,bottom:y});start=null;}
 }
 if(start!==null)runs.push({top:start,bottom:Math.floor(height*.9)});
 const merged=[];
 for(const run of runs){const last=merged.at(-1);if(last&&run.top-last.bottom<height*.003)last.bottom=run.bottom;else merged.push({...run});}
 const bands=merged.filter(r=>r.bottom-r.top>height*.035&&r.bottom-r.top<height*.12);
 // A member's green card can appear in the scrolling list as well as
 // pinned below it. Only accept green between two normal cards. Append
 // its slot so older evidence retains the same index for every normal row.
 for(let i=1,n=bands.length;i<n;i++){
  const before=bands[i-1],after=bands[i];
  const pitch=(after.top-before.top)/2;
  if(pitch<width*.155||pitch>width*.205)continue;
  const top=Math.round(before.top+pitch),bottom=Math.round(after.top-pitch*.1);
  let hits=0;
  for(let y=top;y<bottom;y++){
   for(const x of [.055,.68,.95]){
    const k=(y*width+Math.floor(width*x))*4;
    if(data[k+1]>data[k]+40&&data[k+1]>data[k+2]+40)hits++;
   }
  }
  if(hits>(bottom-top)*1.7)bands.push({top,bottom});
 }
 return bands.length>=1&&bands.length<=10?bands:[];
}
function imageLayout(image,donations){
 const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);const bands=detectLeaderboardBands(ctx.getImageData(0,0,c.width,c.height));
 if(bands.length){const top=bands[0].top,bottom=Math.max(...bands.map(b=>b.bottom));return {donations,top,bottom,bands:bands.map(b=>({top:b.top-top,bottom:b.bottom-top})),uncertain:false};}
 const top=Math.round(image.naturalHeight*.245),bottom=Math.round(image.naturalHeight*.805);return {donations,top,bottom,bands:Array.from({length:7},(_,i)=>({top:(bottom-top)*i/7,bottom:(bottom-top)*(i+1)/7})),uncertain:true};
}
function rankCanvas(image,layout){
 const canvas=document.createElement('canvas'),top=layout.top,bottom=layout.bottom;canvas.width=Math.round(image.naturalWidth*.19)*2;canvas.height=(bottom-top)*2;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,top,canvas.width/2,bottom-top,0,0,canvas.width,canvas.height);const data=ctx.getImageData(0,0,canvas.width,canvas.height);
 for(let i=0;i<data.data.length;i+=4){const value=Math.min(data.data[i],data.data[i+1],data.data[i+2])>225?0:255;data.data[i]=data.data[i+1]=data.data[i+2]=value;}ctx.putImageData(data,0,0);return canvas;
}
function cropLeaderboard(image,enhance=false,layout){
 const canvas=document.createElement('canvas'),top=layout.top,bottom=layout.bottom;
 canvas.width=image.naturalWidth;canvas.height=bottom-top;
 const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,top,image.naturalWidth,canvas.height,0,0,canvas.width,canvas.height);
 if(!enhance)return canvas;
 const pixels=context.getImageData(0,0,canvas.width,canvas.height);
 for(let i=0;i<pixels.data.length;i+=4){const gray=.299*pixels.data[i]+.587*pixels.data[i+1]+.114*pixels.data[i+2];const value=(i/4)%canvas.width<canvas.width*.19?(gray>240?0:255):gray<145?0:gray>205?255:Math.round((gray-145)*255/60);pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;}
 context.putImageData(pixels,0,0);return canvas;
}

function nameCanvas(image,slot,bounds,layout){
 const top=layout.top,band=layout.bands[slot],rowHeight=band.bottom-band.top;
 if(layout.donations)bounds=null;
 const x=layout.donations?image.naturalWidth*.369:bounds?Math.max(image.naturalWidth*.32,bounds.left-6):image.naturalWidth*.327;
 const y=bounds?Math.max(0,bounds.top-6):band.top+rowHeight*(layout.donations ? .24 : .16);
 const width=layout.donations?image.naturalWidth*.38:bounds?Math.min(image.naturalWidth*.74-x,bounds.right+6-x):image.naturalWidth*.413;
 const height=bounds?bounds.bottom+6-y:rowHeight*(layout.donations ? .53 : .42);
 const canvas=document.createElement('canvas');
 canvas.width=Math.round(width*3);canvas.height=Math.round(height*3);
 // Isolate the name line at original colour: thresholding can erase fine CJK strokes.
 const ctx=canvas.getContext('2d');ctx.drawImage(image,x,top+y,width,height,0,0,canvas.width,canvas.height);return canvas;
}

function loadImage(url){return new Promise((resolve,reject)=>{const image=new Image();image.crossOrigin='anonymous';image.onload=()=>resolve(image);image.onerror=()=>reject(Error('The private screenshot could not be opened for OCR.'));image.src=url;});}

export async function createLeaderboardOcr(onProgress=()=>{},{careful=false,namesOnly=false,metric=null,needsNameReview=()=>true}={}){
 const module=await import(TESSERACT_URL);
 const {createWorker,PSM}=module.default??module;
 if(typeof createWorker!=='function'||!PSM)throw Error('The OCR library could not initialize. Reload this page and try again.');
 let nameWorker,arabicWorker,detailWorker,latinWorker,digitWorker,nativeWorker;
 const worker=namesOnly?null:await createWorker(['eng','vie','ara','chi_sim','chi_tra','jpn','kor'],1,{logger:event=>{if(event?.status)onProgress(event.status,Math.round((event.progress||0)*100));}});
 await worker?.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT,preserve_interword_spaces:'1',user_defined_dpi:'300'});
 async function focusedNames(image,layout,rows){
  // Never let a failed mixed-script pass decide which script may be read.
  // One worker at a time keeps the focused retry practical on mobile.
  for(const [label,languages] of [['Korean',['kor','eng']],['Vietnamese',['vie','eng']],['Chinese',['chi_sim','chi_tra','eng']]]){
   const pending=rows.filter(r=>needsNameReview(r)&&Number.isInteger(r.ocrSlot??r.slot)&&!!layout.bands[r.ocrSlot??r.slot]);
   if(!pending.length)break;
   await nativeWorker?.terminate();nativeWorker=await createWorker(languages,1,{}, {load_system_dawg:'0',load_freq_dawg:'0'});
   await nativeWorker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE,preserve_interword_spaces:'1',user_defined_dpi:'300'});
   for(let index=0;index<pending.length;index++){
    const row=pending[index];onProgress('Reading '+label+' names',Math.round((index+1)/pending.length*100));
    const pass=await nativeWorker.recognize(nameCanvas(image,row.ocrSlot??row.slot,null,layout));
    const name=cleanOcrName(pass.data.text);recordNameReading(row,name,pass.data.confidence);
    if(name&&pass.data.confidence>=40)row.nativeNameReadings=[...(row.nativeNameReadings||[]),{language:label,name,confidence:pass.data.confidence}].slice(-12);
   }
  }
  return rows;
 }
 return {
  async readNames(url,page,existingRows){
   const image=await loadImage(url),layout=imageLayout(image,metric==='donations');
   // Saved source slots must still fit a detected layout. Never guess an identity
   // from a different row when a screenshot cannot be segmented reliably.
   if(layout.uncertain)return [];
   const rows=existingRows.filter(r=>r.page===page&&!r.playerKey&&!r.excluded&&Number.isInteger(r.ocrSlot)&&!!layout.bands[r.ocrSlot]).map(r=>({...r,nativeOriginalName:r.name,ocrAlternatives:[...(r.ocrAlternatives||[])],nativeNameReadings:[...(r.nativeNameReadings||[])]}));
   return focusedNames(image,layout,rows);
  },
  async read(url,page){
   const image=await loadImage(url),layout=imageLayout(image,metric==='donations'),canvas=cropLeaderboard(image,false,layout),result=await worker.recognize(canvas,{}, {tsv:true});let rows=parseLeaderboardTsv(result.data.tsv,{page,width:canvas.width,height:canvas.height,includeSlots:true,bands:layout.bands,donations:layout.donations,strictRanks:!!metric});
   // Use original pixels first. A contrast pass is only additional evidence.
   const contrast=cropLeaderboard(image,true,layout),contrastResult=await worker.recognize(contrast,{}, {tsv:true});
   const other=parseLeaderboardTsv(contrastResult.data.tsv,{page,width:contrast.width,height:contrast.height,includeSlots:true,bands:layout.bands,donations:layout.donations,strictRanks:!!metric});
   const original=rows;
   rows=combinePageReadings(original,other);
   if(metric&&!layout.uncertain){
    const slots=completeSlots(layout.bands,image.naturalWidth);
    rows=rows.filter(row=>slots.includes(row.slot));
   }
   if(!metric&&rows.some(row=>!row.rank)){
    onProgress('Reading leaderboard positions',0);const ranks=rankCanvas(image,layout),observations={};
    try{await worker.setParameters({tessedit_char_whitelist:'0123456789',tessedit_pageseg_mode:PSM.SPARSE_TEXT});const pass=await worker.recognize(ranks,{}, {tsv:true});
     for(const word of wordsFromTsv(pass.data.tsv)){const n=Number(digits(word.text)),slot=layout.bands.findIndex(b=>(word.top+word.height/2)/2>=b.top&&(word.top+word.height/2)/2<b.bottom);if(word.conf>=65&&n>0&&n<=10000&&slot>=0&&slot<layout.bands.length)observations[slot]=observations[slot]===undefined?n:0;}
     rows=recoverRanks(rows,observations);
    }finally{await worker.setParameters({tessedit_char_whitelist:'',tessedit_pageseg_mode:PSM.SPARSE_TEXT});}
   }
   // Donation names are centered next to a role badge and have no
   // second alliance line. The focused crop excludes that badge.
   // Read every name in isolation, including names the page pass misread as Latin.
   detailWorker=worker;
   await detailWorker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE,preserve_interword_spaces:'0',user_defined_dpi:'300'});
   for(const row of rows){
    if(metric&&!needsNameReview(row))continue;
    onProgress('Reading individual names',Math.round(row.slot/rows.length*100));
    const pass=await detailWorker.recognize(nameCanvas(image,row.slot,row.nameBounds,layout)),name=cleanOcrName(pass.data.text);
    recordNameReading(row,name,pass.data.confidence);
   }
   await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT,preserve_interword_spaces:'1'});
   // Always read the complete name line. Page OCR can detect only ornaments and
   // produce a crop that drops the actual Latin name (e.g. BANGBANG or Mai).
   latinWorker??=await createWorker(['eng','vie'],1);
   await latinWorker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE,preserve_interword_spaces:'1',user_defined_dpi:'300'});
   for(const row of rows){
    onProgress('Reading full name lines',Math.round((row.slot+1)/rows.length*100));
    const pass=await latinWorker.recognize(nameCanvas(image,row.slot,null,layout));
    recordFullNameReading(row,cleanOcrName(pass.data.text),pass.data.confidence);
   }
   // Read positions separately from medals/avatars using only the white numeral.
   // An uncertain position stays unknown; it is never inferred from row order.
   digitWorker??=await createWorker(['eng'],1);
   await digitWorker.setParameters({tessedit_pageseg_mode:metric?PSM.SINGLE_LINE:PSM.SINGLE_WORD,tessedit_char_whitelist:'0123456789',user_defined_dpi:'300'});
   for(const row of rows){
    const band=layout.bands[row.slot],h=band.bottom-band.top,c=document.createElement('canvas');
    if(metric){
     let rank=await readCell(digitWorker,image,layout,row.slot,true);
     if(!rank&&!row.rank){
      await digitWorker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_WORD});
      try{rank=await readCell(digitWorker,image,layout,row.slot,true,true);}
      finally{await digitWorker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE});}
     }
     let score=await readCell(digitWorker,image,layout,row.slot,false);
     if(!score&&!row.score){
      // Single glyphs such as an actual zero can disappear in line mode.
      await digitWorker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_CHAR});
      try{
       const single=await readCell(digitWorker,image,layout,row.slot,false,true);
       if(single==='0')score=single;
      }finally{await digitWorker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE});}
     }
     reconcileCells(row,rank,score);
     const reads=[original[row.slot]?.score,other[row.slot]?.score,score];
     if(row.score&&!row.ocrScoreConflict&&reads.filter(v=>v===row.score).length<2){
      row.singleReading=true;row.ocrScoreConflict=true;
     }
     continue;
    }
    const x=image.naturalWidth*.075,y=layout.top+band.top+h*.2,w=image.naturalWidth*.115,height=h*.65;
    c.width=Math.round(w*3);c.height=Math.round(height*3);const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,x,y,w,height,0,0,c.width,c.height);
    const pixels=ctx.getImageData(0,0,c.width,c.height);for(let i=0;i<pixels.data.length;i+=4){const value=Math.min(pixels.data[i],pixels.data[i+1],pixels.data[i+2])>225?0:255;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;}ctx.putImageData(pixels,0,0);
    const pass=await digitWorker.recognize(c),n=Number(digits(pass.data.text));row.rank=pass.data.confidence>=70&&n>0&&n<10000?n:0;row.ocrRankConflict=false;row.ocrRankAlternatives=[];
   }
   const arabicRows=rows.filter(row=>[row.name,...(row.ocrAlternatives||[])].some(n=>/\p{Script=Arabic}/u.test(n)));
   if(arabicRows.length&&!careful&&!metric){
    arabicWorker??=await createWorker(['ara'],1);
    await arabicWorker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE,preserve_interword_spaces:'0',user_defined_dpi:'300'});
    for(const row of arabicRows){
     const pass=await arabicWorker.recognize(nameCanvas(image,row.slot,row.nameBounds,layout)),name=cleanOcrName(pass.data.text);
     recordNameReading(row,name,pass.data.confidence);
    }
   }
   const chineseRows=rows.filter(row=>[row.name,...(row.ocrAlternatives||[])].some(n=>/\p{Script=Han}/u.test(n)));
   if(chineseRows.length&&!careful&&!metric){
    nameWorker??=await createWorker(['chi_tra','chi_sim','eng','vie'],1);
    await nameWorker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE,preserve_interword_spaces:'0',user_defined_dpi:'300'});
    for(const row of chineseRows){
     onProgress('Reading Chinese name closely',Math.round(row.slot/rows.length*100));
     const pass=await nameWorker.recognize(nameCanvas(image,row.slot,row.nameBounds,layout)),name=cleanOcrName(pass.data.text);
     recordNameReading(row,name,pass.data.confidence);
    }
   }
   // The normal scan already runs a multilingual name pass. Reserve the
   // three extra language-specific workers for an explicit careful reread.
   if(!metric||careful)await focusedNames(image,layout,rows);
   if(careful){
    // A failed first pass must not decide which script is allowed to be read.
    // Full name-line crops retain characters omitted by page-level detection.
    for(const languages of [['ara'],['chi_sim','chi_tra'],['jpn'],['kor'],['eng','vie']]){
     const scriptWorker=await createWorker(languages,1);
     try{
      await scriptWorker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE,preserve_interword_spaces:'1',user_defined_dpi:'300'});
      for(const row of rows){
       onProgress('Careful name reading · '+languages.join(' + '),Math.round((row.slot+1)/rows.length*100));
       const pass=await scriptWorker.recognize(nameCanvas(image,row.slot,null,layout));
       recordNameReading(row,cleanOcrName(pass.data.text),pass.data.confidence);
      }
     }finally{await scriptWorker.terminate();}
    }
   }
   return rows.map(({slot,nameBounds,slotBounds,...row})=>({...row,ocrSlot:slot,layoutUncertain:layout.uncertain}));
  },
  terminate:()=>Promise.all([worker?.terminate(),nameWorker?.terminate(),arabicWorker?.terminate(),latinWorker?.terminate(),digitWorker?.terminate(),nativeWorker?.terminate()])
 };
}

export function recordNameReading(row,name,confidence){
 name=cleanOcrName(name);
 if(!name||confidence<40)return;
 if(!row.name){row.name=name;row.ocrNameRecovered=true;return;}
 row.ocrAlternatives=[...new Set([...(row.ocrAlternatives||[]),name])].filter(n=>n!==row.name);
 if(row.ocrAlternatives.length)row.ocrNeedsReview=true;
}

export function mergeNativeNameReadings(target,reading){
 if(target.playerKey||target.excluded||target.autoMatchBlocked||target.page!==reading.page||target.ocrSlot!==reading.ocrSlot)return false;
 for(const name of [reading.name,...(reading.ocrAlternatives||[])])recordNameReading(target,name,100);
 target.nativeNameReadings=reading.nativeNameReadings||[];target.nativeNameVersion=1;return true;
}
export function combinePageReadings(original,contrast){
 const rows=original.map(r=>({...r,nativeOriginalName:r.name,ocrAlternatives:[...(r.ocrAlternatives||[])]}));
 for(const other of contrast){
  const row=rows.find(r=>r.slot===other.slot);
  if(!row){rows.push({...other,ocrNeedsReview:true});continue;}
  recordNameReading(row,other.name,other.ocrConfidence);
  if(!row.alliance&&other.alliance)row.alliance=other.alliance;
  if(!row.score&&other.score){row.score=other.score;row.ocrScoreRecovered=true;}
  if(!row.rank&&other.rank)row.rank=other.rank;
  if(row.score&&other.score&&row.score!==other.score){row.ocrNeedsReview=true;row.ocrScoreConflict=true;row.ocrScoreAlternatives=[...new Set([...(row.ocrScoreAlternatives||[]),other.score].filter(v=>v!==''))];}
  if(row.rank&&other.rank&&row.rank!==other.rank){row.ocrNeedsReview=true;row.ocrRankConflict=true;row.ocrRankAlternatives=[...new Set([...(row.ocrRankAlternatives||[]),other.rank])];}

 }
 return rows.sort((a,b)=>a.slot-b.slot);
}

export function recordFullNameReading(row,name,confidence){
 if(confidence>=40){recordNameReading(row,name,confidence);return;}
 // Keep a legible Latin fragment surrounded by ornaments as a weak suggestion.
 // Weak readings cannot become automatically accepted exact-name suggestions.
 if(name&&/[A-Za-z]{3,}/.test(name)){
  row.ocrAlternatives=[...new Set([...(row.ocrAlternatives||[]),name])].filter(n=>n!==row.name);
  row.ocrWeakAlternatives=[...new Set([...(row.ocrWeakAlternatives||[]),name])];row.ocrNeedsReview=true;
 }
}

// Keep indices into the original evidence image even when the first or last
// visible card is clipped by a scroll. Other aspect ratios retain manual review.
export function completeSlots(bands,width){
 const ids=bands.map((_,i)=>i);
 const heights=bands.map(b=>b.bottom-b.top).sort((a,b)=>a-b);
 const typical=heights[Math.floor(heights.length/2)];
 if(bands.length<4||typical<width*.115||typical>width*.205)return ids;
 return ids.filter(i=>bands[i].bottom-bands[i].top>=typical*.83);
}

async function readCell(worker,image,layout,slot,rank,single=false){
 const band=layout.bands[slot],h=band.bottom-band.top;
 const x=rank ? .056 : single ? .791 : layout.donations ? .765 : .712;
 const right=rank ? .193 : .948;
 const w=image.naturalWidth*(right-x),height=h*(single ? .76 : .67);
 const canvas=document.createElement('canvas');
 const scale=Math.min(4,(single?4320:3000)/image.naturalWidth);
 canvas.width=Math.round(w*scale);canvas.height=Math.round(height*scale);
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(image,image.naturalWidth*x,layout.top+band.top+(single ? .12 : .17)*h,w,height,0,0,canvas.width,canvas.height);
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),p=pixels.data;
 for(let i=0;i<p.length;i+=4){
  // White rank lettering and dark score digits on coloured cards.
  const ink=rank?Math.min(p[i],p[i+1],p[i+2])>(single?238:224):(p[i]+2*p[i+1]+p[i+2])/4<(single?120:139);
  p[i]=p[i+1]=p[i+2]=ink?0:255;
 }
 ctx.putImageData(pixels,0,0);
 const {data}=await worker.recognize(canvas);
 const value=digits(data.text);
 return data.confidence>=65&&/^\d{1,12}$/.test(value)?value:'';
}

export function reconcileCells(row,rank,score){
 const n=Number(rank);
 if(n>0&&n<10000){
  if(row.rank&&row.rank!==n){
   row.ocrRankConflict=true;
   row.ocrRankAlternatives=[...new Set([...(row.ocrRankAlternatives||[]),n])];
  }else row.rank=n;
 }
 if(score!==''&&row.score!==score){
  if(row.score!==''){
   row.ocrScoreConflict=true;
   row.ocrScoreAlternatives=[...new Set([...(row.ocrScoreAlternatives||[]),score])];
  }else{row.score=score;row.ocrScoreRecovered=true;}
 }
 return row;
}
