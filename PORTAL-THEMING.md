# Portal design system

`hub-theme.css` owns the two colour palettes, shared control states, focus treatment and toggle appearance. `hub-theme.js` applies the stored preference before paint and handles the header switch. The dark palette uses the navy/cyan colours of NvSP Draft (PvP Beta). The light palette uses the portal's cream/teal/gold branding.

Use semantic `--portal-*` values: canvas, surface, raised, input, selected, text, muted, accent, primary/on-primary, border/control-border, and success/warning/danger with their paired surfaces. Never use a text token for a background. Keep primary foreground and background together. Keep component geometry in its component stylesheet; the shell layout lives in `hub-layout.css`. The former draft and Season 5 theme layers are no longer loaded by the portal.

Legacy `--hub-*` names are compatibility aliases. Shared CSS can retain its original colour as the fallback in `var(--portal-token, original-colour)` so another site using the component keeps its existing appearance. Prefer these tokens in new work. Use currentColor for SVG interface icons; illustrations, player photos and downloadable posters keep their own colours.

The preference is stored under `nova-portal-theme`, synchronizes across tabs, and dispatches `nova-theme-change` with `{theme}`. Unsupported View Transitions fall back to an immediate update. Reduced-motion users get an immediate update.

## Coverage and verification

`portal-style-sources.json` inventories both initial and lazy-loaded stylesheets. `deployment/portal-theme-audit.mjs` follows module references from alliance-hub.html and checks stylesheet coverage plus inline UI styles. The Portal theme consistency workflow tests palette contrast and theme behaviour and rejects fixed colours outside token fallbacks. Run `node --test tests/portal-theme.test.mjs` before changing the palette. Review actual hover, selected, disabled and validation states in both modes, as palette tests alone cannot prove a component pairs its colours correctly.

The cross-origin NvSP Draft iframe owns its styling and sign-in. The portal styles its surrounding shell, but cannot recolour the embedded application's document. Synchronizing that app requires a corresponding change in its own repository. Exported images, PDFs and roster bookmarklets deliberately retain their standalone palettes.
