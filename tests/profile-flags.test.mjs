import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {profileFlagInfo} from '../profile-flags.mjs';

test('known profile codes retain their explicit flags and regional aliases',()=>{
 for(const [raw,code] of [['us','US'],[' CA ','CA'],['UK','GB'],['ENG','GB-ENG'],['SCO','GB-SCT'],['WAL','GB-WLS'],['EU','EU'],['XK','XK']]){
  const info=profileFlagInfo(raw);assert.equal(info.code,code);assert.ok(info.label);assert.ok(info.emoji);
  assert.ok(info.assetUrl.endsWith('/assets/profile-flags/'+code.toLowerCase()+'.svg'));
 }
});

test('unknown, ambiguous, malformed and non-string flags stay blank',()=>{
 for(const raw of [undefined,null,'',' ','UN','ZZ','YK','UKL','BTN','BIH','KGZ','GBUS','NIR','../../us','US<script>','constructor','__proto__',12,{},['US'],'U'.repeat(33)])assert.equal(profileFlagInfo(raw),null,String(raw));
});

test('every bundled flag has a recognized local image without active or remote content',()=>{
 const folder=new URL('../assets/profile-flags/',import.meta.url),files=readdirSync(folder).filter(f=>f.endsWith('.svg'));
 assert.equal(files.length,254);
 for(const file of files){
  const info=profileFlagInfo(file.slice(0,-4));assert.ok(info,file);
  const svg=readFileSync(new URL(info.assetUrl),'utf8');assert.match(svg,/<svg\b/);
  assert.doesNotMatch(svg,/<(?:script|foreignObject)\b|\bon\w+\s*=|(?:href|src)\s*=\s*["'](?:https?:|data:|javascript:)/i,file);
 }
 assert.match(readFileSync(new URL('LICENSE',folder),'utf8'),/The MIT License/);
});
