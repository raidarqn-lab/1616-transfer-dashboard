import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HUB_LANGUAGES} from '../hub-i18n-core.mjs';
import {copy} from '../sign-in-copy.mjs';

test('the sign-in language menu has complete copy for every portal language', () => {
  assert.deepEqual(Object.keys(copy).sort(), Object.keys(HUB_LANGUAGES).sort());
  const html = readFileSync(new URL('../sign-in.html', import.meta.url), 'utf8');
  for (const [,key] of html.matchAll(/data-copy="([^"]+)"/g)) assert.ok(copy.en[key], key);
  for (const [language, catalog] of Object.entries(copy)) {
    assert.deepEqual(Object.keys(catalog).sort(), Object.keys(copy.en).sort(), language);
    for (const [key, text] of Object.entries(catalog)) {
      assert.ok(text.trim(), language + ' ' + key);
      assert.deepEqual(text.match(/{name}/g), copy.en[key].match(/{name}/g), language + ' ' + key);
    }
  }
});
