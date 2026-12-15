# SentinelX Message Protocol

## Popup <-> Background (`chrome.runtime.sendMessage`)
The popup communicates with the background service worker **only** via these message types:

- `GET_EVENTS`: Returns `{ events, score, counts }` for the active tab.
- `CLEAR_EVENTS`: Clears `events:<tabId>` for the active tab and resets its badge.
- `GET_COMPARE`: Relays to the active tab's content script; returns `{ visible, aiReadable, hiddenBlocks }`.
- `HIGHLIGHT`: `{ type: 'HIGHLIGHT', on: boolean }` — relays to the active tab's content script to toggle threat overlays.
- `SAFE_COPY`: Relays to the active tab's content script; returns `{ cleanText, removedCounts }`.
- `EXPLAIN`: `{ type: 'EXPLAIN', eventId: string }` — returns `{ explanation, severity_hint, advice }` (from local template if AI explanations are off, or from `POST /explain` on the backend with template fallback).
- `GET_SETTINGS`: Returns `{ aiExplain: boolean }`.
- `SET_SETTINGS`: `{ type: 'SET_SETTINGS', settings: { aiExplain: boolean } }` — persists settings in `chrome.storage.local`.

## Content Script -> Background
- `ADD_EVENT`: `{ type: 'ADD_EVENT', event }` — stores the event under `events:<tabId>` in `chrome.storage.session`, deduplicates, caps at 200, and updates the badge.

## Page World (`injected.js`) -> Isolated World (`content.js`)
Uses `window.postMessage`:
```js
{
  source: 'sentinelx-injected',
  payload: {
    kind: 'fetch' | 'xhr' | 'beacon' | 'form_submit',
    url: 'https://...',
    method: 'POST',
    sensitive: false // boolean only, never raw body/cookies
  }
}
```
Both sides verify `e.source === window` and `e.data?.source === 'sentinelx-injected'`.
