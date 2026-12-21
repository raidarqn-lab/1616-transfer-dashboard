// Run from the repository root. All remote services are replaced with local fixtures.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

const origin = 'https://portal.test';
const firebase = `
  let notify;
  export const getAuth = () => ({currentUser:null});
  export function useDeviceLanguage() {}
  export const browserLocalPersistence='local',browserSessionPersistence='session';
  export async function setPersistence(auth,mode) { window.persistence = mode; }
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
    let role = 'r4', offline = false, hubAccess = false, deviceKey, resumes=0;
    const deviceId='12345678-1234-1234-1234-123456789012',deviceExpiresAt='2099-02-01';
    const fixture={role:'r4',id:'test',leaderEmail:'user@example.test',playerName:'Demo'};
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
      const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
      if (request.method()==='OPTIONS') return route.fulfill({headers});
      const {action,username,idToken} = request.postDataJSON();
      if (action==='hub-access') {
        const token=request.headers()['x-portal-token'];
        assert.ok(token==='google'||token?.startsWith('np_'));
        return route.fulfill({headers,json:hubAccess?{role:'r4',allowed:true}:{allowed:false}});
      }
      if (action === 'connection.check') {
        return route.fulfill({json:{ok:true,data:{role:idToken === 'google' ? 'google' : 'manual'}}});
      }
      if (action === 'logout') return route.fulfill({json:{}});
      if (action === 'session') return route.fulfill({json:{user:fixture}});
      if (action === 'device-start') return route.fulfill({json:{nonce:'1'.repeat(64)}});
      if (action === 'device-resume') {
        const body=request.postDataJSON();
        assert.equal(body.deviceKey,deviceKey);
        assert.equal(body.deviceId,deviceId);
        assert.match(body.signature,/^[a-f0-9]{128}$/);
        resumes++;
        return route.fulfill({json:{user:fixture,token:'b'.repeat(64),expiresAt:'2099-01-01',deviceId,deviceExpiresAt}});
      }
      if (action !== 'login') return route.abort();
      deviceKey=request.postDataJSON().deviceKey;
      if (username === 'bad') return route.fulfill({status:401,json:{error:'Check your username and password, or ask the owner to reset it.'}});
      return route.fulfill({json:{
        user:{...fixture,role,leaderEmail:role === 'r4'||username==='linked' ? 'user@example.test' : null},
        ...(deviceKey?{deviceId,deviceExpiresAt}:{}),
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
    assert(!await page.isChecked('#remember'));
    await page.screenshot({path:'/private/tmp/remember-sign-in-phone.png',fullPage:true,animations:'disabled'});
    await page.setViewportSize({width:1340,height:880});
    await page.screenshot({path:'/private/tmp/remember-sign-in-desktop.png',animations:'disabled'});
    await page.setViewportSize({width:390,height:844});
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
    assert.equal(deviceKey,undefined);
    await logout();

    // Lose all tab storage, then re-open the portal using only the device registration.
    await page.check('#remember');
    await login();
    await page.waitForSelector('#signed-in');
    assert.match(deviceKey,/^04[a-f0-9]{128}$/);
    const privateStorage=await page.evaluate(async()=>{
      const {keyStore}=await import('/portal-device.mjs?v=1');
      const record=await keyStore('get',localStorage.getItem('nova-portal-device-v1'));
      return {keys:Object.keys(record).sort(),extractable:record.privateKey.extractable,stored:JSON.stringify(localStorage)};
    });
    assert.deepEqual(privateStorage.keys,['expiresAt','privateKey','publicKey']);
    assert.equal(privateStorage.extractable,false);
    assert(!privateStorage.stored.includes('test-fixture')&&!privateStorage.stored.includes('a'.repeat(64)));
    await page.evaluate(()=>sessionStorage.clear());
    await page.reload();
    await page.waitForSelector('#signed-in');
    assert.equal(resumes,1);
    for (const target of ['alliance-hub','frontier-desk']) {
      const restored=await page.evaluate(async target=>{
        sessionStorage.clear();
        const mod=await import(target==='alliance-hub'?'/live-session-state.js?v=remember-1':'/live-session.js?v=remember-1');
        return (await mod.user.getIdToken()).startsWith('np_b');
      },target);
      assert(restored);
    }
    assert.equal(resumes,3);
    const renewal=await page.evaluate(async()=>{
      const stored='nova-portal-password-session-v1';
      const s=JSON.parse(sessionStorage.getItem(stored));
      sessionStorage.setItem(stored,JSON.stringify({...s,expiresAt:'2000-01-01'}));
      const {user}=await import('/live-session-state.js?v=remember-1');
      const tokens=await Promise.all([user.getIdToken(),user.getIdToken()]);
      return tokens.every(t=>t.startsWith('np_b'));
    });
    assert(renewal);
    assert.equal(resumes,4);
    await logout();
    assert.equal(await page.evaluate(()=>localStorage.getItem('nova-portal-device-v1')),null);
    await page.reload();
    await page.waitForSelector('#entry');
    assert.equal(resumes,4);

    await page.emulateMedia({reducedMotion:'reduce'});
    await visit('?returnTo=https://external.test/live.html');
    await page.click('#sign-in');
    await page.waitForSelector('#signed-in');
    assert.equal(await page.evaluate(() => document.getAnimations().length),0);
    assert.equal(await page.evaluate(() => document.querySelector('.graph g path').style.transform),'');
    await page.click('#check-sheet');
    await page.getByText('Frontier Desk connected · google').waitFor();
    assert.equal(await page.evaluate(()=>window.persistence),'session');
    await logout();
    await page.check('#remember');
    await page.click('#sign-in');
    await page.waitForSelector('#signed-in');
    assert.equal(await page.evaluate(()=>window.persistence),'local');
    await logout();

    // Normal leader entry skips the workspace picker, even on a remembered device.
    hubAccess = true;
    const overview = origin + '/alliance-hub.html#overview';
    await visit();
    await page.click('#sign-in');
    await page.waitForURL(overview);
    await visit();
    await page.check('#remember');
    await login();
    await page.waitForURL(overview);
    await page.evaluate(()=>sessionStorage.clear());
    await visit();
    await page.waitForURL(overview);
    await visit('?returnTo=' + encodeURIComponent('/alliance-hub.html#records'));
    await page.waitForURL(origin + '/alliance-hub.html#records');
    await page.evaluate(()=>{sessionStorage.clear();localStorage.clear();});

    offline = true;
    await visit('?returnTo=' + encodeURIComponent('/live.html?key=1#page'));
    await login();
    await page.waitForURL(origin + '/live.html?key=1#page');
    for (const [type,destination] of [['leadership_report','leadership-report'],['applicant_messenger','seat-confirmations']]) {
      role = type;
      await page.evaluate(() => sessionStorage.clear());
      await visit();
      await login('linked');
      await page.waitForURL(overview);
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
