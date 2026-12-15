import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {uploadGuide,keyState} from '../account-menu.mjs';
import {UPLOAD_ENDPOINT,inboxRequest} from '../pvp-events-beta.mjs';

test('upload key states and the copied guide use the live upload endpoint',()=>{
 const now=Date.parse('2026-12-15T12:00:00Z');
 assert.equal(keyState({expiresAt:'2027-01-01T00:00:00Z'},now),'Active');
 assert.equal(keyState({expiresAt:'2026-12-01T00:00:00Z'},now),'Expired');
 assert.equal(keyState({expiresAt:'2027-01-01T00:00:00Z',revokedAt:'2026-12-10T00:00:00Z'},now),'Revoked');
 const guide=uploadGuide('nvsp_test');
 assert.match(guide,new RegExp('^POST '+UPLOAD_ENDPOINT.url.replaceAll('.','\\.')));
 assert.ok(guide.includes('"upload_key": "nvsp_test"'));
 assert.doesNotMatch(guide,/service_role|secret/i);
});

test('the account menu loads after sign-in and only sends known key operations',async()=>{
 const hub=await fs.readFile(new URL('../alliance-hub.js',import.meta.url),'utf8');
 assert.match(hub,/import\('\.\/account-menu\.mjs\?v=\d+'\)/);
 assert.doesNotMatch(hub,/^import [^;]*account-menu/m);
 const viewer={role:'viewer'},editor={role:'editor'};
 assert.deepEqual(inboxRequest({operation:'keys'},viewer),{action:'hub-content-list',kind:'nvsp-inbox',operation:'keys'});
 assert.throws(()=>inboxRequest({operation:'key-create',args:{label:'x'}},viewer),/Access denied/);
 assert.deepEqual(inboxRequest({operation:'key-create',args:{label:'NOVA',days:30}},editor),{action:'hub-content-save',kind:'nvsp-inbox',operation:'key-create',label:'NOVA',days:30});
 const menu=await fs.readFile(new URL('../account-menu.mjs',import.meta.url),'utf8');
 assert.match(menu,/access\.events===true&&item\('keys'/);
});
