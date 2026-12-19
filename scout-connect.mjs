// Strip the request before loading the Portal's authentication SDK.
let challenge = location.hash.slice(1);
try {
  history.replaceState(null, '', location.pathname);
} catch {
  challenge = '';
}

const endpoint = 'https://dycbjythqwumyzseskfh.supabase.co/functions/v1/nova-scout-feed';
const el = id => document.getElementById(id);
const deadline = Date.now() + 5 * 60 * 1000;
let auth, sdk, unsubscribe;
let current = null;
let busy = false;
let signingIn = false;

function status(text, state = '') {
  el('status').dataset.state = state;
  el('status').textContent = text;
}

function finish(title, message, state = '') {
  challenge = '';
  unsubscribe?.();
  current = null;
  el('code').textContent = '';
  el('identity').textContent = '';
  el('match').checked = false;
  el('request').hidden = el('safety').hidden = true;
  el('title').textContent = title;
  status(message, state);
}

function active() {
  if (challenge && Date.now() >= deadline) {
    finish('Request expired', 'Start a new connection from Nova Scout on your Mac.', 'error');
  }
  return !!challenge;
}

function render() {
  if (!challenge) return;
  el('google').hidden = !!current;
  el('account').hidden = el('confirmation').hidden = el('approve').hidden = !current;
  el('identity').textContent = current?.email || '';
  el('google').disabled = el('switch').disabled = el('match').disabled = busy || signingIn;
  el('approve').disabled = !current || busy || signingIn || !el('match').checked;
  el('cancel').disabled = busy;
}

function accountChanged(user) {
  if (!challenge) return;
  current = user?.email && user.providerData.some(p => p.providerId === 'google.com') ? user : null;
  // Consent applies to one displayed account and a single attempt.
  el('match').checked = false;
  if (!busy) status(current ? '' : 'Use the Google account you use for the Alliance Hub.');
  render();
}

async function login() {
  if (busy || signingIn || !active()) return;
  signingIn = true;
  el('match').checked = false;
  render();
  status('Choose your Google account in the sign-in window.');
  try {
    const provider = new sdk.GoogleAuthProvider();
    provider.setCustomParameters({prompt: 'select_account'});
    // Keep an existing Portal session's persistence. A new sign-in lasts only in this tab.
    if (!auth.currentUser) await sdk.setPersistence(auth, sdk.browserSessionPersistence);
    if (!active()) return;
    await sdk.signInWithPopup(auth, provider);
    accountChanged(auth.currentUser);
  } catch (error) {
    if (challenge) status(error?.code === 'auth/popup-blocked'
      ? 'Allow the Google sign-in window for this portal and try again.'
      : 'Google sign-in did not finish. Check the selected account and try again.', 'error');
  } finally {
    signingIn = false;
    render();
  }
}

async function approve() {
  if (busy || signingIn || !active() || !current || !el('match').checked) return;
  const selected = current;
  busy = true;
  el('match').checked = false;
  render();
  status('Checking leadership access…');
  try {
    const idToken = await selected.getIdToken();
    if (!active()) return;
    if (!idToken || current !== selected || auth.currentUser !== selected) {
      status('The signed-in account changed. Check the account and match the code again.', 'error');
      return;
    }
    const response = await fetch(endpoint, {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
      referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000),
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action: 'approve', challenge, idToken})
    });
    if (!challenge) return;
    const data = await response.json().catch(() => null);
    if (!challenge) return;
    if (response.status === 403) {
      status('Access denied. Only active NvSP leaders and master administrators can connect. Check your Google account.', 'error');
    } else if (response.status === 401) {
      status('Sign in again using Switch Google account, then match the code again.', 'error');
    } else if (['denied','rejected'].includes(data?.status)) {
      finish('Connection declined', 'You can close this tab. Start a new request from Nova Scout if needed.', 'error');
    } else if ([400,404,409,410].includes(response.status) || ['expired','unavailable','used'].includes(data?.status)) {
      finish('Request unavailable', 'This request may have expired or already been used. Open a new request from Nova Scout on your Mac.', 'error');
    } else if (response.status === 202 || (response.ok && data?.status === 'pending')) {
      status('Approval is still pending. Check Nova Scout on your Mac before trying again.');
    } else if (response.status === 200 && data?.status === 'approved') {
      const end = Date.parse(data.expires);
      const expiry = Number.isFinite(end)
        ? ' Access ends ' + new Date(end).toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'}) + ' (local time).'
        : ' Access lasts up to 12 hours.';
      finish('Connection approved', 'Return to Nova Scout on your Mac.' + expiry + ' You can close this tab.', 'done');
    } else {
      status('The portal could not confirm approval. Check Nova Scout before trying again.', 'error');
    }
  } catch {
    if (challenge) status('Could not confirm approval. Check Nova Scout and your internet connection before trying again.', 'error');
  } finally {
    busy = false;
    render();
  }
}

async function start() {
  if (window.top !== window || location.origin !== 'https://portal.join1616.com' ||
      challenge.length !== 64 || !/^[a-f0-9]{64}$/.test(challenge)) {
    finish('Open Nova Scout first', 'Start a new connection from Nova Scout on your Mac. Each request needs its own link.', 'error');
    return;
  }
  window.addEventListener('pagehide', () => {
    if (challenge) finish('Request closed', 'Start a new connection from Nova Scout on your Mac.');
  }, {once:true});
  window.addEventListener('hashchange', () => {
    history.replaceState(null, '', location.pathname);
    finish('Request changed', 'Start a new connection from Nova Scout on your Mac.', 'error');
  });
  window.setTimeout(() => { if (!busy) active(); }, Math.max(0, deadline - Date.now()));
  el('code').textContent = (challenge.slice(0,4) + ' ' + challenge.slice(4,8)).toUpperCase();
  el('request').hidden = false;
  el('cancel').onclick = () => {
    if (!busy) finish('Request closed', 'You can close this tab. Check Nova Scout on your Mac for the connection status.');
  };
  el('match').onchange = render;
  el('approve').onclick = approve;
  status('Checking your Google sign-in…');
  try {
    const [{firebaseConfig}, app, authSDK] = await Promise.all([
      import('./firebase-config.js'),
      import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js')
    ]);
    if (!challenge) return;
    sdk = authSDK;
    auth = sdk.getAuth(app.initializeApp(firebaseConfig));
    sdk.useDeviceLanguage(auth);
    el('google').onclick = el('switch').onclick = login;
    unsubscribe = sdk.onAuthStateChanged(auth, accountChanged, () => {
      finish('Sign-in unavailable', 'Open a new request from Nova Scout and sign in again.', 'error');
    });
  } catch {
    if (challenge) finish('Sign-in unavailable', 'Check your internet connection and open a new request from Nova Scout.', 'error');
  }
}
await start();
