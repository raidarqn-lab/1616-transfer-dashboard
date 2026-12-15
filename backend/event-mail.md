# NvSP event history

Apply `supabase/migrations/20261215070000_nvsp_event_history.sql` before releasing the Hub. Planning → Events reads the history through the existing private leadership route. The original Siege route remains available for scored events without mail coverage. Historical imports do not change membership, AVR, penalties or reviewed Siege results.

## Import

Use an authorized database connection and bind a JSON array as parameter 1. Never commit an export or ship private player data as a browser asset.

```sql
select nova_evidence_private.import_event_mail($1::jsonb);
```

Each entry contains `mail` (32-character lowercase source mail UID), `kind` (mg or siege), `received` (ISO timestamp with zone), `day` (mail date in UTC−02), `count`, `total`, `rows` and, for Siege, `stronghold`. Use only completed NvSP alliance reports. Use the same source mailbox on subsequent imports. Compare the date and results before loading evidence from another recipient, since mail identifiers may differ.

All rows require a text `player_uid`, a `player_name` and a one-based `source_rank`. Preserve any available `power` and `level`. For MG send integer `damage`, `attacks` and `mvp` (0 or 1). For Siege send `power` and `wave` (0 through 20). Set the header total to the sum of damage or waves. A recorded zero is a result. Leave missing players out.

The import validates rank coverage, UIDs and totals and rejects conflicting retries. Review rejected reports separately. Only an unambiguous current NvSP UID match creates a profile link. Earlier names remain searchable. The history displays mail timestamps in server time and never derives event starts from them.
