import test from 'node:test';
import assert from 'node:assert/strict';
import {noteGroups} from '../player-notes.mjs';

const today='2026-12-17';
function note(id,status,follow_up=null){
 return Object.freeze({
  id,status,follow_up,created_at:'2026-12-'+id+'T15:00:00Z',event_date:'2026-12-10',
  category:'General',title:'Review',author_name:'Willow',details:'Discussed availability.\nNext steps agreed.'
 });
}
const records=Object.freeze([
 note(16,'Open'),note(14,'Resolved','2026-12-10'),note(13,'In progress',today),
 note(17,'Open','2026-12-19'),note(12,'Open','2026-12-15'),note(11,'Resolved'),
 note(15,'In progress','2026-12-15'),note(10,'Open')
]);

test('Active notes put earliest deadlines first, then undated items, newest first for ties',()=>{
 const {active,resolved}=noteGroups(records,{today});
 assert.deepEqual(active.map(r=>r.id),[15,12,13,17,16,10]);
 assert.deepEqual(resolved.map(r=>r.id),[14,11]);
});

test('Overdue excludes resolved, due today and undated notes',()=>{
 const {active,resolved}=noteGroups(records,{today,status:'Overdue'});
 assert.deepEqual(active.map(r=>r.id),[15,12]);
 assert.deepEqual(resolved,[]);
});

test('Notes search covers authors, titles and full text with combined category and status filters',()=>{
 const recognition={...note(17,'Resolved'),category:'Recognition',author_name:'Raven',title:'First event'};
 for(const query of [' RAVen ','first event','Next steps','recognition']){
  const result=noteGroups([...records,recognition],{today,query,category:'Recognition',status:'Resolved'});
  assert.deepEqual(result,{active:[],resolved:[recognition]});
 }
 assert.deepEqual(noteGroups(records,{today,query:'missing'}),{active:[],resolved:[]});
 assert.deepEqual(noteGroups([]),{active:[],resolved:[]});
});
