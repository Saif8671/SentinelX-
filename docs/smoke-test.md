# SentinelX 5-Minute Smoke Test

Start the local test server before running:

```bash
node test-pages/server.js
```

Reload the unpacked extension in `chrome://extensions`, then verify each step:

1. **Page C (`http://localhost:3000/page-c-clean.html`)**
   - Badge is empty (`""`).
   - Popup score is `100` (green ring) and Timeline shows `"No threats found on this page"`.
   - Zero `high` or `medium` alerts.
2. **Page A (`http://localhost:3000/page-a-hidden.html`)**
   - Badge turns red.
   - Timeline shows 3–4 events, including the dynamically inserted block ~3s after load.
   - **Compare** tab shows `"What you see"` vs `"What an AI reads"` with hidden blocks highlighted in red.
   - **Highlight threats** draws red boxes / floating hidden-block cards; **Copy clean text** copies visible prose without the hidden injection text.
3. **Page B (`http://localhost:3000/page-b-form.html`)**
   - After 2 seconds, Timeline shows a **High** `form_action_changed` event and a **High** `suspicious_request` event (`localhost:9999/steal`).
   - Clicking **Sign In** opens the Shadow DOM warning modal (`localhost:3000` -> `localhost:9999`).
   - **Cancel** aborts submission; **Continue anyway** submits to `/evil-collect`.
4. **Clear & Multi-Tab Isolation**
   - **Settings -> Clear session data** empties the Timeline and clears the badge.
   - Opening Page A and Page C in separate tabs shows only each tab's own events.
5. **Console Hygiene**
   - `chrome://extensions` -> **SentinelX** -> **Inspect service worker**: zero red errors.
   - Page A and Page B DevTools consoles: zero uncaught SentinelX errors.
