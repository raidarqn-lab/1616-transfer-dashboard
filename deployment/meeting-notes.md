# Leadership → Meeting notes

Choose Find a meeting and search by title or date. Copy link shares the selected meeting with signed-in NvSP leadership only. The newest meeting opens first. Review the action items beside the notes. On a phone, choose Read notes to jump to the topics. Select a topic to expand it.

Choose an owner and task status to narrow the list. Progress covers the whole meeting. Check a task to finish it for everyone or uncheck it to reopen it. Open Comments on any task, write a note and choose Add comment. Refresh for immediate updates. Visible meetings check once per minute. If a leader changes a task while you write, review the current record before resubmitting. Drafts stay in this tab while switching meetings and clear on reload or session change.

Choose New meeting. Enter a title, the server date and start and end times on the server clock (UTC−2). An earlier end time means the meeting ended the following day. Add a topic and its notes, a task with its owner and deadline, or both. Separate joint owners with “ & ” to include the task in both filters. Add more rows as needed. Review the entry before choosing Save meeting. The record is then visible to authorized leaders. Saved minutes and assignments are read-only. Use comments for follow-up.

## Maintenance

Apply backend/leadership-meeting.sql before backend/leadership-meeting-history.sql. Never add real notes to static assets. Run tests/leadership-meeting-history-offline.sql only on a disposable empty database and tests/leadership-meetings-browser.cjs with Playwright. To roll back the interface, revert the history UI commit and keep the new tables and private records. If the previous client must be restored, pin its reads to the original meeting before further use.
