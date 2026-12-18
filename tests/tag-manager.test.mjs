import test from 'node:test';
import assert from 'node:assert/strict';
import {icons} from '../tag-icons.mjs';
import {colors,folderPath,tagReport,tagCSV,breakdown} from '../tag-manager.mjs';

test('tag art is all outline geometry with stable IDs and 100 distinct colors',()=>{
 assert.equal(icons.length,520);
 assert.equal(icons[0][0],'shield');assert.equal(icons[1][0],'plane');
 assert.equal(icons[514][0],'bot review');
 for(const [name,,,path] of icons)assert.match(path,/^[MLHVCSQTAZ0-9.,\s-]+$/i,name);
 assert.equal(new Set(colors).size,100);
 for(const v of colors)assert.match(v,/^#[0-9a-f]{6}$/);
});
test('folder paths, deduplicated players, all/any, alliance, search and CSV privacy',()=>{
 const folders=[{id:1,name:'Transfers'},{id:2,name:'Season 4',parent:1}];
 assert.equal(folderPath(folders,2),'Transfers › Season 4');
 const a={key:'1',name:'=Test',alliance:'NvSP',server:'1616',note:'private'};
 const b={key:'2',name:'Sky, "Day"',alliance:'Other',server:'1616'};
 const tags=[{id:'h',folder:2,name:'Hold',members:[a,b]},{id:'e',folder:2,name:'Exit',members:[a]}];
 const rows=tagReport(tags,['h','e']);
 assert.deepEqual(breakdown(rows,'server'),[['1616',2]]);
 assert.deepEqual(breakdown(rows,'alliance'),[['NvSP',1],['Other',1]]);
 assert.equal(rows.length,2);assert.equal(tagReport(tags,['h','e'],'all').length,1);
 assert.equal(tagReport(tags,[],'any','sky','Other')[0].key,'2');
 assert.equal(tagReport(tags,['e'],'any','','Other').length,0);
 const file=tagCSV(rows,folders);
 assert(!file.includes('private'));assert(file.includes("'=Test"));assert(file.includes('Sky, ""Day""'));
});
