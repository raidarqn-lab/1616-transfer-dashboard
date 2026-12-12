import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PVP_BETA_ORIGIN,PVP_BETA_URL,PVP_BETA_SANDBOX,pvpBetaMarkup} from '../pvp-events-beta.mjs';

test('PvP Events (Beta) embeds only the NvSP Draft tool over HTTPS in embed mode',()=>{
 assert.equal(new URL(PVP_BETA_URL).origin,PVP_BETA_ORIGIN);
 assert.equal(new URL(PVP_BETA_URL).protocol,'https:');
 assert.equal(new URL(PVP_BETA_URL).searchParams.get('embed'),'1');
 const markup=pvpBetaMarkup();
 assert.match(markup,/<iframe [^>]*title="PvP Events \(Beta\)/);
 assert.ok(markup.includes('src="'+PVP_BETA_URL+'"'));
});

test('embedded tool only gets clipboard and fullscreen permissions and a limited referrer',()=>{
 const frame=pvpBetaMarkup().match(/<iframe [^>]*>/)[0];
 assert.match(frame,/ allow="clipboard-write; fullscreen"/);
 assert.match(frame,/ referrerpolicy="strict-origin-when-cross-origin"/);
 assert.doesNotMatch(frame,/camera|microphone|geolocation/);
});

test('embedded tool cannot navigate or take over the Alliance Hub',()=>{
 const tokens=PVP_BETA_SANDBOX.split(' ');
 assert.ok(!tokens.some(token=>token.startsWith('allow-top-navigation')));
 for(const needed of ['allow-scripts','allow-same-origin','allow-forms','allow-popups','allow-downloads'])assert.ok(tokens.includes(needed),needed);
 assert.ok(pvpBetaMarkup().includes('sandbox="'+PVP_BETA_SANDBOX+'"'));
});

test('banner states the external source and offers a safe new-tab link',()=>{
 const markup=pvpBetaMarkup();
 assert.match(markup,/role="note"/);
 assert.match(markup,/Embedded from an external site\./);
 const link=markup.match(/<a class="pvp-beta-open" href="([^"]+)" target="_blank" rel="noopener noreferrer">/);
 assert.ok(link,'new-tab link');
 assert.equal(new URL(link[1]).origin,PVP_BETA_ORIGIN);
 assert.equal(new URL(link[1]).searchParams.has('embed'),false);
});

test('hub registers the section lazily after Desert Storm with a sidebar label',()=>{
 const hub=readFileSync(new URL('../alliance-hub.js',import.meta.url),'utf8');
 assert.match(hub,/registerFeature\('pvp','setupPvpEventsBeta',\(\)=>import\('\.\/pvp-events-beta\.mjs\?v=[^']+'\)\);/);
 const html=readFileSync(new URL('../alliance-hub.html',import.meta.url),'utf8');
 assert.match(html,/data-hub-view="storm"[^\n]*\n\s*<button data-hub-view="pvp"[^>]*aria-label="PvP Events \(Beta\)"/);
});
