import test from 'node:test';
import assert from 'node:assert/strict';
import {noticeList,noticeRequest,moveRequest} from '../member-notices.mjs';

const row={id:'abc',kind:'announcement',title:'Weekend',body:'Trains',status:'published',revision:3,alliance:'NvSP',
 payload:{imagePath:'announcements/photo.jpg',imageUrl:'https://example.org/signed',priority:'normal',audience:'all',custom:true}};
const values={title:' Schedule ',body:' Sunday ',priority:'urgent',audience:'alliance',imageAlt:' Poster ',imageUrl:'https://example.org/poster.jpg'};

test('draft, publication, archive and trash are distinct from unrelated content',()=>{
 const draft={...row,status:'draft'},archived=moveRequest(row,'archive'),trash=moveRequest(row,'delete');
 const all=[row,draft,trash,archived,{...row,kind:'r4-announcements'},{...row,kind:'event'}];
 assert.deepEqual(noticeList(all,'active','TRAINS'),[row,draft]);
 for(const [view,expected] of Object.entries({draft,published:row,archived,trash}))assert.deepEqual(noticeList(all,view),[expected]);
 assert.deepEqual(noticeList(all,'active','missing'),[]);
 assert.equal(moveRequest(trash,'restore').status,'draft');
 assert.ok(!moveRequest(trash,'restore').payload.announcementDeletedAt);
 assert.equal(trash.payload.imageUrl,'');
 assert.ok(!row.payload.announcementDeletedAt);
});
test('notice edits retain revisions and custom payload but never save signed URLs',()=>{
 const edit=noticeRequest(row,{...values,imagePath:row.payload.imagePath},'published');
 assert.equal(edit.revision,3);assert.equal(edit.id,'abc');
 assert.equal(edit.kind,'announcement');assert.equal(edit.title,'Schedule');assert.equal(edit.body,'Sunday');
 assert.equal(edit.payload.imagePath,row.payload.imagePath);assert.equal(edit.payload.imageUrl,'');
 assert.equal(edit.payload.imageAlt,'Poster');assert.equal(edit.payload.priority,'urgent');
 assert.equal(edit.payload.audience,'alliance');assert.ok(edit.payload.custom);
 const draft=noticeRequest(null,values,'draft');
 assert.equal(draft.revision,0);assert.equal(draft.status,'draft');
 assert.equal(draft.payload.imageUrl,values.imageUrl);
 assert.equal(noticeRequest(row,{...values,imageUrl:''},'draft').payload.imagePath,'');
});

import {serverFields,expiryInstant,noticeCategory} from '../member-notices.mjs';

test('server expiry uses UTC−2 across midnight and is exclusive',()=>{
 const at=Date.parse('2026-12-21T01:30:00Z');
 const end=expiryInstant('2026-12-20','23:30',at-1);
 assert.deepEqual(serverFields(end),{date:'2026-12-20',time:'23:30'});
 assert.equal(Date.parse(end),at);
 assert.throws(()=>expiryInstant('2026-12-20','23:30',at));
 assert.throws(()=>expiryInstant('2026-02-30','00:00',0));
 assert.equal(expiryInstant('','',at),'');
 const saved=noticeRequest(row,{...values,endsAt:end},'published');
 assert.equal(saved.payload.announcementExpiresAt,end);
 assert.equal(noticeList([saved],'published','',at-1).length,1);
 assert.equal(noticeList([saved],'active','',at).length,0);
 assert.equal(noticeList([saved],'expired','',at).length,1);
 const renewed=noticeRequest(saved,{...values,endsAt:''},'published');
 assert.equal(renewed.endsAt,'');
 assert.equal(renewed.payload.announcementExpiresAt,undefined);
 assert.equal(noticeList([renewed],'active','',at).length,1);
});

test('categories persist through edits and recovery independently of priority',()=>{
 assert.equal(noticeCategory('__proto__'),'general');
 assert.equal(noticeCategory(undefined),'general');
 for(const category of ['general','events','trains','rewards','reminders']){
  const saved=noticeRequest(row,{...values,category},'published');
  const edit=noticeRequest(saved,values,'published');
  const restored=moveRequest(moveRequest(edit,'delete'),'restore');
  assert.equal(restored.payload.announcementCategory,category);
  assert.equal(restored.payload.priority,'urgent');
  assert.equal(moveRequest(saved,'archive').payload.announcementCategory,category);
 }
});
