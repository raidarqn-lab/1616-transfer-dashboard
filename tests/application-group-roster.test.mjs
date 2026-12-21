import test from 'node:test';
import assert from 'node:assert/strict';
import {applicationGroupRows,applicationGroupTable,groupMemberStat,submittedGroupCount,
 indexGroupMentions,applicationContext,applicationSubmission,applicationCandidates} from '../application-group-roster.js';
const parent={id:1,group:'MANTEP',server:'1607'};
test('Submitted names resolve current names and historical aliases within the group',()=>{
 const p={id:2,name:'STARS JAA',aliases:['STARS AJA'],group:'MANTEP',server:'1607',hqLevel:34,profession:100,kills:12345678};
 const rows=applicationGroupRows([{name:'STARS AJA',server:'1607'}],parent,[p],true);
 assert.equal(rows[0].player,p);
 const html=applicationGroupTable(rows);assert.match(html,/data-group-player="2"/);assert.match(html,/12,345,678/);assert.match(html,/Current name:/);assert.match(html,/>34</);assert.match(html,/>100</);
});
test('Missing, ambiguous, deleted, other-group and other-server names are not guessed',()=>{
 const p={id:2,name:'Same',group:'MANTEP',server:'1607'};
 for(const candidates of [[{...p,group:'Other'}],[{...p,server:'1608'}],[{...p,deleted:true}],[{...p,mergedInto:3}],[p,{...p,id:3}]]){
  const rows=applicationGroupRows([{name:'Same'}],parent,candidates,true);assert.equal(rows[0].player,null);assert.doesNotMatch(applicationGroupTable(rows),/data-group-player=/);
 }
 assert.equal(applicationGroupRows([{name:'Sam'}],parent,[p],true)[0].player,null);
});
test('Linked rosters use the stored ID and unknown stats remain distinct from zero',()=>{
 const p={id:2,name:'Changed',kills:0};const rows=applicationGroupRows([{id:2,name:'Old'}],parent,[p],false);
 assert.equal(rows[0].player,p);assert.equal(groupMemberStat(0),'0');for(const v of [null,undefined,'','Unknown',-1])assert.equal(groupMemberStat(v),'—');
});
test('Player names and IDs are escaped in the profile link',()=>{
 const html=applicationGroupTable([{member:{name:'<img src=x>'},player:{id:'" onclick="bad',name:'<script>'}}]);
 assert.doesNotMatch(html,/<img|<script| onclick="bad/);assert.match(html,/&lt;img/);
});

const listing=(member,props={})=>({id:10,name:'Iron Oak',group:'Night Train',server:'1601',
 rawApplication:{applicationId:'one',transferWithGroup:'yes',transferGroupName:'Night Train',groupMembers:[member]},...props});
const applicant={id:22,name:'Sunset Rider',group:'Dust Devils',server:'1602',rawApplication:{applicationId:'later',directoryMatch:'928475692',username:'Sunset Rider',currentServer:'1602',discordHandle:'rider'}};
test('An independent application is flagged across groups, name changes and deferred contacts',()=>{
 const member={name:'Red Moon',server:'1601',directoryMatch:'928475692'};
 const lead=listing(member),contact={id:2,general:true,name:'Red Moon',server:'1601',sourceUid:'928475692'};
 for(const players of [[lead,applicant],[lead,contact,applicant]]){
  const before=structuredClone(players),forPlayer=indexGroupMentions(players);
  assert.deepEqual(forPlayer(applicant).map(x=>[x.source.id,x.basis]),[[10,'directory']]);
  assert.equal(forPlayer(lead).length,0);
  assert.equal(forPlayer(contact).length,0);
  const rows=applicationGroupRows([member],lead,players,true);
  assert.equal(rows[0].player,applicant);
  assert.match(applicationGroupTable(rows),/Review match/);
  assert.deepEqual(players,before);
 }
});
test('Manual evidence respects punctuation, server, aliases, missing servers and conflicting identities',()=>{
 const p={...applicant,aliases:['R. Fox'],previousGameNames:[{name:'R★Fox'}]};
 for(const [member,basis] of [
  [{name:'R. FOX',server:'1602'},'server'],[{name:'R★fox'},'name'],[{name:'sunset rider',server:'1601'},null],
  [{name:'R Fox',server:'1602'},null],[{name:'R. Fox',server:'1602',directoryMatch:'99999'},null],
  [{name:'  '},null],[{name:'sunset'},null]
 ]){
  const source=listing(member);
  assert.equal(indexGroupMentions([p,source])(p)[0]?.basis??null,basis);
  assert.equal(applicationGroupRows([member],source,[p],true)[0].player,basis==='server'?p:null);
 }
});
test('Changes, linked records and multiple submissions avoid stale, duplicated or self references',()=>{
 const lead=listing({name:'Sunset Rider',server:'1602'});
 const other=listing({name:'Sunset Rider',directoryMatch:'928475692'}).rawApplication;
 const current={...lead.rawApplication,groupMembers:[]};
 const multi={...lead,rawApplication:current,rawApplications:[lead.rawApplication,{...other,applicationId:'another'},current]};
 assert.equal(indexGroupMentions([multi,applicant])(applicant).length,1);
 for(const stale of [{...lead,deleted:true},{...lead,mergedInto:22},{...lead,id:22},{...lead,rawApplication:current,rawApplications:[lead.rawApplication]}, {...lead,rawApplication:{...other,transferWithGroup:'no'}}]){
  assert.deepEqual(indexGroupMentions([stale,applicant])(applicant),[]);
 }
 const linked={...applicant,sourceUid:'00001'};
 assert.deepEqual(indexGroupMentions([multi,linked])(linked),[]);
});
test('Repeated directory claims never select an arbitrary record',()=>{
 const m={name:'Old',directoryMatch:'928475692'},lead=listing(m);
 const second={...applicant,id:3};
 assert.equal(applicationGroupRows([m],lead,[applicant,second],true)[0].matchState,'ambiguous');
 assert.ok(indexGroupMentions([lead,applicant,second])(second).length);
});
test('Review prioritizes the directory match and never chooses a conflicting exact name',()=>{
 const contact={id:3,sourceUid:'928475692',name:'Other'},similar={id:4,sourceUid:'00001',name:applicant.name};
 const fallback=()=>[{p:similar}];
 assert.deepEqual(applicationCandidates(applicant,[applicant,similar,contact,{...contact,deleted:true}],fallback).map(x=>x.p),[contact]);
 assert.deepEqual(applicationCandidates({...applicant,rawApplication:{}},[similar],fallback).map(x=>x.p),[similar]);
});
test('Only escaped recruiter-facing details appear, with internal match metadata omitted',()=>{
 const m={name:'Mallory',server:'1601',directoryMatch:'928475692'};
 const lead=listing(m,{name:'<img onerror="event">',id:'1" onclick="bad'});
 const p={...applicant,rawApplication:{...applicant.rawApplication,groupMembers:[m],discordHandle:'<script>evil</script>'}};
 const html=applicationContext(p,indexGroupMentions([lead,p])(p));
 assert.match(html,/data-group-source=/);assert.match(html,/&lt;img/);assert.match(html,/&lt;script/);
 assert.doesNotMatch(html,/928475692|<img|<script| onclick="bad/);
 const raw=applicationSubmission(p.rawApplication);
 assert.doesNotMatch(JSON.stringify(raw),/directoryMatch|928475692/);
 assert.equal(raw.groupMembers[0].name,'Mallory');assert.equal(p.rawApplication.groupMembers[0].directoryMatch,'928475692');
});

test('Partial group counts distinguish omitted totals from a known count',()=>{
 const group={transferWithGroup:'yes',expectedAdditionalPlayers:'5'};
 assert.match(submittedGroupCount(group,3),/3 \/ 5/);
 assert.match(submittedGroupCount(group,0),/0 \/ 5/);
 for(const total of ['',null,'2','-1','5<img>'])assert.equal(submittedGroupCount({...group,expectedAdditionalPlayers:total},3),'');
 assert.equal(submittedGroupCount({...group,transferWithGroup:'no'},3),'');
});
test('The resident directory is read once for the entire submitted group',()=>{
 let reads=0;
 const directory=Array.from({length:200},(_,id)=>({id:100+id,get sourceUid(){reads++;return String(id+1);}}));
 const members=Array.from({length:40},(_,id)=>({name:'Player '+id,directoryMatch:String(id+1)}));
 const rows=applicationGroupRows(members,parent,directory,true);
 assert.deepEqual(rows.map(r=>r.player.id),members.map((_,i)=>i+100));
 assert.ok(reads<=directory.length+2*members.length);
});
test('legacy profile fields do not interrupt application review',()=>{
 const other={...applicant,aliases:{},previousGameNames:'unknown',rawApplications:{}};
 const source=listing({name:applicant.name,server:applicant.server});
 assert.equal(indexGroupMentions([source,other])(other).length,1);
});
