// Display labels only. Never change the stored value or use a default for old player records.
export function seasonLabel(value){
 const raw=String(value??'').trim();
 const match=/^(?:(?:season|s)\s*)?(\d{1,3})$/i.exec(raw);
 return match?'Season '+match[1]:raw||'—';
}

// Each page owns its badge, so a background redraw cannot relabel another page.
export function setSeasonBadge(node,value){
 const label=seasonLabel(value);
 const number=/^Season (\d+)$/.exec(label)?.[1];
 node.classList.add('season-page-badge');
 node.dir=number?'ltr':'auto';
 node.textContent=number?'S'+number:label;
 node.title=label;
 node.setAttribute('aria-label',label);
}
