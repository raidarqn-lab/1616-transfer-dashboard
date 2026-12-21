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
 squads:'.growth-results:has(table)',kills:'.growth-results:has(table)','total-power':'.growth-results:has(table)',
 'portal-updates':'.history ol',feedback:'.fd-queue,.fd-grid-scroll','developer-access':'fieldset>div:last-child',
 admin:'.admin-category-panel:not([hidden])','raid-discord':'.family-admin','raid-only':'[data-raid-tools]',
 'lw-field-legend':':scope > div',pvp:'iframe'
};

const playing=new Set(),seen=new Set(),headings=new Set();
let stopWatching,chart;
export function leaveSection(){
 stopWatching?.();
 chart?.disconnect();chart=null;
 for(const animation of playing)animation.cancel();
 playing.clear();
}

const motion=matchMedia('(prefers-reduced-motion: no-preference)');
motion.addEventListener?.('change',leaveSection);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leaveSection();});
function settle(event){
 for(const animation of playing)if(animation.effect.target?.contains(event.target))animation.cancel();
}
document.addEventListener('focusin',settle,true);
document.addEventListener('pointerdown',settle,true);

function play(node,id,frames,delay=0,duration=240){
 if(!motion.matches||document.hidden||!node?.animate||!node.isConnected||
    node.closest('[hidden],dialog:not([open])')||node.matches(':focus-within'))return;
 const animation=node.animate(frames,{id:'hub-enter-'+id,duration,delay,fill:'backwards',easing:'cubic-bezier(.2,.72,.26,1)'});
 playing.add(animation);
 animation.onfinish=animation.oncancel=()=>playing.delete(animation);
}

export function enterResult(node,delay=0){
 // Translating a table or interactive wrapper would move hit targets and
 // temporarily change the containing block of its fixed-position children.
 const fixed=node.shadowRoot||node.matches('table,tbody,iframe,[tabindex]')||node.querySelector('input,select,button,a,summary,textarea,[tabindex],dialog');
 play(node,'result',fixed?{opacity:[.5,1]}:{opacity:[.36,1],translate:['0 5px','0 0']},delay);
}

export function enterBars(bars){
 chart?.disconnect();
 if(!bars||!motion.matches||document.hidden||!window.IntersectionObserver)return;
 chart=new IntersectionObserver(([entry],observer)=>{
  if(!entry.isIntersecting||observer!==chart)return;
  observer.disconnect();
  for(const bar of bars.querySelectorAll('i:not(.ov-none)')){
   play(bar,'bar',{scale:['1 0','1 1']},0,700);
  }
 });
 chart.observe(bars);
}

export function enterSection(root,view,tab=''){
 leaveSection();
 const key=view+'/'+tab;
 if(!root||!motion.matches||document.hidden||seen.has(key))return;
 // Feature downloads, including sections that replace their entire shell,
 // can finish long before their data. Only watch the selected section.
 let frame;
 const selector=results[view]||':scope > :is(section,div,article,fieldset,iframe):not([role],[data-section-loading])';
 const stop=()=>{
  observer.disconnect();clearTimeout(limit);cancelAnimationFrame(frame);
  stopWatching=null;
 };
 function check(){
  frame=0;
  if(!root.isConnected||root.hidden)return stop();
  const title=!headings.has(view)&&[...root.querySelectorAll('h1,h2')].find(n=>!n.closest('[hidden],dialog'));
  if(title){
   play(title,'title',{opacity:[.64,1],translate:['0 3px','0 0']});
   headings.add(view);
  }
  if(view==='overview'){
   const reports=root.querySelector('.ov-reports');
   if(reports){
    play(reports,'reports',{opacity:[.6,1]},36);
    for(const head of root.querySelectorAll('.ov-card-head'))play(head,'cards',{opacity:[.58,1]},72);
    seen.add(key);stop();
   }
   return;
  }
  if(root.hasAttribute('data-list-pending'))return;
  const group=[...root.querySelectorAll(selector)].find(n=>
   !n.closest('[hidden],[aria-busy=true],dialog:not([open])')&&(n.childElementCount||n.shadowRoot||n.matches('iframe')));
  if(!group)return;
  seen.add(key);stop();
  if(!title||!group.contains(title))enterResult(group,title?40:0);
 }
 function queue(){if(!frame)frame=requestAnimationFrame(check);}
 const observer=new MutationObserver(queue);
 observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','aria-busy','data-list-pending']});
 const limit=setTimeout(stop,30000);
 stopWatching=stop;
 queue();
}
