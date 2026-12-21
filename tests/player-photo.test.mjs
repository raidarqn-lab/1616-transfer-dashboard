import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {rosterPhotoUrl,playerImage,portraitPlaceholder} from '../roster-photo.mjs';
const source=readFileSync(new URL('../nova-bounty-review.js',import.meta.url),'utf8');
const photoCode=source.slice(source.indexOf('function setPlayerPhoto('),source.indexOf('\nfunction drawPlayerHR('));
for(const value of ['https://lastwar-cdn.akamaized.net/avatar/test.png','data:image/png;base64,YQ==']){
 test('profile photo does not depend on screenshot state: '+value.split(':')[0],()=>{
  const container={replaceChildren(image){this.image=image;}};
  let image;
  const document={createElement(){image=new EventTarget();return image;}};
  const context={rosterPhotoUrl,playerImage,portraitPlaceholder,document,container,value};
  runInNewContext(photoCode+';setPlayerPhoto(container,value,"52 B L U E");',context);
  if(value.startsWith('https:')){
   assert.equal(image,undefined);assert.match(container.innerHTML,/<svg/);return;
  }
  assert.equal(image.src,value);
  image.dispatchEvent(new Event('load'));
  assert.equal(container.image,image);
  assert.equal(image.loading,'eager');
 });
}
test('missing photo keeps a safe fallback',()=>{
 const container={};runInNewContext(photoCode+';setPlayerPhoto(container,null,"Player");',{rosterPhotoUrl,portraitPlaceholder,container});
 assert.equal(container.title,'No profile photo saved');
});
