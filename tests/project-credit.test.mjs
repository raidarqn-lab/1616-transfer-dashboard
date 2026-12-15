import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const credit = 'A project led and developed by RaidARQN and SunnyHarry';
const pages = [
  'alliance-hub.html',
  'applicant-messenger.html',
  'leader-invite.html',
  'leadership-report.html',
  'live.html',
  'nova-bounty-review.html',
  'nova-drive.html',
  'portal-updates.html',
  'season-review-guide.html',
  'seat-confirmation-guide.html',
  'seat-confirmations.html',
  'sign-in.html',
  'transfer-faq.html',
  'welcome.html',
];

test('the project credit stays in the page flow in small type', () => {
  const css = readFileSync(new URL('project-credit.css', root), 'utf8');
  assert.match(css, /font: [^;]*10px/);
  assert.doesNotMatch(css, /position:\s*(fixed|sticky|absolute)/);
});

for (const file of pages) {
  test(file + ' includes the project credit', () => {
    const page = new URL(file, root);
    const html = readFileSync(page, 'utf8');
    const link = html.match(/href="([^"]*project-credit\.css)"/);
    assert.ok(link);
    assert.equal(new URL(link[1], page).href, new URL('project-credit.css', root).href);
    assert.equal(html.split(credit).length - 1, 1);
    assert.ok(html.includes('translate="no">' + credit + '</small>'));
  });
}
