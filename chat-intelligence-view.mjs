import {node, literal, action, icon, heading, bar} from './hub-reports.mjs?v=1';
import {instant} from './chat-deadline.mjs?v=1';

const mounted = new WeakMap();
const box = cls => node('div', null, cls);
const labels = t => ({
  active:t('Active'), expired:t('Expired'), clear:t('No deadline'), unknown:t('Unknown'),
  history:t('History'), all:t('All')
});

function command(id, text, click, glyph) {
  const button = action(text, click, 'ci-command');
  button.dataset.ciAction = id;
  if (glyph) button.prepend(icon(glyph));
  return button;
}

// Keep controls mounted through typing, refreshes and slow page changes.
function mount(root, locale, actions) {
  const {t} = actions;
  const view = {actions, locale, fields:{}, tabs:{}, report:box('hub-report ci-report')};
  const title = node('h1',t('Chat Ban Intelligence'));
  const mast = heading('players',t('Leadership'),title,node('p',t('Reported deadlines do not confirm enforcement.')));
  const panel = box('report-card ci-panel');
  const filters = box('ci-filters');
  for (const [key, name] of [['server',t('Server')],['alliance',t('Alliance')],['query',t('Player')]]) {
    const label = node('label',name);
    const field = view.fields[key] = node('input');
    field.type = 'search';
    field.autocomplete = 'off';
    field.maxLength = key === 'query' ? 120 : 80;
    if (key === 'server') field.inputMode = 'numeric';
    field.placeholder = key === 'query' ? t('Player name or exact UID') : t('All');
    if (key === 'query') {
      field.title = field.placeholder;
      field.setAttribute('aria-description',field.placeholder);
    }
    field.dataset.ciFilter = key;
    function apply() {
      if (key === 'server') {
        const value = field.value.normalize('NFKC').trim().replace(/^#\s*/, '')
          .replace(/[٠-٩۰-۹]/g, digit => digit.charCodeAt(0) & 15).replace(/^0+/, '');
        if (value && !/^[1-9]\d{0,5}$/.test(value)) {
          field.value = view.server;
          return;
        }
        if (field.value !== value) field.value = value;
      }
      view.actions.filter(key,field.value);
    }
    field.oninput = e => { if (!e.isComposing) apply(); };
    field.oncompositionend = apply;
    label.append(field);
    filters.append(label);
  }
  filters.append(command('reset',t('Reset'),() => view.actions.reset(),'reset'));
  const statuses = box('ci-statuses');
  statuses.setAttribute('role','group');
  statuses.setAttribute('aria-label',t('Status'));
  for (const [key, name] of Object.entries(labels(t))) {
    const tab = view.tabs[key] = action(null,() => view.actions.filter('status',key));
    tab.dataset.ciStatus = key;
    tab.append(node('span',name),literal('strong'));
    statuses.append(tab);
  }
  view.coverage = box('ci-coverage');
  view.updated = box('ci-updated');
  view.refresh = command('retry',t('Refresh'),() => { if (!view.loading) view.actions.retry(); },'reset');
  const strip = box('ci-strip');
  strip.append(view.coverage,view.updated,view.refresh);
  view.summary = box('ci-summary');
  view.summary.setAttribute('role','status');
  view.summary.tabIndex = -1;
  view.list = box('ci-list');
  view.pager = box('ci-pager');
  for (const [id,step,name] of [['previous',-1,t('Previous')],['next',1,t('Next')]]) {
    const button = view[id] = command(id,name,() => {
      if (button.getAttribute('aria-disabled') === 'true') return;
      view.summary.focus({preventScroll:true});
      view.summary.scrollIntoView({block:'start'});
      view.actions.page(view.page+step);
    },id);
    view.pager.append(button);
  }
  panel.append(filters,statuses,strip,view.summary,view.list,view.pager,
    node('p',t('No deadline means a zero or conflicting reading. Unknown means no matching reading.'),'ci-note'));
  view.report.append(mast,panel);
  root.replaceChildren(view.report);
  mounted.set(view.report,view);
  return view;
}

function playerRow(row, {t,profile}, stamp, statuses, expanded) {
  const item = node('article',null,'ci-row');
  const line = box('ci-line');
  const player = action(null,() => profile(row.key),'ci-player');
  player.dataset.ciProfile = row.key;
  const identity = box('ci-identity');
  identity.append(literal('bdi',row.name),literal('small','#'+row.server+(row.alliance?' · '+row.alliance:'')));
  player.append(identity,icon('next'));
  const status = node('span',statuses[row.status],'ci-state');
  status.dataset.state = row.status;
  const date = (label,value) => {
    const cell = node('div',null,'ci-date');
    cell.append(node('small',label),stamp(value));
    return cell;
  };
  line.append(player,status,date(t('Ends'),row.endsAt),date(t('Last observed'),row.observedAt));
  item.append(line);
  if (row.history?.length) {
    const details = node('details');
    details.dataset.ciHistory = row.key;
    details.open = expanded.has(String(row.key));
    const summary = node('summary',t('History'));
    summary.append(icon('down'));
    details.append(summary);
    if (row.historyTruncated) details.append(node('small',t('Latest 30')));
    for (const record of row.history) {
      const entry = box('ci-entry');
      entry.append(date(t('First observed'),record.firstSeenAt), date(t('Last observed'),record.lastSeenAt),
        date(t('Ends'),record.endsAt));
      if (record.clearedAt) entry.append(date(t('Cleared'),record.clearedAt));
      if (record.revisedAt) entry.append(date(t('Revised'),record.revisedAt));
      details.append(entry);
    }
    item.append(details);
  }
  return item;
}

export function unmountChatIntelligence(root) {
  mounted.delete(root.firstElementChild);
  root.replaceChildren();
}

export function renderChatIntelligence(root, state, actions) {
  const {t} = actions;
  const {locale,filters,loading,error,denied} = state;
  const data = state.data;
  if (denied || data?.allowed === false) {
    mounted.delete(root.firstElementChild);
    root.replaceChildren(node('p',t('Access denied'),'ci-notice'));
    return;
  }
  let view = mounted.get(root.firstElementChild);
  if (!view || view.locale !== locale) view = mount(root,locale,actions);
  view.actions = actions;
  view.server = filters.server || '';
  const {list,summary,coverage,updated,refresh,pager} = view;
  const number = new Intl.NumberFormat(locale).format;
  const date = new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'});
  const stamp = value => {
    const ms = instant(value);
    if (!Number.isFinite(ms)) return literal('span','—');
    const time = literal('time',date.format(ms));
    time.dateTime = value;
    return time;
  };
  for (const [key,input] of Object.entries(view.fields)) {
    const value = String(filters[key] ?? '');
    if (input.value !== value) input.value = value;
  }
  const counts = data?.counts;
  const total = counts && counts.active + counts.expired + counts.clear + counts.unknown;
  for (const [key,button] of Object.entries(view.tabs)) {
    button.setAttribute('aria-pressed',String(key === filters.status));
    const value = key === 'all' ? total : counts?.[key];
    button.lastChild.textContent = value == null ? '' : number(value);
  }
  coverage.replaceChildren(node('span',t('Directory coverage')));
  if (counts) {
    const seen = total-counts.unknown;
    const percent = new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:1});
    coverage.append(literal('strong',total ? percent.format(seen/total) : '—'),bar(seen,total),
      literal('bdi',number(seen)+' / '+number(total)));
  }
  updated.replaceChildren(node('span',t('Updated')),stamp(data?.asOf));
  refresh.replaceChildren(icon('reset'),node('span',error?t('Retry'):t('Refresh')));
  view.loading = !!loading;
  refresh.setAttribute('aria-disabled',String(view.loading));
  summary.replaceChildren();
  if (loading || error) summary.append(node('span',loading?t('Loading'):t('Unable to load the report.'),'ci-notice'));
  if (data) {
    const range = data.total ? number(data.offset+1)+'–'+number(data.offset+data.rows.length)+' / ' : '';
    const scope = node('span',labels(t)[filters.status]+' · ');
    scope.append(literal('bdi',range+number(data.total)));
    summary.append(scope,node('span',t('Local time')));
  }
  list.setAttribute('aria-busy',String(!!loading));
  view.page = data ? Math.floor(data.offset/data.limit)+1 : 1;
  pager.hidden = !data || data.total <= data.limit;
  view.previous.setAttribute('aria-disabled',String(!!loading || view.page <= 1));
  view.next.setAttribute('aria-disabled',String(!!loading || !data || data.offset+data.limit >= data.total));
  if (data && view.displayed === data) return;
  view.displayed = data;
  const expanded = new Set([...list.querySelectorAll('details[open]')].map(d => d.dataset.ciHistory));
  if (data?.rows.length) {
    const statuses = labels(t);
    const focused = document.activeElement;
    const key = list.contains(focused) && focused?.dataset.ciProfile;
    const history = list.contains(focused) && focused?.parentElement?.dataset.ciHistory;
    list.replaceChildren(...data.rows.map(row => playerRow(row,actions,stamp,statuses,expanded)));
    if (list.isConnected && (key || history)) {
      const target = key ? [...list.querySelectorAll('[data-ci-profile]')].find(b => b.dataset.ciProfile === key)
        : [...list.querySelectorAll('details')].find(d => d.dataset.ciHistory === history)?.firstChild;
      (target || summary).focus({preventScroll:true});
    }
  } else if (loading) {
    list.replaceChildren(...Array.from({length:4},() => box('ci-skeleton')));
  } else {
    list.replaceChildren(node('p',error?'':t('No matching players'),'ci-notice'));
  }
}
