import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfileFlagSelect,refreshProfileFlagSelects,createDirectorySortSelect} from '../profile-flag-controls.mjs';
import {profileFlagBadge,refreshProfileFlagLabels} from '../profile-flag-badge.mjs';
import {memberIdentity} from '../alliance-members.mjs';
import {directoryRequest,readPreferences,playerViewKey} from '../hub-directory-data.mjs';
function documentStub(){
 const doc={documentElement:{lang:'en'},defaultView:{NovaHubI18n:{t:text=>text}},createElement:tag=>new Element(tag)};
 class Element{
  constructor(tag){this.tag=tag;this.ownerDocument=doc;this.children=[];this.attrs={};this.className='';this._value='';}
  setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}removeAttribute(k){delete this.attrs[k];}
  set value(value){this._value=this.tag==='select'&&!this.children.some(c=>c.value===value)?'':String(value);}get value(){return this._value;}
  append(...children){for(const child of children){this.children.push(child);child.parentElement=this;}}
  replaceChildren(...children){this.children=[];this.append(...children);}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this);this.parentElement=null;}
  matches(selector){return selector.startsWith('.')?this.className.split(' ').includes(selector.slice(1)):this.getAttribute(selector.slice(1,-1))!==null;}
  querySelectorAll(selector){return this.children.flatMap(child=>[...(child.matches(selector)?[child]:[]),...child.querySelectorAll(selector)]);}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  closest(selector){for(let node=this;node;node=node.parentElement)if(node.matches(selector))return node;return null;}
 }
 return doc;
}
test('flag filters expose canonical choices, retain aliases on reopen, and keep unknown flags unselected',()=>{
 const doc=documentStub(),select=createProfileFlagSelect({value:'UK',document:doc});
 assert.equal(select.value,'GB');assert.equal(select.getAttribute('translate'),'no');
 const values=select.children.map(o=>o.value);assert.equal(new Set(values).size,values.length);
 assert.ok(values.includes('GB-ENG'));for(const value of ['UK','ENG','UN','NIR','UKL'])assert.ok(!values.includes(value));
 assert.equal(createProfileFlagSelect({value:'NIR',document:doc}).value,'');
 assert.equal(createProfileFlagSelect({value:'<script>',document:doc}).value,'');
});
test('flag filter language changes retain selected codes and use localized region labels without translating code values',()=>{
 const doc=documentStub(),root=doc.createElement('div'),select=createProfileFlagSelect({value:'US',document:doc});root.append(select);
 doc.defaultView.NovaHubI18n.t=text=>({'Choose a flag':'Choisir un drapeau','Filter value':'Valeur du filtre','England':'Angleterre'})[text]||text;
 refreshProfileFlagSelects(root,'fr');assert.equal(select.value,'US');assert.equal(select.getAttribute('aria-label'),'Valeur du filtre');
 assert.equal(select.children.find(o=>o.value==='US').textContent,'États-Unis (US)');assert.equal(select.children.find(o=>o.value==='GB-ENG').textContent,'Angleterre (GB-ENG)');
 refreshProfileFlagSelects(root,'en');assert.equal(select.value,'US');assert.equal(select.children.find(o=>o.value==='US').textContent,'United States (US)');
});
test('flag sort controls send whole-directory sort direction and leave NvSP rank and request semantics unchanged',()=>{
 const doc=documentStub(),prefs={sort:'profileFlag',direction:'desc',pageSize:50,hidden:[],filter:{mode:'all',children:[{field:'profileFlag',op:'eq',value:'GB'}]}};
 const select=createDirectorySortSelect(prefs,values=>Object.assign(prefs,values),{document:doc});assert.equal(select.value,'profileFlag:desc');
 let request=directoryRequest({prefs,query:'Nova',page:2});assert.equal(request.sort,'profileFlag');assert.equal(request.direction,'desc');assert.equal(request.page,2);assert.deepEqual(request.filter,prefs.filter);
 select.value='profileFlag:asc';select.onchange();request=directoryRequest({prefs});assert.equal(request.direction,'asc');
 select.value='name';select.onchange();request=directoryRequest({prefs});assert.equal(request.sort,'name');assert.equal(request.direction,undefined);
 prefs.sort='profileFlag';prefs.direction='desc';request=directoryRequest({prefs,rosterOnly:true});assert.equal(request.sort,'name');assert.equal(request.direction,undefined);assert.equal(request.filter,undefined);
});
test('saved flag sorts survive reload and invalid preferences fall back safely',t=>{
 const previous=globalThis.localStorage,user={uid:'fixture'};let saved;
 globalThis.localStorage={getItem:key=>{assert.equal(key,playerViewKey(user,'all-players'));return JSON.stringify(saved);}};t.after(()=>{if(previous===undefined)delete globalThis.localStorage;else globalThis.localStorage=previous;});
 saved={hidden:[],filter:{mode:'all',children:[]},sort:'profileFlag',direction:'desc',pageSize:100};assert.equal(readPreferences(user).direction,'desc');assert.equal(readPreferences(user).sort,'profileFlag');
 saved={...saved,sort:'invalid',direction:'invalid',pageSize:10000};const prefs=readPreferences(user);assert.equal(prefs.sort,'name');assert.equal(prefs.direction,'asc');assert.equal(prefs.pageSize,25);
});
test('Contacts rank sort sends numeric direction across pages without changing roster requests',()=>{
 const prefs={sort:'allianceRank',direction:'desc',pageSize:25,filter:{mode:'all',children:[{field:'allianceRank',op:'eq',value:'R4'}]}};
 const select=createDirectorySortSelect(prefs,values=>Object.assign(prefs,values),{document:documentStub()});
 assert.equal(select.value,'allianceRank:desc');
 assert.deepEqual(select.children.filter(o=>o.value.startsWith('allianceRank:')).map(o=>o.textContent),['Member Rank (R1–R5)','Member Rank (R5–R1)']);
 let request=directoryRequest({prefs,page:3});
 assert.equal(request.sort,'allianceRank');assert.equal(request.direction,'desc');assert.equal(request.page,3);assert.deepEqual(request.filter,prefs.filter);
 select.value='allianceRank:asc';select.onchange();request=directoryRequest({prefs});assert.equal(request.direction,'asc');
 request=directoryRequest({prefs,rosterOnly:true});assert.equal(request.sort,'name');assert.equal(request.direction,undefined);assert.equal(request.filter,undefined);
});
test('NvSP member flags remain opt-in and keep button descriptions correct after language changes or image failure',t=>{
 const doc=documentStub(),previous=globalThis.document;globalThis.document=doc;t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
 const plain=memberIdentity('England');assert.equal(plain.querySelector('.profile-flag-badge'),null);assert.equal(plain.querySelector('.member-identity-text').children[0].getAttribute('translate'),'no');
 const button=doc.createElement('button');button.className='member-profile-link';button.setAttribute('aria-label','Open England profile');const badge=profileFlagBadge('ENG',{document:doc});button.append(memberIdentity('England',{flagBadge:badge}));button.setAttribute('aria-description',badge.getAttribute('aria-label'));
 doc.defaultView.NovaHubI18n.t=text=>({'Profile flag':'Drapeau du profil','England':'Angleterre'})[text]||text;refreshProfileFlagLabels(button,'fr');assert.equal(button.getAttribute('aria-description'),'Drapeau du profil: Angleterre');assert.equal(button.querySelector('.member-identity-text').children[0].textContent,'England');
 badge.children[0].children[0].onerror();assert.equal(button.querySelector('.profile-flag-badge'),null);assert.equal(button.getAttribute('aria-description'),null);
});

test('roster flag selector offers All flags and unrecognized flags, preserving both through language changes',()=>{
 const doc=documentStub(),root=doc.createElement('div'),select=createProfileFlagSelect({value:'__unrecognized__',allLabel:'All flags',unknownLabel:'No recognized profile flag',ariaLabel:'Filter member profile flag',document:doc});root.append(select);
 assert.equal(select.value,'__unrecognized__');assert.equal(select.children[0].value,'');assert.equal(select.children[0].disabled,false);
 assert.equal(select.getAttribute('aria-label'),'Filter member profile flag');
 doc.defaultView.NovaHubI18n.t=text=>({'All flags':'Tous les drapeaux','No recognized profile flag':'Aucun drapeau reconnu','Filter member profile flag':'Filtrer le drapeau du membre'})[text]||text;
 refreshProfileFlagSelects(root,'fr');assert.equal(select.value,'__unrecognized__');assert.equal(select.children[0].textContent,'Tous les drapeaux');assert.equal(select.children[1].textContent,'Aucun drapeau reconnu');
 select.value='';refreshProfileFlagSelects(root,'en');assert.equal(select.value,'');
});
