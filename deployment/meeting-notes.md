# Leadership → Meeting notes

Open Meeting notes to see the current meeting. Expand the notes for decisions, then choose an owner to narrow the list. The progress count covers the full meeting. Check a task to finish it for everyone or uncheck it to reopen it. Expand Comments on any task, write a note and choose Add comment. Refresh for immediate updates. Visible meetings check once per minute. If another leader changed the same task, review their change before resubmitting.

Apply backend/leadership-meeting.sql before enabling the route. Provision the dated record privately. Never add real notes to static assets. Run tests/leadership-meeting-offline.sql only on a disposable empty database and tests/leadership-meetings-browser.cjs with Playwright. To roll back, revert the UI commit and remove only the leadership-meeting dispatch clause in the current gateway, retaining private records.
