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

test('profile War layout reserves action space and stacks both players on narrow panels',()=>{
 const scope='#directory-profile .player-body[data-section="war-logs"] .war-ledger';
 assert.ok(css.includes(scope));
 const profile=css.slice(css.indexOf(scope));
 assert.match(profile,/container-name:profile-war/);
 assert.match(profile,/\.war-finder input\{[^}]*padding-inline-end:46px!important/);
 assert.match(profile,/\.war-event \.war-player,[^{]+\{\s*margin:0;padding:0/);
 assert.match(profile,/\.war-event \.war-expand\{width:40px;height:40px/);
 assert.match(profile,/@container profile-war \(max-width:395px\)[\s\S]*"pair pair"/);
 assert.ok(read('nova-bounty-review.js').includes("body.dataset.section=key"));
});

test('Paired War roles share line positions and stack independently on phones',()=>{
 assert.match(css,/grid-row:1\/5;grid-template-rows:subgrid/);
 assert.match(css,/\.war-pair \.war-point\{grid-column:2;grid-row:4/);
 assert.match(css,/@container \(max-width:510px\)\{\s+\.war-pair\{grid-template-columns:minmax\(0,1fr\)/);
});
