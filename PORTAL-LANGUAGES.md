# Portal languages

All seven translated interface catalogs cover the source-copy inventory and pass placeholder validation. The header selector offers all eight application languages, including English. Machine-generated wording has terminology overrides; further language-quality improvements follow the same reviewed publishing process below.

The Alliance Hub offers the eight 1616 application languages: English, Spanish, Portuguese, French, Arabic, Vietnamese, Korean, and German. `hub-i18n-core.mjs` owns the supported-language registry. The header selector persists `nova-portal-language`; browser language is used only before an explicit selection. Arabic sets `lang="ar"` and `dir="rtl"`.

`locales/hub/source.json` is the source-copy catalog. Each other language has a bundled JSON dictionary. There is no translation network service at runtime: no player records, input, or page contents leave the portal. Initial static-copy translations were generated with the user's authorization, then reviewed for key terminology and placeholders. Longer seeded R4 descriptions were translated locally.

The translation layer preserves original text in weak maps, observes newly rendered sections and dialogs, and translates text nodes and accessible descriptions without rebuilding controls. It freezes implicit option values before translating captions. It never translates inputs, editable notes, code, or content marked `translate="no"` / `data-i18n-preserve`. Mark player identities and arbitrary member-authored content explicitly. Never use a visible label as an internal state key; use a stable value or data attribute.

Dynamic messages use `⟦0⟧` placeholders, which preserve values and may reorder between languages. Add explicit singular/plural templates instead of combining translated nouns with English suffixes. Use `window.NovaHubI18n?.t(text) || text` for generated copy outside ordinary text nodes, such as the train-message textarea. Keep member-entered reasons and names intact. Native confirmation messages use the selected language without changing their return values or prompt defaults.

Published member guides already contain all eight translations. They follow the hub language and retain their own guide-language control. The alliance-guideline editor keeps its content-language selection separate from the interface language; its existing publishing check still requires all eight translations.

## Changing interface copy

1. Add or revise the source strings and templates in `locales/hub/source.json` and every language file. Preserve placeholder identities and game/server names. Review generated text for meaning and terminology.
2. Check the affected screen in English, the changed languages, and Arabic; include dark/light mode, dialogs, long labels, keyboard access, and mobile width. Verify submitted values and player identities are unchanged.
3. Run `node --test tests/hub-i18n.test.mjs` and relevant feature tests.
4. After reviewing the changed modules for new copy, run `node deployment/portal-language-audit.mjs --record-review`, then `node deployment/portal-language-audit.mjs`.
5. Submit through the normal reviewed branch/PR/merge process. Bump the language-pack cache version when changing deployed catalogs.

CI checks dictionary completeness, placeholders, and the inventory of portal modules, including lazy features. A changed or newly imported module requires an explicit translation review. The source-inventory gate is a review requirement, not proof of translation quality or exhaustive runtime coverage.

The cross-origin PvP Beta iframe is a separate application. It needs its own language implementation; the portal cannot translate or restyle its private document. Arbitrary announcements and member-authored text retain their authored language unless their publishing workflow supplies translated versions. Interface catalogs do not silently translate or overwrite those records.
