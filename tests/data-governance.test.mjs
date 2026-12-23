import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildCatalog,buildGraph,columnText,escapeText,findTerms,protection,reviewState,trace} from '../data-governance.mjs';
const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const catalog={tables:{a:{d:['A','A'],w:[['kills','List','Liste',1]]},gone:{d:['G','G'],w:[]}},columns:{name:['General','Allgemein'],'a.name':['Own','Eigen']},
 places:{'x:site':['Site','Seite']},edges:[['s:tool','a','upload','Upload'],['a','b','copy','Kopie'],['b','x:site','out','raus']],stages:[[['Source','Quelle'],['s:tool']],[['Main','Haupt'],['a','b']]],terms:[{n:['Player ID','Spieler-ID'],k:'uid spielerid'}],ideas:[]};

test('new and removed tables are reported instead of hidden',()=>{
 const model=buildCatalog({tables:[{name:'a',columns:[]},{name:'constructor',columns:[]}],catalog});
 assert.equal(model.live.get('constructor').info,null);
 assert.deepEqual(model.missing,['gone']);
 assert.throws(()=>buildCatalog({error:'Access denied'}));
 assert.equal(buildCatalog({tables:[],catalog:null}).catalog.ideas.length,0);
});
test('a specific column description wins over the general one',()=>{
 assert.equal(columnText(catalog,'a','name')[0],'Own');
 assert.equal(columnText(catalog,'b','name')[0],'General');
 assert.equal(columnText(catalog,'a','toString'),null);
});
test('a confirmation expires when the description changes',()=>{
 assert.equal(reviewState({state:'confirmed',described:'Old'},'Old'),'confirmed');
 assert.equal(reviewState({state:'confirmed',described:'Old'},'New'),'changed');
 assert.equal(reviewState({state:'wrong',described:'Old'},'New'),'wrong');
 assert.equal(reviewState(undefined,'New'),'');
});
test('the data path reaches sources and pages in the chosen direction only',()=>{
 const {edges,stages}=buildGraph(catalog);
 assert.deepEqual(stages.at(-1)[1].sort(),['p:kills','p:x:site']);
 assert.deepEqual([...trace(edges,'b','up').nodes].sort(),['a','b','s:tool']);
 assert.deepEqual([...trace(edges,'b','down').nodes].sort(),['b','p:x:site']);
 assert.ok(trace(edges,'s:tool').nodes.has('p:x:site'));
});
test('search terms, protection marks and escaping',()=>{
 assert.equal(findTerms(catalog.terms,'Spieler-ID').length,1);
 assert.equal(findTerms(catalog.terms,'').length,0);
 assert.equal(protection('key_hash','text'),'secret');
 assert.equal(protection('discord_id','text'),'personal');
 assert.equal(protection('score','bigint'),'');
 assert.equal(escapeText('<b a="1">&'),'&lt;b a=&quot;1&quot;&gt;&amp;');
});
test('Data Governance is for master administrators and ships no descriptions',async()=>{
 const [hub,html,viewer,sql]=await Promise.all(['alliance-hub.js','alliance-hub.html','data-governance.mjs','supabase/migrations/20261223120000_data_catalog.sql'].map(read));
 assert.match(hub,/if\(view==='data-governance'&&!masterTools\(\)\)view='overview';/);
 const admin=html.split('id="hub-sub-admin"')[1].split('</div>')[0];
 assert.match(admin,/data-hub-view="data-governance"/);
 assert.match(sql,/is_hub_master\(actor\)[\s\S]*?Access denied/);
 assert.doesNotMatch(sql,/insert into nova_evidence_private\.data_catalog\(/);
 assert.doesNotMatch(sql,/\b(alter|drop|truncate|update)\s+table\s+(?!nova_evidence_private\.data_catalog)/i);
 assert.ok(viewer.length<60000);
});
