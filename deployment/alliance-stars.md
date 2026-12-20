# NvSP Alliance Stars

Each ceremony is stored once in the private Supabase tables. The hub and player history read the same records through the existing leadership gate. No scores, train turns or rating settings are written.

## Weekly recording

1. Review the result cards in the recording. Record the event number, source SHA-256, and the Monday of the server week. Use a null Monday for an unknown week. Set the estimated flag when the date comes from matching other reports.
2. Match each player to the portal key, checking the event roster and dated aliases for changed names. Retain the name shown at the ceremony. Resolve any ambiguity before importing. Keep identifying data and the recording out of the repository.
3. For each result supply an object with award, slot, key, label, result and sec. Use the category IDs from alliance-stars.mjs. Slot 1 is the award winner. Slots 2 and 3 describe other players in display order. Store their actual values, even when tied. For arena and duel use the displayed rank. Store raw integers for points, damage and other metrics. Use the video timestamp in seconds for sec.
4. Check winner count against the ceremony total. From an authorized database session, bind these values to the private function below in one transaction. A duplicate event, duplicate recording, invalid player or missing slot aborts the import.

```sql
select nova_evidence_private.import_stars($1::integer,$2::date,$3::boolean,$4::text,$5::jsonb);
```

5. Verify the number of featured players, winners and results. Check a player with multiple awards in the portal. Existing ceremonies remain available from the event selector.

## Passive Scout updates

The private stats publisher accepts an Alliance Star calendar, ceremony results and winner-only history. The authenticated report retains reviewed recordings, and uses the game calendar to verify event weeks in server time. Event numbers are edition numbers. A date in the calendar is insufficient to infer any winner. The picker and train award suggestions only use editions with results.

The detail view distinguishes winners, other featured players and unlinked historical names. A unique active match by game UID enables the profile link. Ambiguous or missing matches stay unlinked. Calendar and award records are confined to the private Hub. Keep all player data out of the site and fixtures.

Run the reports browser fixture with local Playwright and Chrome. It intercepts all page requests and uses fictitious events and identities.
