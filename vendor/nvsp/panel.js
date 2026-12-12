// Keep panel visibility outside the shared lineup and exported map.
(()=>{
 const labels={
  en:['Hide players','Show players'],es:['Ocultar jugadores','Mostrar jugadores'],
  pt:['Ocultar jogadores','Mostrar jogadores'],fr:['Masquer les joueurs','Afficher les joueurs'],
  ar:['إخفاء اللاعبين','إظهار اللاعبين'],vi:['Ẩn người chơi','Hiện người chơi'],
  ko:['플레이어 숨기기','플레이어 표시'],de:['Spieler ausblenden','Spieler anzeigen']
 };
 const root=document.getElementById('root'),toggle=document.createElement('button');
 toggle.className='btn roster-toggle';toggle.type='button';
 const icon='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M9 4v16m8-11-3 3 3 3"/></svg>';
 toggle.innerHTML=icon+'<span></span>';
 const label=toggle.querySelector('span');
 const hidden={pool:false,map:false};
 let panel,kind;
 function paint(){
  const collapsed=panel.parentElement.classList.contains('players-hidden');
  toggle.setAttribute('aria-expanded',String(!collapsed));
  const text=(labels[document.documentElement.lang.split('-')[0]]||labels.en)[Number(collapsed)];
  if(label.textContent!==text)label.textContent=text;
 }
 function mount(){
  const next=root.querySelector('.planner>.planner-side,.draft>.pool');
  const actions=next?.closest('.main')?.querySelector('.event-bar .event-actions');
  if(!actions){toggle.remove();panel=null;return;}
  panel=next;
  kind=panel.classList.contains('pool')?'pool':'map';
  panel.parentElement.classList.toggle('players-hidden',hidden[kind]);
  toggle.classList.toggle('board-toggle',kind==='pool');
  if(!panel.id)panel.id='planner-players';
  toggle.setAttribute('aria-controls',panel.id);
  if(toggle.parentNode!==actions)actions.prepend(toggle);
  paint();
 }
 toggle.onclick=()=>{
  hidden[kind]=panel.parentElement.classList.toggle('players-hidden');
  paint();
 };
 const relevant='.planner-side,.pool,.event-actions';
 new MutationObserver(records=>{
  if(panel&&(!panel.isConnected||!toggle.isConnected))return mount();
  if(records.some(r=>Array.from(r.addedNodes).some(n=>n.nodeType===1&&(n.matches(relevant)||n.querySelector(relevant)))))mount();
 }).observe(root,{childList:true,subtree:true});
 new MutationObserver(()=>{if(panel)paint();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 mount();
})();
