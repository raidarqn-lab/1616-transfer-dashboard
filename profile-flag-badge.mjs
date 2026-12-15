import {profileFlagInfo} from './profile-flags.mjs?v=2';

const language=doc=>doc?.documentElement?.lang||'en';
const translator=doc=>doc?.defaultView?.NovaHubI18n||globalThis.NovaHubI18n;
export function profileFlagRegionLabel(info,{locale='en',translate=value=>value}={}){
 let region=translate(info.label)||info.label;
 if(/^[A-Z]{2}$/.test(info.code))try{region=new Intl.DisplayNames([locale],{type:'region',fallback:'none'}).of(info.code)||region;}catch{}
 return region;
}
export function profileFlagLabel(info,options={}){
 return `${(options.translate||((value)=>value))('Profile flag')}: ${profileFlagRegionLabel(info,options)}`;
}
// Optional bundled assets must stay local; arbitrary profile values never become URLs.
const localAsset=value=>{
 if(typeof value!=='string')return '';
 try{const root=new URL('./assets/profile-flags/',import.meta.url),url=new URL(value,import.meta.url);
  if(url.origin===root.origin&&url.protocol===root.protocol&&url.pathname.startsWith(root.pathname)&&/^[a-z0-9-]+\.svg$/.test(url.pathname.slice(root.pathname.length))&&!url.search&&!url.hash&&!url.username&&!url.password)return url.href;
 }catch{}return '';
};
export function profileFlagBadge(value,{document:doc=globalThis.document,locale=language(doc),assetFor}={}){
 const info=profileFlagInfo(value);if(!info||!doc)return null;
 const asset=localAsset(assetFor?assetFor(info):info.assetUrl);if(!asset)return null;
 const badge=doc.createElement('span');badge.className='profile-flag-badge';
 badge.setAttribute('translate','no');badge.setAttribute('role','img');badge.setAttribute('data-profile-flag',info.code);
 const glyph=doc.createElement('span');glyph.className='profile-flag-glyph';glyph.setAttribute('aria-hidden','true');
 badge.append(glyph);
 const paint=lang=>{const label=profileFlagLabel(info,{locale:lang,translate:text=>translator(doc)?.t(text)||text});badge.title=label;badge.setAttribute('aria-label',label);badge.lang=lang;};
 paint(locale);
 const image=doc.createElement('img');image.alt='';image.width=24;image.height=18;image.loading='lazy';image.decoding='async';image.setAttribute('aria-hidden','true');
 image.onerror=()=>{const identity=(badge.closest?.('.roster-identity')||badge.closest?.('.member-profile-link'));badge.remove();if(identity?.getAttribute('aria-label')){const rank=identity.querySelector('.vs-weekly-rank')?.getAttribute('aria-label');if(rank)identity.setAttribute('aria-description',rank);else identity.removeAttribute('aria-description');}};
 image.src=asset;glyph.append(image);
 return badge;
}
export function refreshProfileFlagLabels(root=globalThis.document,locale=language(root?.ownerDocument||root)){
 const doc=root?.ownerDocument||root;if(!doc)return;
 const nodes=[...(root.matches?.('[data-profile-flag]')?[root]:[]),...(root.querySelectorAll?.('[data-profile-flag]')||[])];
 for(const badge of nodes){
  const info=profileFlagInfo(badge.getAttribute('data-profile-flag'));if(!info)continue;
  const label=profileFlagLabel(info,{locale,translate:text=>translator(doc)?.t(text)||text});badge.title=label;badge.setAttribute('aria-label',label);badge.lang=locale;
  const identity=(badge.closest?.('.roster-identity')||badge.closest?.('.member-profile-link'));
  if(identity?.getAttribute('aria-label'))identity.setAttribute('aria-description',[label,identity.querySelector('.vs-weekly-rank')?.getAttribute('aria-label')].filter(Boolean).join('. '));
 }
}
// One listener scans connected badges; removed table rows are never retained.
globalThis.addEventListener?.('nova-language-change',event=>refreshProfileFlagLabels(globalThis.document,event.detail?.language||language(globalThis.document)));
