// Display labels only. Never change the stored value or use a default for old player records.
export function seasonLabel(value){
 const raw=String(value??'').trim();
 const match=/^(?:(?:season|s)\s*)?(\d{1,3})$/i.exec(raw);
 return match?'Season '+match[1]:raw||'—';
}

// The register and contributions have independent selectors. The review is specific to S4.
export function createSeasonContext(display){
 const selected=new Map([['season','Season 4'],['contributions','Season 4'],['review','Season 4']]);
 let current='season',previous;
 function paint(){
  const label=selected.get(current);
  if(label===previous)return;
  previous=label;
  const number=/^Season (\d+)$/.exec(label)?.[1];
  display(label,number?'S'+number:'');
 }
 return {
  show(view){
   // Outside this workspace the sidebar opens the event register.
   current=selected.has(view)?view:'season';
   paint();
  },
  select(view,value){
   if(view!=='season'&&view!=='contributions')return;
   selected.set(view,seasonLabel(value));
   if(view===current)paint();
  }
 };
}
