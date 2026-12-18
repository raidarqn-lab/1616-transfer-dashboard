// A single, bounded entrance effect. The matchup remains readable without canvas.
const DURATION=1100;
const clamp=value=>Math.max(0,Math.min(1,value));
const ease=value=>1-Math.pow(1-clamp(value),3);
function random(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function channel(anchors,seed){
 const rand=random(seed);let points=anchors;
 for(let level=0;level<3;level++){
  const out=[points[0]];
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1],distance=Math.hypot(dx,dy)||1,offset=(rand()-.5)*distance*.65;
   out.push([(a[0]+b[0])/2-dy/distance*offset,(a[1]+b[1])/2+dx/distance*offset],b);
  }
  points=out;
 }
 return points;
}
function partial(points,fraction){
 const end=clamp(fraction)*(points.length-1),index=Math.floor(end),out=points.slice(0,index+1);
 if(index<points.length-1){const a=points[index],b=points[index+1],f=end-index;out.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]);}
 return out;
}
export function mountThunderstrike(stage,{animate=true}={}){
 const canvas=document.createElement('canvas');canvas.className='vs-thunderstrike';canvas.setAttribute('aria-hidden','true');stage.prepend(canvas);
 const ctx=canvas.getContext('2d');if(!ctx)return()=>canvas.remove();
 const home=stage.querySelector('.vs-rivalry-team.own'),away=stage.querySelector('.vs-rivalry-team.opponent'),mark=stage.querySelector('.vs-rivalry-versus');
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const main=channel([[6,-8],[-5,16],[8,30],[-10,47],[4,62],[-7,77],[7,92],[-5,110],[2,128],[-8,158]],210);
 const branches=[channel([[-5,16],[-20,25],[-14,34],[-34,46]],31),channel([[-10,47],[13,53],[21,65],[36,74]],61),channel([[-7,77],[-23,88],[-18,100],[-40,118]],99),channel([[7,92],[24,104],[20,118],[37,129]],71)];
 let width=0,height=0,raf=0,start=0,started=false,playing=false,disposed=false;
 let resize,intersection,removal;
 function path(points){ctx.beginPath();points.forEach((p,i)=>{const x=width/2+p[0],y=p[1]*height/150;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});}
 function bolt(points,alpha=1,size=1,bright=true){
  if(points.length<2||alpha<=0)return;
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';ctx.globalAlpha=alpha;
  if(bright){
   path(points);ctx.strokeStyle='#eba51c';ctx.lineWidth=6*size;ctx.shadowColor='#eaa326';ctx.shadowBlur=17;ctx.stroke();
   path(points);ctx.shadowBlur=5;ctx.strokeStyle='#ffe2a0';ctx.lineWidth=2.9*size;ctx.stroke();
   path(points);ctx.shadowBlur=0;ctx.strokeStyle='#fffef2';ctx.lineWidth=1.15*size;ctx.stroke();
  }else{path(points);ctx.shadowBlur=0;ctx.strokeStyle='#ba842f';ctx.lineWidth=1.1*size;ctx.stroke();}
  ctx.restore();
 }
 function glow(x,y,r,alpha){
  if(alpha<=0)return;
  const px=width/2+x,py=y*height/150,g=ctx.createRadialGradient(px,py,0,px,py,r);
  g.addColorStop(0,`rgba(255,254,230,${alpha})`);g.addColorStop(.2,`rgba(255,214,116,${alpha*.8})`);g.addColorStop(1,'rgba(239,171,42,0)');ctx.fillStyle=g;ctx.fillRect(px-r,py-r,r*2,r*2);
 }
 function drawRest(){
  ctx.clearRect(0,0,width,height);
  glow(0,75,60,.22);bolt(main,.8,.8);branches.forEach(b=>bolt(b,.38,.42));
 }
 function resetText(){for(const team of [home,away]){team.style.removeProperty('transform');team.style.removeProperty('opacity');}mark.style.removeProperty('opacity');mark.style.removeProperty('scale');}
 function finish(){cancelAnimationFrame(raf);playing=false;resetText();drawRest();stage.dataset.thunderstrike=started?'complete':'static';}
 function draw(t){
  ctx.clearRect(0,0,width,height);
  const energy=t<.34?1:Math.pow(1-clamp((t-.34)/.66),1.7),opacity=Math.min(1,t/.045)*energy,travel=clamp(t/.25);
  glow(0,75,96,opacity*.55);bolt(partial(main,travel),opacity,1.5);
  branches.forEach((b,i)=>bolt(partial(b,clamp((travel-(.13+i*.19))/.24)),opacity*.85,.65));
  if(travel<1){const tip=partial(main,travel).at(-1);if(tip)glow(tip[0],tip[1],17,opacity);}
  if(t>.55){const resting=clamp((t-.55)/.45);glow(0,75,60,resting*.22);bolt(main,resting*.8,.8);branches.forEach(b=>bolt(b,resting*.38,.42));}
  // Keep the names and VS legible from the first frame of the full lightning effect.
  // The lightning crosses the centre at 12.5%. Land the mark on that beat.
  const enter=ease(t/.24),offset=(1-enter)*(width<380?6:22);
  const impact=clamp((t-.11)/.42);
  mark.style.scale=String(.84+.16*ease(t/.13)+.16*Math.sin(impact*Math.PI*2)*Math.pow(1-impact,2));
  home.style.transform=`translateX(${-offset}px)`;away.style.transform=`translateX(${offset}px)`;
  home.style.opacity=away.style.opacity=String(.92+enter*.08);mark.style.opacity=String(.9+enter*.1);
 }
 function fit(){
  const bounds=stage.getBoundingClientRect();if(!bounds.width||!bounds.height)return;
  width=bounds.width;height=bounds.height;const dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
  playing?draw(clamp((performance.now()-start)/DURATION)):drawRest();
 }
 function tick(now){
  if(!stage.isConnected){dispose();return;}
  const t=clamp((now-start)/DURATION);draw(t);if(t<1)raf=requestAnimationFrame(tick);else finish();
 }
 function begin(){
  if(started||disposed||document.hidden||!width)return;
  started=true;intersection?.disconnect();
  if(!animate||motion.matches){finish();return;}
  playing=true;stage.dataset.thunderstrike='playing';start=performance.now();draw(0);raf=requestAnimationFrame(tick);
 }
 function onMotion(){if(motion.matches)finish();}
 function onVisibility(){if(document.hidden&&playing)finish();else if(!started&&stage.getBoundingClientRect().top<innerHeight)begin();}
 function dispose(){
  if(disposed)return;disposed=true;cancelAnimationFrame(raf);resize?.disconnect();intersection?.disconnect();removal?.disconnect();
  motion.removeEventListener('change',onMotion);document.removeEventListener('visibilitychange',onVisibility);resetText();
 }
 stage.dataset.thunderstrike='ready';fit();
 resize=new ResizeObserver(fit);resize.observe(stage);
 removal=new MutationObserver(()=>{if(!stage.isConnected)dispose();});removal.observe(document.body,{childList:true,subtree:true});
 motion.addEventListener('change',onMotion);document.addEventListener('visibilitychange',onVisibility);
 intersection=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))begin();},{threshold:.15});intersection.observe(stage);
 return dispose;
}
