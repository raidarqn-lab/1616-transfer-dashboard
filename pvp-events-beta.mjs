// PvP Events (Beta): embeds the separate NvSP Draft tool (Canyon Storm / Desert Storm line-up planning)
// inside the Alliance Hub. The tool runs on its own host with its own sign-in and database;
// nothing entered there is stored in the Alliance Hub. The tool only allows framing from portal.join1616.com.
export const PVP_BETA_ORIGIN = 'https://nvsp-draft.novapvp.workers.dev';
export const PVP_BETA_URL = PVP_BETA_ORIGIN + '/?embed=1#/board';
// The sandbox keeps the tool's own origin (needed for its sign-in storage) but grants no top-navigation:
// the embedded tool can never redirect the Hub. Cross-origin isolation already keeps it away from Hub data.
export const PVP_BETA_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals';

export function pvpBetaMarkup() {
 return '<div class="pvp-beta-banner" role="note">'
  + '<span class="pvp-beta-tag">BETA</span>'
  + '<p><strong>Embedded from an external site.</strong> NvSP Draft is a separate tool with its own sign-in. '
  + 'Data entered here is not saved in the Alliance Hub.</p>'
  + '<a class="pvp-beta-open" href="' + PVP_BETA_URL.replace('?embed=1', '') + '" target="_blank" rel="noopener noreferrer">Open in new tab ↗</a>'
  + '</div>'
  + '<div class="pvp-beta-frame"><p class="pvp-beta-loading" role="status">Loading PvP Events…</p>'
  + '<iframe title="PvP Events (Beta) — NvSP Draft" src="' + PVP_BETA_URL + '" sandbox="' + PVP_BETA_SANDBOX + '" '
  + 'allow="clipboard-write; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
}

export function setupPvpEventsBeta() {
 if (!document.querySelector('link[data-pvp-beta]')) {
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = './pvp-events-beta.css?v=portal-theme-1'; css.dataset.pvpBeta = '';
  document.head.append(css);
 }
 const section = document.createElement('section');
 section.className = 'hub-section pvp-beta-section'; section.dataset.section = 'pvp'; section.hidden = true;
 section.innerHTML = pvpBetaMarkup();
 const frame = section.querySelector('iframe');
 frame.addEventListener('load', () => section.classList.add('pvp-beta-ready'), { once: true });
 document.querySelector('main>footer').before(section);
}
