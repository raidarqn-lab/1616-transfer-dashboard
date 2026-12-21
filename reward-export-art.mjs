// Fixed print palette for paper, darker poster palette for image downloads.
// The starbursts are drawn on the page with no external fonts or artwork.
import {pdfFromCanvases} from './report-export.js?v=report-polish-20260926';
const width=1440,pad=54;
const paper={bg:'#fffdf7',stripe:'#f4f1e6',ink:'#192e36',muted:'#4b615a',accent:'#07565b',gold:'#885f0a',line:'#d3d6c6'};
const night={bg:'#081127',stripe:'#0e1f4a',ink:'#eaf2ff',muted:'#b5c7e8',accent:'#55e2f7',gold:'#ffd58b',line:'#354c76'};

function sky(c,rtl){
 c.save();
 if(rtl){c.translate(width,0);c.scale(-1,1);}
 c.beginPath();c.rect(0,0,width,198);c.clip();
 const wash=c.createLinearGradient(0,0,width,210);
 wash.addColorStop(0,'#061333');wash.addColorStop(.68,'#122d69');wash.addColorStop(1,'#07565b');
 c.fillStyle=wash;c.fillRect(0,0,width,198);
 for(const [x,y,r,hue] of [[1082,123,68,'#ffc86a'],[1340,154,86,'#a1f3eb'],[1226,65,113,'#60e8ff']]){
  const glow=c.createRadialGradient(x,y,0,x,y,r);
  glow.addColorStop(0,hue+'8a');glow.addColorStop(1,hue+'00');
  c.fillStyle=glow;c.fillRect(x-r,y-r,r*2,r*2);
  c.fillStyle=hue;c.strokeStyle=hue;c.lineCap='round';
  for(let i=0;i<32;i++){
   const theta=Math.PI*i/16,dx=Math.cos(theta)*r,dy=Math.sin(theta)*r;
   const length=.65+((11*i)%7)/18;
   c.lineWidth=i%3===0?3:1.45;
   c.beginPath();c.moveTo(x+.18*dx,y+.18*dy);
   c.quadraticCurveTo(x+.48*dx,y+.48*dy-6,x+dx*length,y+dy*length+5);c.stroke();
   c.beginPath();c.arc(x+dx*(length+.12),y+dy*(length+.12)+9,1.8,0,2*Math.PI);c.fill();
  }
 }
 for(const [x,y,r] of [[965,112,8],[1111,26,6],[1372,32,10],[1226,65,19],[54,32,11]]){
  c.save();c.translate(x,y);c.scale(r,r);c.fillStyle='#fffade';
  c.fill(new Path2D('M0 -1 L.2 -.2 1 0 .2 .2 0 1 -.2 .2 -1 0 -.2 -.2Z'));c.restore();
 }
 c.fillStyle='#3ed6f2';c.fillRect(0,194,width,4);
 c.restore();
}

function page(spec,rows,poster,pageIndex=0,total=1){
 const {active,labels:L,rtl}=spec,p=poster?night:paper;
 const step=poster?(rows.length>70?48:rows.length>24?59:74):48;
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=poster?380+step*rows.length:1000;
 const c=canvas.getContext('2d'),height=canvas.height;
 c.fillStyle=p.bg;c.fillRect(0,0,width,height);sky(c,rtl);
 function text(value,x,y,w,size,color,weight=500,align='left'){
  if(value==null||value==='')return;
  c.fillStyle=color;c.font=weight+' '+size+'px "Helvetica Neue", system-ui, sans-serif';
  c.textBaseline='middle';c.direction=rtl?'rtl':'ltr';
  c.textAlign=rtl?(align==='left'?'right':'left'):align;
  c.fillText(String(value),rtl?width-x:x,y,w);
 }
 text('NOVA  SAPPHIRE     /     '+L['Alliance Hub']+'     /     '+L.Rewards,80,33,820,18,'#84f2ff',700);
 text(spec.title,pad,90,860,54,'#fffdf7',750);
 text(spec.owner+'   ·   '+(active.sender||L.Unknown),pad,151,875,29,'#ffe3ae',650);
 const count=active.rows.length+(active.capacity?' / '+active.capacity:'');
 text(L.Recipients+'   ·   '+count,pad,234,460,27,p.ink,750);
 text(active.note,width-pad,234,825,22,p.muted,500,'right');
 const relative=active.rows.some(r=>r.game),absolute=active.rows.some(r=>r.utc);
 const timing=[absolute?L.UTC:'',relative?L['Game time']:''].filter(Boolean).join(' / ');
 const end=spec.category==='gift'?L.Diamonds:active.rows.some(r=>r.bonus)?L.Bonus:'';
 const nameWidth=timing?422:774;
 const head=(v,x,w,align)=>text(v,x,284,w,18,p.muted,700,align);
 head(active.rows[0].rank?L['Claim order']:active.rows[0].position?L['List position']:'',pad+14,175);
 head(L.Player,268,nameWidth);head(timing,728,342);
 head(L.Claims,end?1200:1370,128,'right');head(end,1370,145,'right');
 const peak=active.rows.reduce((n,r)=>Math.max(n,r.claims||0),1);
 rows.forEach((r,i)=>{
  const top=306+i*step,mid=top+step/2,size=Math.min(29,step*.48);
  if(i%2===0){c.fillStyle=p.stripe;c.fillRect(pad,top,width-pad*2,step);}
  const place=r.rank??r.position;
  text(place?'#'+place:'—',pad+14,mid,82,size,r.rank===1?p.gold:p.accent,750);
  text(r.tie,157,mid,88,size*.72,p.muted,550);
  text(r.name||L.Unknown,268,mid,nameWidth,size,p.ink,640);
  if(r.utc||r.game)text('\u2066'+(r.utc||r.game)+'\u2069',728,mid,342,size*.83,p.muted);
  const right=end?1200:1370;
  if(r.claims!=null){
   const x=right-115;
   c.fillStyle=p.line;c.fillRect(rtl?width-x-55:x,mid-3,55,6);
   const w=Math.max(2,55*r.claims/peak);
   c.fillStyle=p.accent;c.fillRect(rtl?width-x-w:x,mid-3,w,6);
   text(r.claims,right,mid,56,size,p.accent,750,'right');
  }
  text(end?(r.diamonds??r.bonus):'',1370,mid,140,size,p.gold,700,'right');
 });
 c.fillStyle=p.line;c.fillRect(pad,height-56,width-pad*2,1);
 text('Nova Scout   /   '+active.label,pad,height-28,475,18,p.muted,650);
 text(L['First observed']+'    \u2066'+active.observed+' UTC\u2069',565,height-28,526,18,p.muted);
 text(total>1?L.Page+' '+(pageIndex+1)+' / '+total:L.Records+'  '+spec.records.length,
  width-pad,height-28,243,18,p.muted,600,'right');
 return canvas;
}

export async function renderReward(format,spec){
 const rows=spec.active.rows;
 if(format==='pdf'){
  const perPage=13,total=Math.ceil(rows.length/perPage);
  const pages=Array.from({length:total},(_,i)=>page(spec,rows.slice(i*perPage,(i+1)*perPage),false,i,total));
  try{return pdfFromCanvases(pages);}
  finally{for(const canvas of pages)canvas.width=1;}
 }
 const canvas=page(spec,rows,true);
 try{return await new Promise(resolve=>canvas.toBlob(resolve,format==='jpg'?'image/jpeg':'image/png',.95));}
 finally{canvas.width=1;}
}
