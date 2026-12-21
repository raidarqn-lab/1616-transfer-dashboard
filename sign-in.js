import { copy } from './sign-in-copy.mjs?v=remember-1';
import { HUB_LANGUAGE_KEY, HUB_LANGUAGES, preferredLanguage } from './hub-i18n-core.mjs?v=3';
import { loginManual, logoutManual, getManualSession, restoreManualSession, manualUser } from './manual-session.js?v=remember-1';
import { firebaseConfig } from './firebase-config.js';
import { bountyConnection } from './nova-bounty-config.js';
import { createPortalTransport } from './supabase-transport.mjs';

const byId = id => document.getElementById(id);
const googleButton = byId('sign-in');
const manualForm = byId('manual-sign-in');
const submit = manualForm.querySelector('[type=submit]');
const signOutButton = byId('sign-out');
const signedIn = byId('signed-in');
const entry = byId('entry');
const status = byId('status');
const password = byId('password');
const remember = byId('remember');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let googleAuth, sdk, currentUser;
let tabOnly = false;
let googleError = '';

// Only return to known workspaces on this origin.
let returnTarget = null;
try {
  const requested = new URLSearchParams(location.search).get('returnTo');
  if (requested) {
    const target = new URL(requested, location.href);
    const paths = ['/alliance-hub.html', '/live.html', '/applicant-messenger.html', '/seat-confirmations.html', '/leadership-report.html'];
    if (target.origin === location.origin && paths.includes(target.pathname)) {
      returnTarget = target.pathname + target.search + target.hash;
    }
  }
} catch {}
const picker = byId('language');
const themeButton = byId('hub-theme-toggle');
const artwork = [...document.querySelectorAll('img[data-night]')];
for (const img of artwork) img.dataset.day = img.getAttribute('src');
for (const [code, name] of Object.entries(HUB_LANGUAGES)) {
  const option = new Option(name, code);
  option.lang = code;
  option.dir = 'auto';
  picker.add(option);
}

let saved;
try { saved = localStorage.getItem(HUB_LANGUAGE_KEY); } catch {}
let language = preferredLanguage(saved, navigator.languages || [navigator.language]);
let messageKey = 'loading', messageValue;
const t = (key, name) => (copy[language][key] ?? key).replace('{name}', () => name ?? '');

function renderTheme() {
  const dark = document.documentElement.dataset.hubTheme === 'dark';
  for (const img of artwork) {
    const src = dark ? img.dataset.night : img.dataset.day;
    if (img.getAttribute('src') !== src) img.src = src;
  }
  themeButton.title = t('dark');
  document.title = (dark ? 'Nova Sapphire' : 'Frontier 1616') + ' · ' + t(currentUser ? 'choose' : 'signIn');
}
function renderIdentity() {
  const name = currentUser?.displayName || currentUser?.email;
  byId('identity').textContent = name ? t('identity', '\u2068' + name + '\u2069') : '';
  if (currentUser && tabOnly) byId('identity').append(document.createElement('br'),t('tabOnly'));
}
function localize(next) {
  language = next;
  picker.value = next;
  document.documentElement.lang = next;
  document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
  picker.setAttribute('aria-label', t('language'));
  themeButton.setAttribute('aria-label', t('dark'));
  byId('reveal').setAttribute('aria-label', t('reveal'));
  byId('username').title = t('pattern');
  for (const node of document.querySelectorAll('[data-copy]')) {
    node.textContent = t(node.dataset.copy, node.dataset.name);
  }
  status.textContent = t(messageKey, messageValue);
  renderIdentity();
  renderTheme();
}
picker.onchange = () => {
  localize(picker.value);
  try { localStorage.setItem(HUB_LANGUAGE_KEY, language); } catch {}
};
window.addEventListener('storage', event => {
  if (event.key === HUB_LANGUAGE_KEY) localize(preferredLanguage(event.newValue, navigator.languages));
});
window.addEventListener('nova-theme-change', renderTheme);
if (returnTarget) byId('instructions').dataset.copy = 'back';
localize(language);

function report(key, error = false, value) {
  messageKey = key;
  messageValue = value;
  status.textContent = t(key, value);
  status.classList.toggle('status-error', error);
  if (error && status.getBoundingClientRect().bottom > innerHeight) status.scrollIntoView({block:'nearest'});
}

function showPassword(visible) {
  password.type = visible ? 'text' : 'password';
  byId('reveal').setAttribute('aria-pressed', String(visible));
}
byId('reveal').onclick = () => showPassword(password.type === 'password');

// The chart is decorative. Play a short sequence on arrival and on interaction.
const bars = [...document.querySelectorAll('.graph g path')];
const line = document.querySelector('.graph polyline');
const points = [...line.points].map(({x,y}) => ({x,y}));
let chartFrame;
function playChart() {
  if (reduceMotion.matches || chartFrame || signedIn.hidden) return;
  const start = performance.now();
  function draw(now) {
    const t = reduceMotion.matches || signedIn.hidden ? 1 : Math.min(1, Math.max(0, now - start) / 3200);
    const envelope = Math.sin(t * Math.PI);
    bars.forEach((bar, i) => {
      const shift = 0.25 * envelope * Math.sin(t * 4 * Math.PI - i);
      bar.style.transform = 'scaleY(' + (1 + shift) + ')';
      line.points.getItem(i).y = points[i].y - 150 * shift;
    });
    chartFrame = t < 1 ? requestAnimationFrame(draw) : null;
  }
  chartFrame = requestAnimationFrame(draw);
}
byId('open-portal').addEventListener('pointerenter', playChart);
byId('open-portal').addEventListener('focus', playChart);

// A portal account can be restricted to another workspace. Check the signed-in
// identity before sending it to the Hub. The destination rechecks access as usual.
async function canEnterHub(user) {
  try {
    const token = await user.getIdToken();
    const response = await fetch(bountyConnection.endpoint, {
      method: 'POST', redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(8000),
      headers: {'Content-Type':'application/json', apikey:bountyConnection.anonKey, 'X-Portal-Token':token},
      body: JSON.stringify({action:'hub-access'})
    });
    if (!response.ok) return false;
    const grant = await response.json();
    return grant?.allowed !== false && ['master','alliance_admin','r4'].includes(grant?.role);
  } catch {
    return false;
  }
}

let signInAttempt = 0;
async function showUser(user, animate = false) {
  const attempt = ++signInAttempt;
  if (user) {
    if (returnTarget) {
      location.replace(returnTarget);
      return;
    }
    const authorized = await canEnterHub(user);
    if (attempt !== signInAttempt) return;
    if (authorized) {
      location.replace('./alliance-hub.html#overview');
      return;
    }
  }
  currentUser = user;
  const update = () => {
    entry.hidden = !!user;
    signedIn.hidden = signOutButton.hidden = !user;
    renderTheme();
    renderIdentity();
    report(user ? '' : googleError, !user && !!googleError);
    if (user) playChart();
    if (animate) {
      window.scrollTo(0, 0);
      byId(user ? 'workspace-title' : 'entry-title').focus({preventScroll:true});
    }
  };
  if (animate && document.startViewTransition && !reduceMotion.matches) {
    const root = document.documentElement;
    root.classList.add('switching');
    const transition = document.startViewTransition(update);
    transition.finished.finally(() => root.classList.remove('switching'));
  } else {
    update();
  }
}

function showManualSession(session, animate) {
  if (session.user.leaderEmail) return showUser(manualUser(session), animate);
  if (session.user.role === 'leadership_report') return location.replace('./leadership-report.html');
  if (session.user.role === 'applicant_messenger') return location.replace('./seat-confirmations.html');
  return showUser(manualUser(session), animate);
}

manualForm.onsubmit = async event => {
  event.preventDefault();
  submit.disabled = googleButton.disabled = true;
  report('signing');
  try {
    const requested = remember.checked;
    const session = await loginManual(manualForm.elements.username.value.trim().toLowerCase(), password.value, requested);
    manualForm.reset();
    tabOnly = requested && !session.deviceId;
    await showManualSession(session, true);
  } catch (error) {
    const reason = error.message;
    if (reason === copy.en.invalid) report('invalid', true);
    else if (reason === copy.en.later) report('later', true);
    else if (reason.includes('nova.join1616.com/login.html')) report('member', true);
    else report('retry', true);
  } finally {
    password.value = '';
    showPassword(false);
    submit.disabled = false;
    googleButton.disabled = !googleButton.onclick;
  }
};

byId('check-sheet').onclick = async event => {
  const button = event.currentTarget;
  button.disabled = true;
  const user = currentUser;
  report('checking');
  try {
    const api = createPortalTransport({getIdToken:() => user.getIdToken()});
    const data = await api('connection.check');
    if (user === currentUser) report('connected', false, data.role);
  } catch (error) {
    if (user === currentUser) report(error.message, true);
  } finally {
    button.disabled = false;
  }
};

signOutButton.onclick = async () => {
  signOutButton.disabled = true;
  remember.checked = tabOnly = false;
  try {
    await logoutManual();
    if (googleAuth?.currentUser) await sdk.signOut(googleAuth);
    else showUser(null, true);
  } catch (error) {
    report(explain(error), true);
  } finally {
    signOutButton.disabled = false;
  }
};
function explain(error) {
  switch (error?.code) {
    case 'auth/popup-blocked': return 'blocked';
    case 'auth/popup-closed-by-user': return 'cancel';
    case 'auth/cancelled-popup-request': return 'finish';
    case 'auth/network-request-failed': return 'offline';
    default: return 'retry';
  }
}

// Check for a sign-out in another workspace when navigating back.
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});

submit.disabled = true;
const session = await restoreManualSession();
submit.disabled = false;
if (session) showManualSession(session, false);

// A slow or unavailable Google SDK must not block password sign-in.
function googleUnavailable(message) {
  googleError = message;
  if (!currentUser && !submit.disabled) report(message, true);
}

try {
  const [app, authModule] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js')
  ]);
  sdk = authModule;
  googleAuth = sdk.getAuth(app.initializeApp(firebaseConfig));
  sdk.useDeviceLanguage(googleAuth);
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  sdk.onAuthStateChanged(googleAuth, user => {
    googleButton.disabled = submit.disabled;
    if (getManualSession()) return;
    if (user || currentUser) showUser(user, true);
    else {
      signInAttempt++;
      if (!submit.disabled && !status.classList.contains('status-error')) report('');
    }
  }, error => googleUnavailable(explain(error)));
  googleButton.onclick = async () => {
    googleButton.disabled = submit.disabled = true;
    googleAuth.languageCode = language;
    report('finish');
    try {
      await sdk.setPersistence(googleAuth, remember.checked ? sdk.browserLocalPersistence : sdk.browserSessionPersistence);
      await sdk.signInWithPopup(googleAuth, provider);
    } catch (error) {
      report(explain(error), true);
    } finally {
      googleButton.disabled = submit.disabled = false;
    }
  };
} catch {
  googleUnavailable('offline');
}
