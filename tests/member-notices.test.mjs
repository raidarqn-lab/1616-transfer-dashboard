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
