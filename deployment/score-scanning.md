# Alliance Duel and weekly donations

Open **Scan leaderboard** from the relevant score page. Choose the game date, or the Monday starting the week for weekly scores. Select a portrait recording of one board (up to three minutes per scan) or up to 30 PNG or JPEG images. Use a slow scroll, include the first and last players, and keep the event and score period visible. Video decoding depends on the browser and codec.

The browser compares small samples of the scrolling rows and keeps full frames. It tries denser sampling if the selection would exceed 30 images. For longer recordings, use the start and end fields in seconds and upload in parts. Review the images for private notifications. Tap an image to enlarge it or remove it before upload. The recording stays on the device. **Upload & Match Players** sends only the selected images through the existing private screenshot workflow. Approved images follow the existing archive policy.

Keep the tab open while it reads the images. OCR runs in the browser with Tesseract.js. The first scan downloads the OCR library and language files. This requires no paid AI or OCR account. Existing image storage and network charges can still apply.

Clear matches save automatically. Use **Fix Reading** to check conflicting values, scores read only once, and cases where a lower position appears to have more points. Check the original before choosing a value. In **Details** you can correct a position or clear it if unreadable. Check **All Rows** for matches already saved. Unreadable ranks are optional. A blank score never means zero.

Review the first and last ranks and any gaps against the recording. The range describes this upload alone. A missing rank does not prove a player is missing. Add a screenshot of the skipped section in a new upload if needed. Uploading a different score for a previously saved player may require a manual correction. No rank, score or attendance is inferred from the gap.

## Tool uploads (automatic)

A desktop tool can upload the in-game lists directly with a personal upload key (created in the PvP planner under "Tool connection"). Lists arrive with exact player IDs, so no OCR or name matching is needed, and they are published straight away:

- **Alliance Duel day** (`daily_rank`, day 1–6 = Monday–Saturday of the upload week, server time) → VS day scores of that alliance. Opponent lists work too.
- **Weekly donations** (`donation_weekly_rank`) → the NvSP weekly donation total (Monday), current NvSP members on 1616 only.

How it decides:
- Players are matched by game ID (portal player key or `sourceUid`). Unknown IDs are skipped and counted.
- A newer upload of the same list replaces older tool values. An older upload is ignored.
- A value saved from screenshots or the editor is replaced only by a higher tool value (scores only grow during a period). Equal values stay as they are.
- Tool batches are named `tool-<metric>-<period>-<date>-<alliance>` (no screenshots, no Drive archive). Each import is logged in `hub_audit` (`tool-score-import`).

Screenshot import and the score editors work as before. The VS week total and daily donations are stored in the upload inbox but are not published.
