// Self-contained walkthrough. No network calls, saved data or real people.
import {readFile,writeFile} from 'node:fs/promises';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const inline=async path=>(await read(path)).replace(/^import .*;$/gm,'').replaceAll('export ','');
const intake=(await inline('supabase/functions/nova-family/intake.mjs')).split('const digits=')[0];
const theme=(await read('hub-theme.css')).split('html[data-hub-theme] {')[0];
const css=await read('discord-admin.css');
const html=`<!doctype html><html lang="en" data-hub-theme="light"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>Nova Family · Discord access</title><style>
${theme}
:root{--portal-stars:#fff;--portal-night:#102838;--portal-art-shadow:#07193444;--portal-sun:#fed785}
html[data-hub-theme=light]{--portal-text:#192a40;--portal-muted:#576a80;--portal-canvas:#f3f6f9;--portal-surface:#fff;--portal-border:#dbe3eb;--portal-raised:#eef2f6;--portal-control-border:#98a6b8;--portal-accent:#056f69;--portal-primary:#076e68;--portal-success:#127153;--portal-success-surface:#dff6eb;--portal-warning:#8c530f;--portal-warning-surface:#ffefc9;--portal-danger:#af3449;--portal-danger-surface:#ffe9ec;--portal-backdrop:#0b203561}
html[data-hub-theme=dark]{--portal-canvas:#0c1622;--portal-surface:#132436;--portal-raised:#21394c;--portal-border:#2a4356;--portal-accent:#70e2ce;--portal-primary:#70e2ce;--portal-muted:#a6bbcf}
*{box-sizing:border-box}body{margin:0;background:var(--portal-canvas);color-scheme:var(--portal-scheme);color:var(--portal-text);font:14px -apple-system,BlinkMacSystemFont,system-ui,sans-serif}
main,.demo-inner{max-width:1240px;margin:auto;padding:0 4vw}main{padding-bottom:24px}
header{background:#0d2234;color:#f5fcff}
.demo-inner,.demo-actions,.brand,.demo-actions button,.demo-actions select{display:flex;align-items:center;gap:10px}
.demo-inner{min-height:68px;justify-content:space-between}
.brand{font-size:18px;font-weight:660;letter-spacing:-.5px}
.brand svg{color:#7fe7d3}
.brand small{font-size:11px;letter-spacing:.05em;text-transform:uppercase;font-weight:600;background:#233f51;color:#b7d8e4;border:1px solid #39566a;border-radius:6px;padding:4px 7px;margin-left:4px}
.demo-actions button,.demo-actions select{background:#183448;color:#f3fbff;border:1px solid #355366;font:550 13px system-ui;min-height:36px;border-radius:8px;padding:8px 12px;cursor:pointer;gap:7px}
.demo-actions button:hover,.demo-actions select:hover{background:#25495c}
.demo-actions #theme{border-color:transparent;background:transparent;padding:8px}
#intro{display:flex;align-items:center;justify-content:center;padding:16px 0;font-size:12px;color:var(--portal-muted);text-align:center}
${css}
@media(min-width:1240px){main,.demo-inner{padding-inline:40px}}
@media(max-width:720px){.demo-inner{padding-block:12px;flex-wrap:wrap;justify-content:center;gap:12px}.demo-actions{width:100%;justify-content:center;gap:6px}.demo-actions button,.demo-actions select{font-size:12px;padding:6px 9px}.demo-actions button:not(#theme) svg{display:none}.demo-actions select{max-width:26%}.demo-actions #theme{padding:5px}.brand svg{width:25px;height:25px}.brand{font-size:16px}main,.demo-inner{padding-inline:12px}}
@media(max-width:365px){.demo-actions button,.demo-actions select{font-size:11px;padding:4px 5px}}
</style>
<header><div class="demo-inner">
 <div class="brand"><svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="m18 0 3.2 12.7 8.5-6.5-6.3 8.7L36 18l-12.6 3.1 6.3 8.7-8.5-6.5L18 36l-3.2-12.7-8.5 6.5 6.3-8.7L0 18l12.6-3.1-6.3-8.7 8.5 6.5z"/><circle cx="18" cy="18" r="3" fill="#0d2234"/></svg>Nova Family <small>Offline preview</small></div>
 <div class="demo-actions"><select aria-label="Welcome language" id="lang"></select><button id="join">Welcome form</button><button id="verify">Leader popup</button><button id="theme" aria-label="Switch theme" title="Switch theme"></button></div>
</div></header>
<main><div id="admin" class="family-admin" data-preview></div><div id="intro">Sample accounts only · Nothing is sent to Discord · Reload to reset</div></main>
<script type="module">
${await inline('discord-policy.mjs')}
${await inline('discord-ui.mjs')}
${await inline('roster-photo.mjs')}
${await inline('discord-game-info.mjs')}
${await inline('directory-lookup.mjs')}
${await inline('discord-admin.mjs')}
${await inline('discord-review.mjs')}
${intake}
const $=s=>document.getElementById(s);
const fixtures=[
 ['R a í n ★','NvSP','R4','Rain','rainfall','vi','pending',0],
 ['Nightingale','WaE','R5','Nightingale','night.ingale','fr','approved',2],
 ['Sundial','BaDa','R3','Sun','sundial','ko','unmatched',3],
 ['Sky River','WaE','R4','Sky River','skyriver','es','pending',2],
 ['Aurora','BaDa','R5','Aurora','aurora_17','ko','pending',3],
 ['Atlas VII','NvSP','R3','Atlas','atlas.vii','de','pending',1],
 ['Mika','WaE','R3','Mika','mika_39','zh-TW','pending',4],
 ['Silver Moon','BaDa','R3','Silver Moon','silvermoon','pt','pending',5],
 ['Comet','NvSP','R2','Comet','comet','en','guest',6],
 ['Lynx','BaDa','R4','Lynx','lynx_88','en','approved',0],
 ['Lyra','WaE','R3','Lyra','lyra','id','declined',4]
];
const players=fixtures.map(([name,alliance,rank],i)=>({key:'sample'+i,name,alliance,rank,uid:String(4010+i),version:'1',server:'1616',lang:'en'}));
const settings={sync:false,guest:false,nicknames:true,welcome:false};
const accounts=players.map((p,i)=>{
 const [,,,display,username,lang,state,art]=fixtures[i];
 const match=state==='approved',applied=state==='pending'||match;
 return {id:String(900+i),display,username,lang:applied?lang:null,art,ign:applied?p.name:null,server:p.server,alliance:applied?p.alliance:null,game_id:applied?p.uid:null,roles:match?defaults(p):state==='unmatched'?[]:['Guest'],state,player_key:match?p.key:null,rename:true,revision:1,manual:{},changed:new Date(Date.now()-[2,3,5,8,15,31,73,122,160,320,420][i]*60000).toISOString()};
});
const catalog=[...roles,'Tank Squad','Missile Squad','Air Squad','Nova Friends','Admin','dig'].map(name=>({name,managed:!['Admin','dig'].includes(name)}));
const data={allowed:true,accounts,settings,revision:1,players,catalog,events:accounts.filter(a=>a.ign).map(a=>({subject:a.id,event:a.state==='pending'?'request':'approve',at:a.changed,detail:{name:a.ign,alliance:a.alliance}})),lastScan:new Date().toISOString()};
for(const person of accounts)Object.assign(person,{alts:[],owner_link:person.state==='approved'});
async function mock({id,command,value,revision}){
 const a=accounts.find(a=>a.id===id);
 if(a&&a.revision!==revision)return {conflict:true};
 if(command==='settings'){Object.assign(settings,value);data.revision++}
 if(a){
  if(command==='quit_game'){a.quit_game=value.quit;a.quit_guest=value.guest}
  if(command==='add_alt'){a.alts.push(players.find(p=>p.key===value.player));a.follow_links=true}
  if(command==='remove_alt')a.alts=a.alts.filter(p=>p.key!==value.player);
  if(command==='roles')a.manual=value.manual;
  if(command==='approve'){
   if(accounts.some(b=>b!==a&&b.player_key===value.player))return {duplicate:true};
   if(value.swap)a.alts=a.alts.map(p=>p.key===value.player?players.find(x=>x.key===a.player_key):p);
   Object.assign(a,{state:'approved',player_key:value.player,rename:value.rename,owner_link:true});
   if(value.saveLanguage)players.find(p=>p.key===value.player).lang=a.lang;
  }
  if(['guest','decline','protect'].includes(command))Object.assign(a,{state:command==='guest'?'guest':command==='decline'?'declined':'unmatched',manual:{},player_key:null});
  a.revision++;
 }
 if(command)data.events.unshift({subject:id,event:command==='quit_game'&&!value.quit?'returned':command,actor:'Preview leader',at:new Date(),detail:value});
 if(settings.sync)for(const person of accounts){
  const p=players.find(p=>p.key===person.player_key);
  const next=approvedPlan(person,p,settings);
  person.roles=[...person.roles.filter(r=>!next.remove.includes(r)),...next.add];
  if(next.nick)person.display=next.nick;
 }
 for(const r of catalog)r.count=accounts.filter(a=>a.roles.includes(r.name)).length;
 return {...data,writable:settings.sync,ok:true};
}
await mountDiscord($('admin'),mock);
$('theme').append(icon('moon'));$('join').prepend(icon('mail',16));$('verify').prepend(icon('popup',16));
$('theme').onclick=()=>{
 const root=document.documentElement;
 const dark=root.dataset.hubTheme!=='dark';
 root.dataset.hubTheme=dark?'dark':'light';$('theme').replaceChildren(icon(dark?'sun':'moon'));
};
function show(a){
 if(!a){const {d,body}=modalBox('No pending requests');body.append('Try the welcome form to add a sample request.');d.showModal();return}
 const dlg=reviewDialog({...data,account:a},(command,body)=>mock({...body,command}));
 document.body.append(dlg);dlg.onclose=()=>dlg.remove();dlg.showModal();
}
$('verify').onclick=()=>show(accounts.find(a=>a.state==='pending'&&!a.quit_game));
for(const [code,name] of Object.entries(languages))$('lang').append(new Option(name,code));
$('join').onclick=()=>{
 const lang=$('lang').value,form=modal(lang).data,{d,body,foot}=modalBox(form.title);
 d.lang=lang;d.dir=lang==='ar'?'rtl':'ltr';d.id='intake';foot.hidden=true;
 const f=make('form');body.append(f);
 for(const {label,description,component:c} of form.components){
  const item=make('label',label),input=make('input');input.name=c.custom_id;input.required=c.required;input.maxLength=c.max_length;
  input.value={ign:'Sundial',server:'1616',alliance:'BaDa',game_id:'4012'}[input.name];
  if(description)item.append(make('small',description));item.append(input);f.append(item);
 }
 const ok=make('button',copy[lang][0]);ok.className='primary';f.append(ok);
 f.onsubmit=e=>{
  e.preventDefault();const a={...Object.fromEntries(new FormData(f)),lang,display:'Guest '+accounts.length,id:String(1000+accounts.length),username:'demo_'+accounts.length,roles:[],state:'pending',revision:1,manual:{},rename:true,changed:new Date()};
  accounts.unshift(a);d.close();window.dispatchEvent(new Event('nova-discord-linked'));show(a);
 };
 d.showModal();
};
</script></html>`;
await writeFile(process.argv[2],html);
