import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {profileGenderMarker} from '../profile-gender.mjs';
import {HUB_LANGUAGES} from '../hub-i18n-core.mjs';

function stub(language='en',catalog={}){
 return {defaultView:{NovaHubI18n:{language,t:key=>catalog[key]||key}},
  createElement(tag){return {tag,attrs:{},setAttribute(k,v){this.attrs[k]=v;}};}};
}
test('profile marker never infers a selection from hidden, missing or malformed values',()=>{
 for(const profileGender of [3,undefined,null,-1,4,1.5,true,false,'0','1',{},[]]){
  assert.equal(profileGenderMarker({profileGender,gender:1,name:'Anna'},stub()),null);
 }
});
test('each visible selection has a text symbol and accessible label in every Hub language',()=>{
 for(const language of Object.keys(HUB_LANGUAGES)){
  const catalog=language==='en'?{}:JSON.parse(readFileSync(new URL('../locales/hub/'+language+'.json',import.meta.url),'utf8'));
  for(const [profileGender,symbol,key] of [[0,'?','Profile gender unspecified'],[1,'♂','Male in game profile'],[2,'♀','Female in game profile']]){
   const marker=profileGenderMarker({profileGender},stub(language,catalog));
   assert.equal(marker.tag,'span');
   assert.equal(marker.textContent,symbol);
   assert.equal(marker.attrs.role,'img');
   assert.equal(marker.attrs.translate,'no');
   assert.equal(marker.lang,language);
   assert.equal(marker.attrs['aria-label'],language==='en'?key:catalog[key]);
   assert.equal(marker.title,marker.attrs['aria-label']);
  }
 }
});
test('identity descriptions follow marker changes without losing flag or rank',async()=>{
 const {refreshIdentityDescription}=await import('../profile-gender.mjs');
 const entries={'.profile-gender-marker':'Male in game profile','.profile-flag-badge':'Profile flag: Canada','.vs-weekly-rank':'2nd'};
 const attrs={'aria-label':'Open Sky profile'};
 const identity={getAttribute:k=>attrs[k],setAttribute:(k,v)=>{attrs[k]=v;},removeAttribute:k=>{delete attrs[k];},querySelector:k=>entries[k]?{getAttribute:()=>entries[k]}:null};
 for(const key of Object.keys(entries)){
  refreshIdentityDescription(identity);
  assert.equal(attrs['aria-description'],Object.values(entries).join('. '));
  delete entries[key];
 }
 refreshIdentityDescription(identity);
 assert.deepEqual(attrs,{'aria-label':'Open Sky profile'});
});
