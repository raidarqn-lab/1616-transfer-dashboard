import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {groups,personalize} from '../portal-reminders.mjs';
test('all reminder switches have a matching server value and explanation',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261215111500_portal_reminders.sql',import.meta.url),'utf-8');
 const defs=JSON.parse(sql.match(/settings jsonb not null default '([^']+)'/)[1]);
 const switches=groups.flatMap(([,items])=>items);
 assert.deepEqual(switches.map(x=>x[0]).sort(),Object.keys(defs).sort());
 assert.equal(switches.filter(([id])=>defs[id]).length,6);
 for(const [,name,explanation] of switches){assert.ok(name);assert.ok(explanation.length>60)}
 assert.match(sql,/status='active' and role='master'/);assert.match(sql,/cfg.revision is distinct from/);
});
test('recipient substitutions stay literal, without evaluating replacement tokens',()=>{
 assert.equal(personalize('Hi {player}, {player}','$&★'),'Hi $&★, $&★');
});
