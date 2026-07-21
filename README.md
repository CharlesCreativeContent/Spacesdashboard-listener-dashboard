# Spacesdashboard-listener-dashboard
Makes a dashboard of your listener information

A Chrome extension that captures live stream info and the attendee list while
you're viewing an X (Twitter) Space, then builds a local dashboard of every
session you've captured.

## Install (unpacked)

1. Go to `chrome://extensions`, enable Developer mode.
2. Click "Load unpacked" and select the `extension/` folder.

## Use

1. Open a Space on x.com/twitter.com.
2. Click the extension icon:
   - **Capture now** — grabs the title, status, listener count, and whichever
     attendees are currently rendered on screen.
   - **Capture full attendee list** — additionally auto-scrolls the listener
     panel to pull in attendees X only renders once you scroll to them.
3. Click **Open Dashboard** to browse every captured session, expand attendee
   tables, search across sessions/attendees, and export a session (or
   everything) as JSON/CSV.

Captured data is stored locally via `chrome.storage.local` — nothing is sent
anywhere.

## Notes

X does not expose stable class names, so the content script anchors on
`data-testid`/`aria-label` patterns and text heuristics. If X changes its
Spaces markup, capture may need selector updates in `extension/content.js`.
