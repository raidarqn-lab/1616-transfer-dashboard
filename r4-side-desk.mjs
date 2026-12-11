import {renderResponsibilityLinks} from './r4-role-links.mjs?v=1';
import {renderResponsibilityDuties} from './r4-duty-format.mjs?v=1';
// Read-only directory navigation. Assignment editing and persistence stay in the board module.
const categorySymbols = ['shield', 'layers', 'shield', 'megaphone', 'calendar', 'target', 'train', 'layers', 'layers'];
const categoryNames = ['Leadership & diplomacy', 'Recruitment & transfers', 'Member experience & development', 'Communications & administration', 'Season planning & operations', 'PvP & competitive events', 'Trains & cooperative events', 'Performance & accountability', 'Other responsibilities'];
const shortNames = ['Leadership & diplomacy', 'Recruitment & transfers', 'Member experience', 'Communications & admin', 'Season planning', 'PvP & competitive events', 'Trains & events', 'Performance', 'Other responsibilities'];
const el = (tag, text, className) => {const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node;};
function categoryIcon(name) {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#' + (categorySymbols[categoryNames.indexOf(name)] || 'layers')); icon.append(use);
  const wrap = el('span', undefined, 'responsibility-desk-icon'); wrap.append(icon); return wrap;
}

export function renderResponsibilityDesk({directory, groups, selectedCategory, selectedTitle, memberIdentity, onSelect, openArea}) {
  const layout = el('div', undefined, 'responsibility-side-desk');
  const nav = el('nav', undefined, 'responsibility-desk-nav'); nav.setAttribute('aria-label', 'Responsibility categories');
  const list = el('section', undefined, 'responsibility-desk-list'); list.id = 'responsibility-desk-list';
  const detail = el('aside', undefined, 'responsibility-desk-detail'); detail.id = 'responsibility-task-detail';
  detail.setAttribute('aria-label', 'Responsibility details'); detail.setAttribute('aria-live', 'polite'); detail.setAttribute('aria-atomic', 'true');
  const categories = new Map(), tasks = new Map();
  let active = groups.find(g => g.name === selectedCategory) || groups[0];
  function showDetail(item, animate = false) {
    onSelect(active.name, item || null);
    tasks.forEach((button, record) => {button.setAttribute('aria-pressed', String(record === item));button.setAttribute('aria-expanded', String(record === item));});
    detail.replaceChildren(); detail.classList.toggle('is-open', !!item);
    if (!item) {const empty = el('div', undefined, 'responsibility-desk-empty');empty.append(el('h3', 'Who can help?'), el('p', 'Select a responsibility to see its owner, backup and scope.'));detail.append(empty);return;}
    const content = el('div', undefined, 'responsibility-desk-content');
    const top = el('div', undefined, 'responsibility-desk-detail-top');
    const close = el('button', '×', 'responsibility-desk-close'); close.type = 'button'; close.setAttribute('aria-label', 'Close responsibility details');
    close.onclick = () => {showDetail(null); tasks.get(item)?.focus();};
    top.append(el('span', active.name, 'responsibility-desk-kicker'), close);
    const title = el('h3', item.title); title.id = 'responsibility-detail-title';
    const contact = el('div', undefined, 'responsibility-desk-contact'); contact.append(el('span', 'Talk to', 'responsibility-desk-label'));
    contact.append(item.lead?.trim() ? memberIdentity(item.lead) : el('strong', 'Unassigned', 'responsibility-desk-unassigned'));
    content.append(top, title, contact, el('h4', 'What they handle'), renderResponsibilityDuties(item.duties));
    const related=renderResponsibilityLinks(item.title,{openArea});if(related)content.append(related);
    if (item.cadence) content.append(el('h4', 'When'), el('p', item.cadence));
    const backup = el('div', undefined, 'responsibility-desk-backup'); backup.append(el('span', 'Backup contact'), el('strong', item.backup?.trim() || 'Unassigned'));content.append(backup);detail.append(content);
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) content.classList.add('is-entering');
  }
  function chooseCategory(group, preferredTitle, animate = false) {
    active = group;
    categories.forEach((button, record) => button.setAttribute('aria-pressed', String(record === group)));
    list.replaceChildren();tasks.clear();list.setAttribute('aria-label', group.name);
    const heading = el('div', undefined, 'responsibility-desk-list-heading');const title = el('h3', group.name);title.id = 'responsibility-desk-heading';
    heading.append(categoryIcon(group.name), title, el('span', String(group.items.length), 'responsibility-desk-count'));list.append(heading);
    const labels = el('div', undefined, 'responsibility-desk-columns');labels.setAttribute('aria-hidden', 'true');labels.append(el('span', 'Responsibility'), el('span', 'Talk to'));list.append(labels);
    const rows = el('div', undefined, 'responsibility-desk-rows');
    for (const item of group.items) {
      const button = el('button', undefined, 'responsibility-desk-task');button.type = 'button';button.setAttribute('aria-controls', detail.id);
      const owner = el('span', undefined, 'responsibility-desk-owner');
      if (item.lead?.trim()) owner.append(memberIdentity(item.lead)); else {owner.textContent = 'Unassigned';owner.classList.add('is-unassigned');}
      button.append(el('span', item.title, 'responsibility-desk-task-title'), owner);
      button.onclick = () => {showDetail(item, true);if (matchMedia('(max-width: 760px)').matches) detail.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest'});};
      tasks.set(item, button);rows.append(button);
    }
    list.append(rows);showDetail(group.items.find(item => item.title === preferredTitle) || group.items[0], animate);
  }
  for (const group of groups) {
    const button = el('button', undefined, 'responsibility-desk-category');button.type = 'button';button.setAttribute('aria-controls', list.id);button.setAttribute('aria-label', `${group.name} · ${group.items.length} ${group.items.length === 1 ? 'responsibility' : 'responsibilities'}`);
    button.append(categoryIcon(group.name), el('span', shortNames[categoryNames.indexOf(group.name)] || group.name, 'responsibility-desk-category-name'), el('span', String(group.items.length), 'responsibility-desk-count'));
    button.onclick = () => chooseCategory(group, null, true);categories.set(group, button);nav.append(button);
  }
  layout.append(nav, list, detail);directory.append(layout);chooseCategory(active, selectedTitle);
}
