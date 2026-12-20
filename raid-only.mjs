// Register future tools here by their server-returned IDs. Keep private logic
// and data in the owner-checked raid-only dispatch, never in public JS assets.
export function mountRaidTools(panel,tools){
 const workspace=document.createElement('div');
 workspace.className='raid-workspace';
 workspace.innerHTML=`
  <style>
   #raid-tools .raid-workspace{
    position:relative;isolation:isolate;overflow:hidden;text-align:center;
    display:grid;justify-items:center;align-content:center;gap:12px;
    min-height:clamp(310px,53vh,520px);padding:36px 18px;border-radius:22px;
    background:radial-gradient(ellipse at center top,var(--portal-selected),transparent 72%),var(--portal-surface);
    color:var(--portal-text);border:1px solid var(--portal-border)
   }
   #raid-tools .raid-workspace::before{
    content:"";position:absolute;inset:0;z-index:-1;opacity:.2;
    background-image:radial-gradient(var(--portal-control-border) 1px,transparent 1px);
    background-size:21px 21px;mask-image:linear-gradient(115deg,black,transparent 45%,transparent 60%,black)
   }
   #raid-tools svg{width:164px;max-width:70%;height:auto;color:var(--portal-accent)}
   #raid-tools h1{margin:0;font-size:clamp(28px,4vw,40px);letter-spacing:-.035em;line-height:1.12}
   #raid-tools p{color:var(--portal-muted);margin:0;max-width:38ch}
  </style>
  <svg aria-hidden="true" viewBox="0 0 172 116" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round">
   <circle cx="86" cy="58" r="49" stroke-opacity=".22" stroke-dasharray="2 6"/>
   <ellipse cx="86" cy="58" rx="81" ry="21" transform="rotate(-22 86 58)" stroke-opacity=".52"/>
   <path d="m138 12 2 6 6 2-6 2-2 6-2-6-6-2 6-2Zm-110 60 1.5 5.5L35 79l-5.5 1.5L28 86l-1.5-5.5L21 79l5.5-1.5Z" fill="currentColor"/>
   <path d="m86 21 32 14v20q0 24-32 40-32-16-32-40V35Z" fill="var(--portal-surface)" stroke-width="2"/>
   <rect x="73" y="51" width="26" height="21" rx="5" fill="var(--portal-selected)" stroke-width="3"/>
   <path d="M78 51v-6a8 8 0 0 1 16 0v6m-8 9v4" stroke-width="3"/>
  </svg>
  <h1>Raid Only</h1>
  <div data-raid-tools></div>`;
 const list=workspace.querySelector('[data-raid-tools]');
 if(!tools.length){
  const empty=document.createElement('p');
  empty.textContent='Your private tools will appear here.';
  list.append(empty);
 }
 panel.replaceChildren(workspace);
}
