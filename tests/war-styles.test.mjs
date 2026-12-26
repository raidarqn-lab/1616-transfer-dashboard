import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const css=read('war-logs.css'),theme=read('hub-theme.css');

function luminance(token){
 const rgb=theme.match(new RegExp('--portal-'+token+':#([0-9a-f]{6})','i'))[1];
 return rgb.match(/../g).reduce((sum,hex,i)=>{
  const v=parseInt(hex,16)/255;
  return sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 },0);
}

test('War heading outranks the shared Hub heading and inherits a contrasting mast colour',()=>{
 assert.match(css,/body\.hub-page \[data-section="war-logs"\] \.war-ledger \.war-mast > h1\{[^}]*color:inherit/);
 for(const [bg,fg] of [['primary','on-primary'],['midnight','ice']]){
  assert.ok(css.includes('background:var(--portal-'+bg+');color:var(--portal-'+fg+')'));
  assert.ok((luminance(fg)+.05)/(luminance(bg)+.05)>=4.5);
 }
});

test('War menus preserve touch targets and limit enhanced pickers to fine pointers',()=>{
 assert.match(css,/\.war-ledger label :is\(input,select\)\{\s*height:44px!important/);
 assert.match(css,/@media \(hover:hover\) and \(pointer:fine\)\{\s*body.hub-page .war-ledger select::picker/);
 for(const field of ['direction','hitKind','sort']) assert.ok(css.includes('.war-'+field+'{--war-icon:'));
});
