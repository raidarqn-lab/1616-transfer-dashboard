// Use each workspace's first populated region. A single entrance belongs to
// the group, even when the renderer rebuilds its rows for search or sorting.
const results={
 home:'[data-posts]',announcements:'#announcement-list','alliance-announcements':'.aa-messages',
 records:'.records-table-wrap',roster:'.member-list-table',vs:'.vs-matchup',donations:'.donation-weekly-grid',
 recruitment:'.rw-list',winwin:'.ww-metrics',responsibilities:'.responsibility-directory',
 events:'#event-list,.report-card',trains:'.train-workspace-body:has(>:not(button))',shop:'#shop-list',hive:'.hp-grid',
 seasonal:'.flightList tbody',rewards:'.rc-results,.rc-comparison',rampage:'.rp-results',
 meteorite:'.report-card',stars:'.as-results',season:'.se-counts',review:'.review-scroll',
 contributions:'.contribution-scroll',guidelines:'.guidelines-published',
 rankings:'.av-list',penalties:'.pen-list',avr:'.ap-stack',coupons:'.coupon-table tbody',
 'server-top-100':'.sr-list','alliance-members':'.sr-list','alliance-tech':'.at-page:not([role])',
 'war-logs':'.war-list',
 'member-logs':'.war-list',
 squads:'.growth-summary:has(article)',kills:'.growth-summary:has(article)','total-power':'.growth-summary:has(article)',
 'portal-updates':'.history ol',feedback:'.fd-queue,.fd-grid-scroll','developer-access':'fieldset>div:last-child',
 admin:'.admin-category-panel:not([hidden])','raid-discord':'.family-admin','raid-only':'[data-raid-tools]',
 'lw-field-legend':':scope > div','data-governance':'.dg',pvp:'iframe'
};

const playing=new Set(),seen=new Set();
const motion=matchMedia('screen and (prefers-reduced-motion: no-preference)');
const enabled=()=>motion.matches&&!document.hidden;
const controls='input,select,button,a,summary,textarea,[tabindex],dialog,iframe,table,tbody';
let stopWatching,clearChart,sortFrame;
const arrivals=[];
export function leaveSection(){
 stopWatching?.();
 clearChart?.();
 cancelAnimationFrame(sortFrame);sortFrame=0;arrivals.length=0;
 for(const animation of playing)animation.cancel();
 playing.clear();
}
motion.addEventListener?.('change',leaveSection);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leaveSection();});
function settle(event){
 for(const animation of playing)if(animation.effect.target?.contains(event.target))animation.cancel();
}
document.addEventListener('focusin',settle,true);
document.addEventListener('pointerdown',settle,true);

function play(node,id,frames,delay=0,duration=400){
 if(!enabled()||!node?.animate||!node.isConnected||
    node.closest('[hidden],dialog:not([open])')||node.matches(':focus-within,:active'))return;
 const animation=node.animate(frames,{id:'hub-enter-'+id,duration,delay,fill:'backwards',easing:'cubic-bezier(.23,.62,.28,1)'});
 playing.add(animation);
 animation.onfinish=animation.oncancel=()=>playing.delete(animation);
 return animation;
}
function reveal(node,id,delay=0){
 // Controls, tables and scroll containers keep their hit targets.
 const fixed=node.shadowRoot||node.matches(controls)||node.querySelector(controls);
 return play(node,id,fixed?{opacity:[.22,1]}:{opacity:[.16,1],translate:['0 8px','0 0']},delay);
}
export function enterResult(node,delay=0){reveal(node,'result',delay);}

// The grid is constructed synchronously. Prime the first frame before paint
// instead of waiting for a mutation followed by another animation frame.
export function enterOverview(root){
 if(!enabled())return;
 reveal(root.querySelector('.ov-title h1'),'title');
 play(root.querySelector('.ov-reports'),'reports',{opacity:[.25,1]},65);
 let index=0;
 for(const card of root.querySelectorAll('article.ov-card')){
  const delay=95+Math.min(index++,2)*35;
  reveal(card.querySelector('.ov-card-head'),'cards',delay);
  const body=card.querySelector('.ov-body:empty');
  if(body)play(body,'placeholder',{opacity:[.12,1]},delay);
 }
}

// Only group replies that are ready for the same frame. A late card never
// waits behind the rest of the grid. Set initial styles synchronously so
// the first visible frame cannot flash the finished results.
export function enterCard(caption,body,foot){
 if(!enabled())return;
 const parts=[reveal(body,'result')];
 if(caption.childElementCount)parts.push(play(caption,'caption',{opacity:[.18,1]}));
 if(foot.childElementCount)parts.push(play(foot,'links',{opacity:[.22,1]}));
 arrivals.push({body,parts});
 if(!sortFrame)sortFrame=requestAnimationFrame(()=>{
  sortFrame=0;
  const batch=arrivals.splice(0).filter(a=>a.body.isConnected);
  batch.sort((a,b)=>a.body.compareDocumentPosition(b.body)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
  batch.forEach(({parts},i)=>{
   const delay=Math.min(i,2)*65;
   if(delay)for(const animation of parts)animation?.effect.updateTiming({delay});
  });
 });
}

export function enterBars(bars){
 clearChart?.();
 if(!bars||!enabled()||!window.IntersectionObserver)return;
 // Prime the actual marks, leaving every day and value readable. Otherwise
 // the browser can paint a complete graph before reporting intersection.
 const observer=new IntersectionObserver(([entry])=>{
  if(!entry.isIntersecting||clearChart!==clear)return;
  clear();
  for(const bar of bars.querySelectorAll('i:not(.ov-none)')){
   play(bar,'bar',{scale:['1 0','1 1']},0,760);
  }
 });
 function clear(){
  observer.disconnect();bars.removeAttribute('data-awaiting-view');clearChart=null;
 }
 clearChart=clear;
 bars.setAttribute('data-awaiting-view','');
 observer.observe(bars);
}

export function enterSection(root,view,tab='',switching=false){
 leaveSection();
 let key=view+'/'+tab;
 if(!root||!enabled()||view==='overview')return;
 if(seen.has(key)){
  // A deliberate change of destination gets a short transition even when
  // its rows and graphs have already been shown. Refreshes never call this.
  play(root,'page',{opacity:[.4,1]},0,275);
  return;
 }
 let titled=switching,frame;
 const selector=results[view]||':scope > :is(section,div,article,fieldset,iframe):not([role],[data-section-loading])';
 const stop=()=>{
  observer.disconnect();clearTimeout(limit);cancelAnimationFrame(frame);
  stopWatching=null;
 };
 function check(){
  frame=0;
  if(!root.isConnected||root.hidden)return stop();
  const title=!titled&&[...root.querySelectorAll('h1,h2')].find(n=>!n.closest('[hidden],dialog,[data-section-loading]'));
  if(title){
   reveal(title,'title');
   titled=true;
  }
  if(root.hasAttribute('data-list-pending'))return;
  const group=[...root.querySelectorAll(selector)].find(n=>
   !n.closest('[hidden],[aria-busy=true],dialog:not([open])')&&(n.childElementCount||n.shadowRoot||n.matches('iframe')));
  if(!group)return;
  stop();
  if(seen.has(key))return;
  seen.add(key);
  if(!title||!group.contains(title))enterResult(group,title?75:0);
 }
 function queue(){if(!frame)frame=requestAnimationFrame(check);}
 const observer=new MutationObserver(queue);
 observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','aria-busy','data-list-pending']});
 const limit=setTimeout(stop,30000);
 stopWatching=stop;
 queue();
 // A module can identify its initial tab after the heading and results
 // are already visible. Associate that tab without restarting the page.
 return initial=>{
  const shown=seen.has(key);
  key=view+'/'+initial;
  if(shown)seen.add(key);
 };
}
