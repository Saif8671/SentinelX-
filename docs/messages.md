# SentinelX Message Protocol

## Popup <-> Background (`chrome.runtime.sendMessage`)
The popup communicates with the background service worker **only** via these message types (Master Guide Section 17.2):

- `GET_EVENTS`: `{ type: 'GET_EVENTS' }` -> `{ events, score }` (plus `counts`, `tabId`).
- `CLEAR_EVENTS`: `{ type: 'CLEAR_EVENTS' }` -> `{ ok: true }`.
- `GET_COMPARE`: `{ type: 'GET_COMPARE' }` -> `{ visible, aiReadable, hiddenBlocks, truncated, commentsCount }`.
- `HIGHLIGHT`: `{ type: 'HIGHLIGHT', on: boolean }` -> `{ ok: true, count }`.
- `SAFE_COPY`: `{ type: 'SAFE_COPY' }` -> `{ cleanText, removed: { hiddenBlocks, invisibleChars, comments } }`.
- `EXPLAIN`: `{ type: 'EXPLAIN', eventId: string }` -> `{ explanation, severity_hint, advice, source }` (`source`: `'template' | 'backend'`).
- `GET_SETTINGS`: `{ type: 'GET_SETTINGS' }` -> `{ aiExplain, allowlist, highlight, pasteGuard, networkPolicy, blockedDomains }`.
- `SET_SETTINGS`: `{ type: 'SET_SETTINGS', settings }` -> `{ ok: true, settings }`.

## Content Script -> Background
- `ADD_EVENT`: `{ type: 'ADD_EVENT', event }` -> `{ ok: true }`. Background validates `sender.id === chrome.runtime.id` and `sender.tab.id`, deduplicates, caps at 200, and updates the badge.
- `SPA_NAVIGATE`: `{ type: 'SPA_NAVIGATE', page }` -> `{ ok: true }`. Sent by `content.js` on top-frame SPA route changes and handled by `background.js`.

## Additional Background Handler
- `AUDIT_EXTENSIONS`: handler exists; no caller found in the extension UI.

## Page World (`injected.js`) -> Isolated World (`content.js`)
Uses `window.postMessage`:
```js
{
  source: 'sentinelx-injected',
  payload: {
    kind: 'request' | 'form_submit',
    api: 'fetch' | 'xhr' | 'beacon' | 'submit' | 'requestSubmit' | 'websocket' | 'eventsource',
    url: 'https://...',
    action: 'https://...', // for form_submit
    method: 'POST',
    sensitive: false // boolean only, never raw body/cookies
  }
}
```
Both sides verify `e.source === window` and `e.data?.source === 'sentinelx-injected'`.
Note: This bridge is demo-grade and spoofable by page scripts running in `MAIN` world; `content.js` validates payload shapes and rate-limits to 50 signals/second.
