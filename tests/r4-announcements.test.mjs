import test from 'node:test';
import assert from 'node:assert/strict';
import {selectAnnouncements,announcementRequest} from '../r4-announcements.mjs';
test('private feed separates archive and sorts pinned before newest updates',()=>{
 const posts=[{id:'old',createdAt:'2026-12-01',title:'Old pinned',pinned:true},{id:'new',createdAt:'2026-12-06',title:'New update'},{id:'arch',createdAt:'2026-12-07',title:'Archived',archived:true}];
 assert.deepEqual(selectAnnouncements(posts).map(p=>p.id),['old','new']);
 assert.deepEqual(selectAnnouncements(posts,{archived:true}).map(p=>p.id),['arch']);
 assert.deepEqual(selectAnnouncements(posts,{query:'UPDATE'}).map(p=>p.id),['new']);
 assert.deepEqual(posts.map(p=>p.id),['old','new','arch']);
});
test('new and edited announcements use only the private leadership route',()=>{
 const post={id:'request-id',revision:3};const values={title:' Plan ',body:' Team only ',priority:'important',pinned:true,audience:'all'};
 assert.deepEqual(announcementRequest(post,values),{action:'hub-content-save',kind:'r4-announcements',alliance:'NvSP',operation:'save',id:'request-id',revision:3,title:'Plan',body:'Team only',priority:'important',pinned:true});
 assert.throws(()=>announcementRequest(post,{...values,body:' '}),/title and message/);
 assert.throws(()=>announcementRequest(post,{...values,priority:'invalid'}),/priority/);
});
