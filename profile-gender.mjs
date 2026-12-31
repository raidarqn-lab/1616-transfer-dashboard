// Only use the explicit profile selection. Hidden, absent and unrecognised values stay blank.
const labels=['Profile gender unspecified','Male in game profile','Female in game profile'];
const symbols=['?','♂','♀'];
function paint(marker,code,doc){
 const hub=doc.defaultView?.NovaHubI18n||globalThis.NovaHubI18n;
 const label=hub?.t?.(labels[code])||labels[code];
 marker.title=label;
 marker.lang=hub?.language||doc.documentElement?.lang||'en';
 marker.setAttribute('aria-label',label);
}
export function profileGenderMarker(player,doc=document){
 const code=player?.profileGender;
 if(![0,1,2].includes(code))return null;
 const marker=doc.createElement('span');
 marker.className='profile-gender-marker';
 marker.setAttribute('role','img');
 marker.setAttribute('translate','no');
 marker.setAttribute('data-profile-gender',String(code));
 marker.textContent=symbols[code];
 paint(marker,code,doc);
 if(player.key)marker.novaProfileKey=player.key;
 return marker;
}
export function refreshIdentityDescription(identity){
 if(!identity?.getAttribute('aria-label'))return;
 const description=['.profile-gender-marker','.profile-flag-badge','.vs-weekly-rank']
  .map(selector=>identity.querySelector(selector)?.getAttribute('aria-label')).filter(Boolean).join('. ');
 if(description)identity.setAttribute('aria-description',description);
 else identity.removeAttribute('aria-description');
}
// Only touch mounted identities for this directory key. No cache survives sign-out.
export function reconcileProfileGender(player,doc=document){
 if(!player.key)return;
 for(const old of doc.querySelectorAll('.profile-gender-marker')){
  if(old.novaProfileKey!==player.key)continue;
  const identity=old.closest('.roster-identity,.member-profile-link');
  const next=profileGenderMarker(player,doc);
  if(next)old.replaceWith(next);else old.remove();
  refreshIdentityDescription(identity);
 }
}
globalThis.addEventListener?.('nova-language-change',()=>{
 for(const marker of document.querySelectorAll('.profile-gender-marker[data-profile-gender]')){
  paint(marker,Number(marker.getAttribute('data-profile-gender')),document);
  refreshIdentityDescription(marker.closest('.roster-identity')||marker.closest('.member-profile-link'));
 }
});
