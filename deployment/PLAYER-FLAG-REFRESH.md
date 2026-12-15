# Profile flag refresh

`collect-player-flags.mjs` is a narrow adapter for the `country` field on the public LWServers player snapshot. It uses LWToolkit's supported player read first, then inspects the same response through Toolkit Transport and verifies its hash, identities, population and server. A Toolkit compatibility failure stops collection; it is never retried through a raw-source workaround. Optional missing/null values remain unavailable. Supplied strings are preserved exactly and limited to 32 characters. Source files must stay outside the public checkout.

These are source-reported game profile labels, not verified nationality, residence, timezone or availability. LWServers' `js/flags.js` describes player-entered custom codes and ambiguous values. `UN` is the source's unknown marker. The portal's separate `profileFlagInfo` display policy determines which stored codes have a recognizable flag. Importing an unknown/custom code must not invent a country or overwrite a manually entered country field.

```sh
node deployment/collect-player-flags.mjs TOOLKIT_ROOT PRIVATE_SOURCE_DIR 1575 1636
node deployment/run-player-flag-refresh.mjs PRIVATE_PLAN_JSON PRIVATE_RESULTS_DIR SUPABASE_CLI preview
node deployment/run-player-flag-refresh.mjs PRIVATE_PLAN_JSON PRIVATE_RESULTS_DIR SUPABASE_CLI apply EXACT_REVIEWED_PLAN_DIGEST
```

Build the private plan with `planPlayerFlagRefresh(existing, envelopes)`. Existing rows need only key, revision and a payload projection of `sourceUid`, `deleted`, `status`, `mergedInto`, `profileFlag`, and `fieldSources.profileFlag`; full member data is unnecessary. The planner requires every server in the explicit range. It matches only an existing active exact UID; ambiguous or missing identities never create profiles. Existing flags without matching importer provenance are preserved for review. Later source refreshes require source-owned flags whose recorded source value still matches the current flag and whose generic record confirmation is not older. That confirmation is not a flag measurement date; provenance states the distinction.

Only `payload.profileFlag` and `payload.fieldSources.profileFlag` may change. Existing history, directory importer metadata, player/account fields, member Passports, roster data and applications remain untouched. Normal portal commit receipts audit the change. Apply requires the reviewed digest, which is recalculated from the plan contents. Transactions check exact identity and expected revision, use receipt IDs containing digest, start and actual chunk length, execute deferred triggers before validation, compare the stored payload to the authorized patch, and hash every other stored field and application before/after. Any divergence rolls back the complete chunk. Preview performs those same operations and always rolls back.

Private operator verification should compare aggregate record/application counts and protected hashes, exact saved flags/provenance against the reviewed plan, and response projection/display coverage. Do not commit collected records, import plans, SQL with live values, or result files. Unit tests and the PostgreSQL suite use synthetic data only.
