import {dealIcon} from './shop-brief.mjs';
import {SHOP_TYPES,shopIcon} from './shop-icons.js?v=hot-deals-1';
export {SHOP_TYPES,shopIcon};
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Existing Storm imports keep their time conversion.
export function serverDate(now=new Date()){const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));return new Date(Date.UTC(+p.year,+p.month-1,+p.day,+p.hour+5,+p.minute,+p.second));}
export function serverToUtc(value){const target=new Date(value+'Z');if(!Number.isFinite(+target))throw Error('Enter a valid server date and time.');let d=new Date(target);for(let i=0;i<4;i++)d=new Date(+d+(+target-+serverDate(d)));if(+serverDate(d)!==+target)throw Error('This time crosses a clock change. Choose another time.');return d.toISOString();}
export function serverValue(value){return value?serverDate(new Date(value)).toISOString().slice(0,19):'';}

// Match the game's fixed UTC−2 reset, independent of local daylight saving.
const serverOffset=2*60*60*1000;
export function shopDate(now=new Date()){return new Date(+now-serverOffset)}
export function shopToUtc(value){
 const target=new Date(value+'Z');
 if(!Number.isFinite(+target))throw Error('Enter a valid server date and time.');
 return new Date(+target+serverOffset).toISOString();
}
export function shopValue(value){return value?shopDate(new Date(value)).toISOString().slice(0,19):'';}
export function parseShopText(text){const clean=String(text).replace(/[|]/g,'1');const dates=[...clean.matchAll(/(20\d{2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s+(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*(\d{2}))?/g)].map(m=>`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}T${m[4].padStart(2,'0')}:${m[5]}:${m[6]||'00'}`);
const matches=SHOP_TYPES.filter(([key,name])=>key!=='custom'&&clean.toLowerCase().includes(name.toLowerCase()));const type=matches.length===1?matches[0][0]:'custom';let title=matches.length===1?matches[0][1]:'';if(type==='weapon'){const line=clean.split('\n').find(x=>/exclusive weapon battle pass/i.test(x));if(line)title=line.trim();}return {type,title,start:dates.length===2?dates[0]:'',end:dates.length===2?dates[1]:'',warning:dates.length!==2?'Exact date range not identified. Use the event-detail popup and review dates.':matches.length!==1?'Select the event type. Multiple event names or an unknown event were detected.':'Review the recognized name and date range before saving.'};}
export function shopCard(item,{edit=false}={}){const p=item.payload||{},start=shopValue(item.startsAt),end=shopValue(item.endsAt),now=Date.now(),state=item.status==='archived'?'Archived':item.status==='draft'?'Draft':+new Date(item.endsAt)<now?'Ended':+new Date(item.startsAt)>now?'Upcoming':'Open';return `<article class="shop-card">${shopIcon(p.shopIcon||p.shopType)}<div><span class="shop-state">${esc(state)}</span><h3>${esc(item.title)}</h3><p>${esc(item.body)}</p><small>Server time · ${esc(start.replace('T',' '))} → ${esc(end.replace('T',' '))}</small><small>Your time · ${esc(new Date(item.startsAt).toLocaleString())} → ${esc(new Date(item.endsAt).toLocaleString())}</small>${edit?`<small>Added by ${esc(item.createdBy||'Leadership')}</small><button data-shop-edit="${esc(item.id)}">Edit event</button>`:''}</div></article>`;}
// Work in server calendar days. Shop event end times are inclusive.
export function shopTimeline(items,date,lang=globalThis.document?.documentElement.lang||'en'){
 const dayMs=86400000;
 const anchor=new Date(date+'T00:00:00Z');
 const sunday=+anchor-anchor.getUTCDay()*dayMs;
 const days=Array.from({length:7},(_,i)=>new Date(sunday+i*dayMs));
 const today=shopDate().toISOString().slice(0,10);
 const iso=d=>d.toISOString().slice(0,10);
 const calendar=options=>new Intl.DateTimeFormat(lang,{timeZone:'UTC',...options});
 const label=calendar({weekday:'short',month:'short',day:'numeric'});
 const weekday=calendar({weekday:'short'}),number=calendar({day:'numeric'});
 const range=calendar({day:'numeric',month:'short'});
 const week=calendar({day:'numeric',month:'long',year:'numeric'}).formatRange(days[0],days[6]);
 const duration=new Intl.NumberFormat(lang,{style:'unit',unit:'day',unitDisplay:'short'});
 const heads=days.map(day=>`<time datetime="${iso(day)}" aria-label="${esc(label.format(day))}"${iso(day)===today?' aria-current="date"':''}><span>${esc(weekday.format(day))}</span><b>${number.format(day)}</b></time>`).join('');
 const grid=days.map((d,i)=>`<i style="grid-column:${i+1}"${iso(d)===today?' class="shop-today"':''}></i>`).join('');
 const rows=[];
 for(const item of items){
  if(!item.startsAt||!item.endsAt||!Number.isFinite(Date.parse(item.startsAt))||!(Date.parse(item.endsAt)>=Date.parse(item.startsAt)))continue;
  const start=shopValue(item.startsAt),end=shopValue(item.endsAt);
  const first=(Date.parse(start.slice(0,10)+'T00:00:00Z')-sunday)/dayMs;
  const last=(Date.parse(end.slice(0,10)+'T00:00:00Z')-sunday)/dayMs;
  if(last<0||first>6)continue;
  const from=Math.max(first,0),span=Math.min(6,last)-from+1;
  const type=item.payload?.shopIcon||item.payload?.shopType;
  const tone=type==='market'?'amber':type==='overlord'?'teal':type==='energy'?'violet':'blue';
  const dates=range.formatRange(sunday+first*dayMs,sunday+last*dayMs);
  const times=start.replace('T',' ')+' → '+end.replace('T',' ');
  const length=duration.format(last-first+1);
  rows.push(`<div class="shop-line">
   <div class="shop-offer">${dealIcon(item)||shopIcon(type)}<div><strong>${esc(item.title)}</strong><small>${esc(dates)} · ${esc(length)}</small></div></div>
   <div class="shop-track" aria-hidden="true">${grid}
    <span class="shop-bar shop-${esc(tone)}${first<0?' shop-before':''}${last>6?' shop-after':''}" style="grid-column:${from+1} / span ${span}" title="${esc(times)}">${span>2?esc(length):''}</span>
   </div>
  </div>`);
 }
 return `<div class="shop-week">
  <div class="shop-head"><div class="shop-dates"><small><span>Server time</span> · UTC−2</small><strong>${esc(week)}</strong></div><div class="shop-days">${heads}</div></div>
  ${rows.join('')||'<p class="shop-blank">No shop events</p>'}
 </div>`;
}

const plannerStyles=`
.shop-heading{flex-flow:row wrap;align-items:center}
.shop-heading>div:first-child{flex:1 1 350px}
.shop-heading small{font-weight:750;font-size:11px;letter-spacing:.1em;color:var(--portal-muted)}
.shop-heading h1{color:var(--portal-accent)}
.shop-heading p,#shop-status{font-size:14px;line-height:1.45;margin:0;color:var(--portal-muted)}
.shop-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.shop-toolbar{padding-top:18px;border-block-start:1px solid var(--portal-border)}
.shop-toolbar label{font-size:13px;font-weight:600;color:var(--portal-muted);min-width:0}
.shop-toolbar .shop-query{flex:1 1 175px;min-width:0}
.shop-toolbar :is(input,select),.shop-toolbar button,.shop-actions button{font:inherit;font-size:14px;min-width:0;max-width:100%;min-height:44px}
.shop-toolbar label :is(input,select){font-weight:400;color:var(--portal-text)}
.shop-toolbar .shop-steps{margin-inline-start:auto}
.shop-toolbar #shop-prev,.shop-toolbar #shop-next{width:44px;padding:0;font-size:18px}
[dir=rtl] .shop-steps :is(#shop-prev,#shop-next){transform:scaleX(-1)}
:is(.shop-toolbar,.shop-actions) button:hover{border-color:var(--portal-accent)}
#shop-list .shop-card{gap:14px;padding-block:18px}
#shop-list .shop-card .shop-icon{max-width:68px}
#shop-list .shop-card>div{min-width:0;overflow-wrap:anywhere}
#shop-list .shop-card h3{font-size:17px}
@media(max-width:760px){
 .shop-heading{gap:12px;margin-bottom:14px}
 .shop-heading>div:first-child{flex-basis:100%}
 .shop-toolbar>label,.shop-toolbar .shop-steps{flex:1 1 100%}
 .shop-toolbar .shop-steps label{flex:1}
 .shop-toolbar .shop-steps #shop-now{flex-basis:100%}
 .shop-toolbar .shop-steps label input{width:100%}
 .shop-heading .shop-actions{width:100%}
 .shop-heading .shop-actions button{flex:auto}
}

.shop-week{
 --paper:var(--portal-surface,#fffdf7);--ink:var(--portal-text,#332f27);--soft:var(--portal-muted,#586356);
 --rule:var(--portal-border,#d3d6c6);--focus:var(--portal-accent,#07565b);--label:minmax(240px,29%);
 container:shop/inline-size;overflow:hidden;border:1px solid var(--rule);border-radius:16px;
 background:var(--paper);color:var(--ink);font-variant-numeric:tabular-nums;line-height:1.25;margin-block:16px 24px;
}
.shop-week :is(.shop-head,.shop-line){display:grid;grid-template-columns:var(--label) minmax(0,1fr)}
.shop-head{background:color-mix(in srgb,var(--focus) 5%,var(--paper))}
.shop-dates,.shop-offer{display:flex;min-width:0;align-items:center;gap:12px;padding:16px 18px}
.shop-dates{flex-direction:column;align-items:flex-start;justify-content:center;gap:5px}
.shop-week .shop-dates strong{color:var(--focus);font-size:18px;font-weight:750}
.shop-week .shop-dates small,.shop-days time span{font-weight:700;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--soft)}
.shop-days,.shop-track{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}
.shop-days time,.shop-track i{border-inline-start:1px solid color-mix(in srgb,var(--rule) 70%,transparent)}
.shop-days time{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:78px}
.shop-days time b{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;font-size:18px}
.shop-days time[aria-current],.shop-today{background:color-mix(in srgb,var(--focus) 7%,transparent)}
.shop-days time[aria-current] b{background:var(--focus);color:var(--portal-on-primary,#fffdf7)}
.shop-days time[aria-current] span{color:var(--focus)}
.shop-line,.shop-week .shop-blank{border-block-start:1px solid var(--rule)}
.shop-week .shop-blank{margin:0;padding:28px;text-align:center;color:var(--soft)}
.shop-line:hover{background:color-mix(in srgb,var(--focus) 3%,transparent)}
.shop-week .shop-offer .shop-icon{width:44px;height:44px;flex:0 0 44px;object-fit:contain;color:var(--focus)}
.shop-offer div{min-width:0;overflow-wrap:anywhere}
.shop-week .shop-offer strong{font-size:15px;font-weight:700;color:var(--ink)}
.shop-week .shop-offer small{display:block;font-size:13px;color:var(--soft);margin-top:4px}
.shop-track i,.shop-bar{grid-row:1}
.shop-track{position:relative;isolation:isolate}
.shop-bar{
 --tone:var(--focus);grid-row:1;align-self:center;position:relative;z-index:1;min-width:0;
 display:flex;align-items:center;justify-content:center;margin-inline:5px;min-height:32px;
 background:color-mix(in srgb,var(--tone) 15%,var(--paper));color:var(--tone);
 border:1px solid color-mix(in srgb,var(--tone) 36%,var(--paper));border-radius:8px;
 border-inline-start:4px solid var(--tone);font-size:13px;font-weight:700;overflow-wrap:anywhere;
}
.shop-bar.shop-amber{--tone:var(--portal-warning,#805711)}
.shop-bar.shop-violet{--tone:var(--portal-purple,#683e8d)}
.shop-bar.shop-blue{--tone:color-mix(in srgb,var(--portal-comet,#2485f5) 55%,var(--ink))}
.shop-bar.shop-before{margin-inline-start:0;border-inline-start:0;border-start-start-radius:0;border-end-start-radius:0}
.shop-bar.shop-after{margin-inline-end:0;border-inline-end:0;border-start-end-radius:0;border-end-end-radius:0}
.shop-before::before,.shop-after::after{content:"";position:absolute;width:6px;height:6px;border-block-start:2px solid;border-inline-start:2px solid}
.shop-before::before{inset-inline-start:7px;transform:rotate(-45deg)}
.shop-after::after{inset-inline-end:7px;transform:rotate(135deg)}
[dir=rtl] .shop-before::before{transform:rotate(45deg)}
[dir=rtl] .shop-after::after{transform:rotate(-135deg)}
@container shop (max-width:650px){
 .shop-week :is(.shop-head,.shop-line){grid-template-columns:minmax(0,1fr)}
 .shop-dates{padding:13px 14px 8px;gap:3px}
 .shop-days time{min-height:57px;gap:3px}
 .shop-days time span{font-size:10px;letter-spacing:0;max-width:100%;overflow-wrap:anywhere}
 .shop-days time b{width:26px;height:26px;font-size:15px}
 .shop-offer{padding:11px 14px 5px;gap:9px}
 .shop-week .shop-offer .shop-icon{width:34px;height:34px;flex-basis:34px}
 .shop-offer small{margin-top:2px}
 .shop-track{min-height:40px}
 .shop-bar{min-height:24px;margin-inline:3px;font-size:12px;border-radius:6px}
 .shop-days time:first-child,.shop-track i:first-child{border:0}
}
`;
export const shopStyles=plannerStyles+`.shop-icon.shop-illustration{object-fit:contain}.shop-card>.shop-illustration{width:clamp(68px,8vw,108px);height:auto;aspect-ratio:1;align-self:flex-start}.shop-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:20px 0;align-items:flex-end}.shop-toolbar .shop-steps{display:flex;align-items:flex-end;gap:5px;flex-wrap:wrap}.shop-toolbar .shop-steps button{min-height:43px}.shop-toolbar label{display:grid;gap:5px}.shop-icon{width:42px;height:42px;flex-shrink:0;color:var(--portal-accent,#4ed7d0)}.shop-card{display:flex;gap:20px;padding:24px 0;border-bottom:1px solid var(--portal-border,#294451)}.shop-card h3{margin:5px 0 10px;color:var(--portal-accent,#f1f7fa)}.shop-card p{margin:5px 0 12px}.shop-card small{display:block;color:var(--portal-text,#a8becb);margin:6px 0}.shop-state{color:var(--portal-accent,#79ddd2);text-transform:uppercase;font-size:11px;letter-spacing:.12em}.shop-editor{background:var(--portal-surface,#0b2230);color:var(--portal-accent,#e8f4fa);border:1px solid var(--portal-border,#315160);border-radius:20px;width:min(880px,95vw);max-height:90vh;padding:24px;overflow:auto}.shop-editor::backdrop{background:var(--portal-backdrop,#000a)}.shop-editor header{display:flex;justify-content:space-between;align-items:center}.shop-editor form{display:grid;grid-template-columns:1fr 1fr;gap:18px}.shop-editor label{display:grid;gap:8px}.shop-editor input,.shop-editor select,.shop-editor textarea,.shop-toolbar input,.shop-toolbar select{background:var(--portal-input,#102f3e);color:var(--portal-accent,#e8f4fa);border:1px solid var(--portal-border,#3a6070);border-radius:9px;padding:11px;color-scheme:var(--portal-scheme,dark)}.shop-editor .shop-wide{grid-column:1/-1}.shop-editor textarea{min-height:85px}.shop-editor footer{display:flex;gap:10px;justify-content:flex-end}.shop-editor button,.shop-toolbar button,.shop-actions button,.shop-card button{padding:10px 15px;border-radius:9px;border:1px solid var(--portal-border,#3a6070);background:var(--portal-surface,#123a47);color:var(--portal-accent,#e5f8fb);cursor:pointer}.shop-primary{background:var(--portal-primary,#00c9d4)!important;color:var(--portal-on-primary,#05212c)!important;font-weight:700}.shop-editor img{max-height:300px;max-width:100%;object-fit:contain}.shop-editor [hidden]{display:none!important}.shop-preview{display:flex;gap:14px;align-items:center}.shop-feedback{color:var(--portal-warning,#e8c978)}.shop-icon-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:20px}.shop-icon-grid div{padding:22px;background:var(--portal-surface,#102c3a);border-radius:12px;text-align:center}.shop-icon-grid svg{display:block;margin:0 auto 16px;width:48px;height:48px}@media(max-width:600px){.shop-editor form{grid-template-columns:1fr}.shop-card{gap:12px}}`;
export function ensureShopStyles(){if(document.getElementById('shop-styles'))return;const style=document.createElement('style');style.id='shop-styles';style.textContent=shopStyles;document.head.append(style);}
