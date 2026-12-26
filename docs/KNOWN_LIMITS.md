# SentinelX Known Limits

SentinelX is a **detection and warning tool** for supported browser scenarios, not a complete sandbox or network firewall.

## Hidden-Text & DOM Inspection Limits
| Technique | Status | Notes |
|---|---|---|
| `display: none`, `visibility: hidden`, `opacity: 0`, `font-size < 2px`, offscreen (`< -1000px`), `clip` / `clip-path`, `zero-size + overflow: hidden`, `text-matches-background` (solid colors within RGB +/-8) | **Detected** | Flagged in Timeline, Compare, and Highlight |
| Open Shadow DOM & multi-`<span>` payloads | **Detected** | `scanPage` traverses open `shadowRoot`s and groups by hidden ancestor |
| `aria-label` / `alt` / `title` | **Detected & Compare** | Scored by `hiddenText.js` and exposed in **What an AI reads** / stripped by **Safe Copy** |
| CSS `transform: scale(0)` & `::before` / `::after` `content` | **Detected** | Checked in `isHidden()` and `scanPage()` (`attr()` not evaluated) |
| Gradient `background-image` white-on-white | **Missed** | Skipped when `backgroundImage !== 'none'` |
| Closed Shadow Roots | **Missed** | Cannot be traversed from content scripts |
| Cross-origin iframes | **Detected** | Isolated-world scripts run with `all_frames: true` and tag `[frame N]` |

## Network, Form & Bridge Limits
| Vector | Status | Notes |
|---|---|---|
| `fetch`, `XMLHttpRequest`, `navigator.sendBeacon`, `WebSocket`, `EventSource` | **Detected** | Hooked in `injected.js` + unspoofable `chrome.webRequest` & `declarativeNetRequest` (`warn`/`block`/`redact`) |
| Standard form `submit`, `formaction`, `form.submit()`, synthetic agent clicks | **Detected** | Intercepted on DOM `submit`; synthetic actions (`isTrusted=false`) gated by `agentGuard.js` HITL modal |
| `window.open`, `link[rel=prefetch]`, `Worker` `fetch`, `RTCPeerConnection` | **Missed** | Not hooked in `injected.js` |
| `Image().src` | **Partial** | `img.src = ...` and `new Image().src` are hooked for sensitive URLs; `img.setAttribute('src', ...)` is not hooked (tested) |
| Page-world bridge spoofing / pre-`document_start` caching | **Mitigated** | `chrome.webRequest` in `background.js` observes requests independently of `MAIN`-world JS |
| Early-window learning (first 2 s) | **Partial** | A non-sensitive `GET` to a public domain in the first 2 seconds is learned silently and raises no event. Sensitive requests, non-`GET` requests, and `localhost` or private-range hosts are never learned, except for domains already on the built-in, page, backend or user allowlist |
| Sensitivity check | **Body + URL query** | Inspects `fetch`/`XHR`/`sendBeacon` bodies, form inputs, and URL query strings (`Blob`/`ArrayBuffer` >4KB flagged) |

## Rule & Lifecycle Limits
- **Heuristic/rule-based scoring**: `patterns.js` + pure-JS `semantic.js` catch common and paraphrased injections locally, but novel adversarial phrasing can still evade without an ML model.
- **SPA route changes**: `history.pushState`/`replaceState`/`popstate` trigger `SPA_NAVIGATE` to reset per-route events on top-frame SPAs.
