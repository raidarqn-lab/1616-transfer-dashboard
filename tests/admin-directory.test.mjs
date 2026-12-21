import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {memberRows,memberReport} from '../member-directory.mjs';
import {leaderGroups,accessReport} from '../leadership-access.mjs';
import {groups} from '../portal-reminders.mjs';
import {HUB_LANGUAGES} from '../hub-i18n-core.mjs';

const roster=Object.freeze([
 {playerName:'Nova 10',id:'a',state:'active',username:'user_10',temporary:true,submittedAt:'2026-11-09T20:00:00Z'},
 {playerName:'Nova 2',id:'b',state:'disabled',username:'user_2',submittedAt:'2026-11-10T02:00:00+05:00'},
 {playerName:'Fern',state:'needs_setup',submittedAt:null},
 {playerName:'Jade',state:'active',id:'c',submittedAt:'unknown'}
]);

test('member search normalizes names, supports @username and always sorts missing dates last',()=>{
 const names=(sort,term='',filter='all')=>memberRows(roster,filter,term,sort,'en').map(a=>a.playerName);
 assert.deepEqual(names('recent'),['Nova 2','Nova 10','Fern','Jade']);
 assert.deepEqual(names('oldest'),['Nova 10','Nova 2','Fern','Jade']);
 assert.deepEqual(names('name',' ＮＯＶＡ '),['Nova 2','Nova 10']);
 assert.deepEqual(names('login','@USER_2','disabled'),['Nova 2']);
 assert.deepEqual(names('name','','pending'),['Fern','Jade']);
 assert.deepEqual(names('name','','needs'),['Fern']);
 assert.deepEqual(names('name','','temporary'),['Nova 10']);
 assert.deepEqual(memberRows([{id:'e',state:'disabled',temporary:true}],'temporary','','name','en'),[]);
 assert.deepEqual(names('name','Jade','submitted'),[]);
});

test('member report counts overlapping categories across results without exposing credentials or names',()=>{
 const report=memberReport(roster);
 assert.equal(report.total,4);
 assert.deepEqual(Object.fromEntries(report.metrics),{
  Active:2,'Needs Login':1,Disabled:1,'Temporary password':1,Submitted:2,'Awaiting Details':2
 });
 assert.doesNotMatch(JSON.stringify(report),/Nova|user_|Jade|2026/);
 const inconsistent=[{state:'disabled'},{id:'x',state:'needs_setup'}];
 assert.deepEqual(memberRows(inconsistent,'needs','','name','en'),[]);
 assert.deepEqual(memberRows(inconsistent,'disabled','','name','en'),[]);
});

test('leadership reports respect filtered login grants, count linked people once and keep identical names separate',()=>{
 const shared={displayName:'Twin',role:'r4',rosterRank:'R4',alliances:['NvSP'],rosterAlliance:'NvSP',status:'active'};
 const staff=[
  {...shared,email:'one@example.invalid',playerKey:'p1',events:true,leadershipAdmin:true},
  {...shared,email:'two@example.invalid',playerKey:'p1',events:true,transferAccess:true},
  {...shared,email:'three@example.invalid',playerKey:'p1',status:'revoked',announcements:true},
  {...shared,email:'four@example.invalid',playerKey:'p2',rosterRank:'R2'},
  {...shared,email:'five@example.invalid',status:'revoked',transferAccess:true}
 ];
 const report=(filter,owner=true)=>accessReport(leaderGroups(staff,filter,'twin'),owner,filter);
 const active=report('active');
 assert.equal(active.total,3);
 assert.deepEqual(Object.fromEntries(active.metrics),{
  'Alliance Hub':2,'Transfer Portal':2,Admin:1,Review:1,'Score Reviews':0,Events:1,Announcements:0
 });
 assert.doesNotMatch(JSON.stringify(report('active',false)),/Admin|Twin|example|p1/);
 assert.equal(report('review').total,1);
 assert.equal(report('revoked').total,1);
 assert.ok(report('revoked').metrics.every(([,n])=>n===0));
 assert.equal(Object.fromEntries(report('transfer').metrics).Admin,0);
});

test('all reminder rule names, explanations and headings have localized copy',()=>{
 for(const lang of Object.keys(HUB_LANGUAGES).filter(code=>code!=='en')){
  const dictionary=JSON.parse(readFileSync(new URL('../locales/hub/'+lang+'.json',import.meta.url),'utf8'));
  for(const [heading,rules] of groups){
   for(const key of [heading,...rules.flatMap(([,title,description])=>[title,description])])
    assert.ok(dictionary[key]?.trim(),lang+' '+key);
  }
 }
});
