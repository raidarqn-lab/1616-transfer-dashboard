# Publishing member rules

The Passport reads published general rules directly from `public.published_alliance_rules('NvSP')`. Publishing all nine NvSP languages in Alliance rules & guidelines updates both the shareable page and the Passport. Saving a draft keeps it private. Bahasa Indonesia uses code `id` in Passport preferences, rules and member guides. Other alliances retain their existing publication requirements.

`member-guides.json` is the single published source for train and DS/CS member rules in all nine NvSP languages. The portal Rules tab and the Passport both fetch this file without a persistent cache. Edit it in the same PR as a policy change; merging and deploying the portal publishes the update to members without a second Passport release. Do not add another runtime copy to the Passport.

The train Awards cooldown is read from the current scheduler setting via `published_member_rule_settings()`. `{cooldownDays}` is substituted in every language. Saving that setting updates the member guide automatically. No roster or other private configuration is exposed.

The Passport rechecks on opening a guide, returning to the page and every minute while visible. It also rebuilds rule search results. Failed requests show a translated retry message instead of silently substituting an obsolete bundled guide.

For policy changes, update all nine translations together. CI checks coverage, translation changes and the reviewed policy fingerprints in `member-rule-policy.json`. Review the effect of changed scheduler or DS/CS logic on member guidance before updating those fingerprints. Pure refactors may keep the wording, with that reason explained in the PR. Portal-only scheduler instructions remain under “Scheduler controls & leadership notes.”

Train schedule publication remains the existing Review & publish action; private schedule drafts and R4 handoff notes do not become public rules.
