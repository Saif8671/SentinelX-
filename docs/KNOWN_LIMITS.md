# SentinelX Known Limits

SentinelX is a **detection and warning tool** for supported browser scenarios, not a complete sandbox or network firewall.

## Hidden-Text & DOM Inspection Limits
| Technique | Status | Notes |
|---|---|---|
| `display: none`, `visibility: hidden`, `opacity: 0`, `font-size < 2px`, offscreen (`< -1000px`), `clip` / `clip-path`, `zero-size + overflow: hidden`, `text-matches-background` (solid colors within RGB +/-8) | **Detected** | Flagged in Timeline, Compare, and Highlight |
| Open Shadow DOM & multi-`<span>` payloads | **Detected** | `scanPage` traverses open `shadowRoot`s and groups by hidden ancestor |
| `aria-label` / `alt` / `title` / HTML comments | **Compare only** | Exposed in **What an AI reads** and stripped by **Safe Copy**, not scored as hidden text alerts |
| CSS `transform: scale(0)` | **Missed** | Not checked in `isHidden()` |
| CSS `::before` / `::after` `content` & `attr()` | **Missed** | Pseudo-elements have no DOM text nodes |
| Gradient `background-image` white-on-white | **Missed** | Skipped when `backgroundImage !== 'none'` |
| Closed Shadow Roots & cross-origin iframes | **Missed** | Top-frame isolated content script cannot read inside them |

## Network, Form & Bridge Limits
| Vector | Status | Notes |
|---|---|---|
| `fetch`, `XMLHttpRequest`, `navigator.sendBeacon` | **Detected** | Observed & flagged (never blocked) |
| Standard form `submit`, `formaction`, `form.submit()` | **Detected** | Intercepted on DOM `submit`; programmatic `form.submit()` logged via bridge |
| `WebSocket`, `EventSource`, `Image().src`, `window.open`, `link[rel=prefetch]`, `Worker` `fetch`, cross-origin iframe `fetch` | **Missed** | Not hooked in `injected.js` or not relayed across cross-origin frames |
| Page-world bridge spoofing / pre-`document_start` caching | **Possible** | `MAIN`-world scripts share the page environment with `injected.js` |
| Early-window learning (first 2 s) | **Partial** | A non-sensitive `GET` to a public domain in the first 2 seconds is learned silently and raises no event. Sensitive requests, non-`GET` requests, and `localhost` or private-range hosts are never learned, except for domains already on the built-in, page, backend or user allowlist |
| Sensitivity check | **Body only** | A request is marked sensitive from its body (`fetch` `init.body`, `XMLHttpRequest.send`, `sendBeacon`) and from form inputs. Data placed in the URL or query string is not inspected, and a body passed inside a `Request` object to `fetch` is not inspected |

## Rule & Lifecycle Limits
- **Rule-based scoring**: Heavily paraphrased prompt injections without override/AI-address/exfil keywords can score 0.
- **SPA route changes**: `history.pushState` without a full page load retains earlier session events until reload or **Clear session data**.
