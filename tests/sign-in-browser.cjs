// Run from the repository root. All remote services are replaced with local fixtures.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

const origin = 'https://portal.test';
const firebase = `
  let notify;
  export const getAuth = () => ({currentUser:null});
  export function useDeviceLanguage() {}
  export async function setPersistence() {}
  export class GoogleAuthProvider { setCustomParameters() {} }
  export function onAuthStateChanged(auth, listener) { notify = listener; listener(null); }
  export async function signInWithPopup(auth) {
    auth.currentUser = {displayName:'Test user', getIdToken:async () => 'google'};
    notify(auth.currentUser);
  }
  export async function signOut(auth) { auth.currentUser = null; notify(null); }
`;

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error));
    let role = 'r4', offline = false;
    await page.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === origin) {
        if (url.pathname.endsWith('.html') && url.pathname !== '/sign-in.html') {
          return route.fulfill({contentType:'text/html', body:'Destination'});
        }
        const file = path.resolve('.' + url.pathname);
        if (!file.startsWith(process.cwd() + path.sep)) return route.abort();
        return route.fulfill({path:file});
      }
      if (url.hostname === 'www.gstatic.com') {
        if (offline) return route.abort();
        const body = url.pathname.endsWith('firebase-app.js') ? 'export const initializeApp=()=>({})' : firebase;
        return route.fulfill({contentType:'text/javascript', body});
      }
      if (!url.hostname.endsWith('.supabase.co')) return route.abort();
      const {action,username,idToken} = request.postDataJSON();
      if (action === 'connection.check') {
        return route.fulfill({json:{ok:true,data:{role:idToken === 'google' ? 'google' : 'manual'}}});
      }
      if (action === 'logout') return route.fulfill({json:{}});
      if (action !== 'login') return route.abort();
      if (username === 'bad') return route.fulfill({status:401,json:{error:'Check your username and password, or ask the owner to reset it.'}});
      return route.fulfill({json:{
        user:{role,leaderEmail:role === 'r4' ? 'user@example.test' : null,playerName:'Demo'},
        token:'a'.repeat(64), expiresAt:'2099-01-01'
      }});
    });

    const visit = (query = '') => page.goto(origin + '/sign-in.html' + query);
    const login = async (username = 'demo') => {
      await page.fill('#username',username);
      await page.fill('#password','test-fixture');
      await page.click('[type=submit]');
    };
    const logout = async () => {
      await page.click('#sign-out');
      await page.waitForSelector('#entry');
    };
    await visit();
    await page.fill('#username','demo');
    await page.fill('#password','test-fixture');
    await page.selectOption('#language','es');
    assert.equal(await page.textContent('#entry-title'),'Iniciar sesión');
    assert.equal(await page.inputValue('#username'),'demo');
    assert.equal(await page.inputValue('#password'),'test-fixture');
    await page.reload();
    assert.equal(await page.inputValue('#language'),'es');
    await login('bad');
    await page.waitForSelector('.status-error');
    assert.match(await page.textContent('.status-error'),/Verifica tu usuario/);
    assert.equal(await page.inputValue('#password'),'');
    await page.selectOption('#language','en');
    await page.click('#hub-theme-toggle');
    await page.waitForFunction(() => document.documentElement.dataset.hubTheme==='dark');
    await login();
    await page.waitForSelector('#signed-in');
    assert.equal(await page.isVisible('#entry'),false);
    assert.deepEqual(await page.locator('.access').allTextContents(),['Recruitment Team Only','NvSP Leadership Only']);
    assert.deepEqual(await page.locator('.workspace-link').evaluateAll(links => links.map(a => a.pathname)),
      ['/live.html','/alliance-hub.html']);
    await page.waitForFunction(() => document.querySelector('.graph polyline').points[2].y !== 348);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.selectOption('#language','ar');
    assert.equal(await page.getAttribute('html','dir'),'rtl');
    assert.match(await page.textContent('#identity'),/Demo/);
    assert.match(await page.textContent('#workspace-title'),/اختر/);
    await page.selectOption('#language','en');
    await page.reload();
    assert.equal(await page.getAttribute('html','data-hub-theme'),'dark');
    assert.equal(await page.locator('img[src$="-sapphire.webp"]').count(),3);
    await page.click('#check-sheet');
    await page.getByText('Frontier Desk connected · manual').waitFor();
    await logout();

    await page.emulateMedia({reducedMotion:'reduce'});
    await visit('?returnTo=https://external.test/live.html');
    await page.click('#sign-in');
    await page.waitForSelector('#signed-in');
    assert.equal(await page.evaluate(() => document.getAnimations().length),0);
    assert.equal(await page.evaluate(() => document.querySelector('.graph g path').style.transform),'');
    await page.click('#check-sheet');
    await page.getByText('Frontier Desk connected · google').waitFor();
    await logout();

    offline = true;
    await visit('?returnTo=' + encodeURIComponent('/live.html?key=1#page'));
    await login();
    await page.waitForURL(origin + '/live.html?key=1#page');
    for (const [type,destination] of [['leadership_report','leadership-report'],['applicant_messenger','seat-confirmations']]) {
      role = type;
      await page.evaluate(() => sessionStorage.clear());
      await visit('?returnTo=/alliance-hub.html');
      await login();
      await page.waitForURL(origin + '/' + destination + '.html');
    }
    assert.deepEqual(errors,[]);
    console.log('Sign-in browser checks passed.');
  } finally {
    await browser.close();
  }
})();
