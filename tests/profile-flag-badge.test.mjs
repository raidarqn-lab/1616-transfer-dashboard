import test from 'node:test';
import assert from 'node:assert/strict';
import {profileFlagBadge,refreshProfileFlagLabels} from '../profile-flag-badge.mjs';
import {rosterIdentity} from '../roster-photo.mjs';
function documentStub(){
 const doc={documentElement:{lang:'en'},defaultView:{NovaHubI18n:{t:text=>text}},createElement(tag){return new Element(tag,doc);}};
 class Element{
  constructor(tag,ownerDocument){this.tag=tag;this.ownerDocument=ownerDocument;this.children=[];this.attrs={};this.className='';}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}removeAttribute(k){delete this.attrs[k];}
  append(...children){for(const child of children){this.children.push(child);child.parentElement=this;}}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this);this.parentElement=null;}
  matches(selector){return selector.startsWith('.')?this.className.split(' ').includes(selector.slice(1)):selector==='[data-profile-flag]'&&this.getAttribute('data-profile-flag')!==null;}
  querySelectorAll(selector){return this.children.flatMap(child=>[...(child.matches(selector)?[child]:[]),...child.querySelectorAll(selector)]);}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  closest(selector){for(let node=this;node;node=node.parentElement)if(node.matches(selector))return node;return null;}
 }
 return doc;
}
test('recognized flags use bundled SVGs and one accessible localized label',()=>{
 const doc=documentStub(),badge=profileFlagBadge('US',{document:doc,locale:'fr'});
 assert.equal(badge.getAttribute('translate'),'no');assert.equal(badge.getAttribute('role'),'img');
 assert.equal(badge.getAttribute('aria-label'),'Profile flag: États-Unis');assert.equal(badge.title,badge.getAttribute('aria-label'));
 const image=badge.children[0].children[0];assert.match(image.src,/\/assets\/profile-flags\/us\.svg$/);assert.equal(image.alt,'');assert.equal(image.loading,'lazy');assert.equal(image.width,24);assert.equal(image.height,18);assert.equal(badge.children[0].getAttribute('aria-hidden'),'true');
});
test('unknown, ambiguous and arbitrary asset values produce no misleading badge',()=>{
 const doc=documentStub();for(const value of ['',null,'UN','UKL','BTN','BIH','KGZ','GBUS','YK','NIR','<img src=x>'])assert.equal(profileFlagBadge(value,{document:doc}),null);
 for(const path of ['https://evil.test/flags/us.svg','./assets/profile-flags/../private.svg','javascript:alert(1)'])assert.equal(profileFlagBadge('US',{document:doc,assetFor:()=>path}),null);
 assert.equal(profileFlagBadge('ENG',{document:doc}).title,'Profile flag: England');
});
test('directory flag is opt-in, changes language without translating names and disappears cleanly on image failure',()=>{
 const doc=documentStub(),player={name:'England',profileFlag:'GB'},plain=rosterIdentity(player,{document:doc});assert.equal(plain.querySelector('.profile-flag-badge'),null);
 const suppliedBadge=profileFlagBadge(player.profileFlag,{document:doc});
 const identity=rosterIdentity(player,{document:doc,flagBadge:suppliedBadge,protectName:true,onOpen:()=>{}}),badge=identity.querySelector('.profile-flag-badge');
 assert.equal(badge,suppliedBadge);assert.equal(identity.children[1].getAttribute('translate'),'no');assert.equal(plain.children[1].getAttribute('translate'),null);
 assert.equal(identity.getAttribute('aria-description'),'Profile flag: United Kingdom');
 doc.defaultView.NovaHubI18n.t=()=> 'Drapeau du profil';refreshProfileFlagLabels(identity,'fr');
 assert.equal(badge.getAttribute('aria-label'),'Drapeau du profil: Royaume-Uni');assert.equal(identity.getAttribute('aria-description'),badge.getAttribute('aria-label'));assert.equal(identity.children[1].textContent,'England');
 badge.children[0].children[0].onerror();assert.equal(identity.querySelector('.profile-flag-badge'),null);assert.equal(identity.getAttribute('aria-description'),null);
});
