/* Add the browser's own selected-value element so narrow native dropdowns
   can ellipsize. No replacement options, event handlers, or stored values. */
const supportsCustomSelect = typeof CSS !== 'undefined'
  && CSS.supports('appearance', 'base-select')
  && typeof globalThis.HTMLSelectedContentElement === 'function';

if (supportsCustomSelect && document.body?.matches('.hub-page')) {
  const pending = new Set();
  let scheduled = false;

  function enhance(select) {
    if (!select.isConnected || !select.closest('body.hub-page')) return;
    const ownedButton = select.querySelector(':scope > button[data-hub-select-button]');
    if (select.multiple || select.size > 1) {
      ownedButton?.remove();
      return;
    }
    // Respect controls which already provide their own native button markup.
    if (select.querySelector(':scope > button')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.tabIndex = -1;
    button.inert = true;
    button.dataset.hubSelectButton = '';
    button.append(document.createElement('selectedcontent'));
    select.prepend(button);
  }

  function enqueue(select) {
    if (!(select instanceof HTMLSelectElement)) return;
    pending.add(select);
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      for (const item of pending) enhance(item);
      pending.clear();
    });
  }

  function scan(node) {
    if (!(node instanceof Element)) return;
    if (node instanceof HTMLSelectElement) enqueue(node);
    node.querySelectorAll('select').forEach(enqueue);
  }

  document.querySelectorAll('body.hub-page select').forEach(enhance);
  new MutationObserver(records => {
    for (const record of records) {
      if (record.target instanceof Element) enqueue(record.target.closest('select'));
      if (record.type === 'childList') record.addedNodes.forEach(scan);
    }
  }).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['multiple', 'size']
  });
}
