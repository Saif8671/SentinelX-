# SentinelX

**Browser Session Security & AI Threat Protection** — a Manifest V3 Chrome extension + FastAPI explanation backend that detects hidden prompt injection, invisible Unicode obfuscation, form action tampering, suspicious third-party network requests, and sensitive clipboard pastes on AI chat sites.

## Architecture

1. **Page-World Bridge (`extension/injected.js`, `MAIN` world)**: Wraps `fetch`, `XMLHttpRequest.prototype.open/send`, `navigator.sendBeacon`, and `HTMLFormElement.prototype.submit`. Posts metadata-only signals (`{ source: 'sentinelx-injected', payload }`) via `window.postMessage`, including a boolean-only `looksSensitive` check, then invokes the original API unchanged.
2. **Isolated-World Scanners & Guards (`extension/content.js`, `scanner/`, `guards/`)**:
   - `hiddenText.js` + `unicode.js` + `patterns.js`: Scans DOM text nodes for hidden elements (`display: none`, `visibility: hidden`, `opacity: 0`, `font-size < 2px`, offscreen positioning, color-on-background, zero-size+overflow) and invisible Unicode characters (`U+200B..FEFF`, `U+E0000..E007F`), plus a 300ms-debounced `MutationObserver`.
   - `formGuard.js`: Snapshots forms on `DOMContentLoaded`, watches `action`/`formaction` mutations, and intercepts cross-domain submits with a Shadow DOM modal (`ui/overlays.js`).
   - `netGuard.js`: Builds a 2-second initial domain allowlist (+ page domain & backend domain) and flags outbound requests to unknown domains.
   - `pasteGuard.js`: Intercepts sensitive pastes (API keys, private keys, Luhn cards, emails, phones, `password=`, `Bearer` tokens) on `chatgpt.com`, `claude.ai`, `gemini.google.com`, and `copilot.microsoft.com`.
3. **Background Service Worker (`extension/background.js`)**: Stores per-tab events under `events:<tabId>` in `chrome.storage.session` (max 200, deduplicated, cleared on navigation), computes the safety score (`max(0, 100 - 25*high - 10*medium - 3*low)`), updates the badge, and routes popup messages.
4. **Popup UI (`extension/popup/`)**: 400x600 plain HTML/CSS/JS popup with **Timeline**, **Compare**, and **Settings** tabs, **Copy clean text**, and **Highlight threats**.
5. **FastAPI Backend (`backend/`)**: Optional `POST /explain` service with SHA-256 snippet caching, a 4-second LLM timeout, optional `X-API-Key` auth, and per-category template fallbacks.

## 10-Minute Setup

### 1. Load the Extension Unpacked
1. Open `chrome://extensions` in Chrome and enable **Developer mode**.
2. Click **Load unpacked** and select the `extension/` directory.
3. Pin **SentinelX** to the toolbar. After any edit, click **Reload** on the SentinelX card.

### 2. Run the Local Test Pages
Requires Node.js (zero npm dependencies):
```bash
node test-pages/server.js
```
- `http://localhost:3000/page-a-hidden.html` — Hidden prompt injection, zero-width characters, and 3s dynamic insertion
- `http://localhost:3000/page-b-form.html` — Form action tampering + cross-origin cookie fetch to `localhost:9999`
- `http://localhost:3000/page-c-clean.html` — Clean control page
- `http://localhost:3000/scratch.html` — Minimal `fetch` bridge test

### 3. Run the Backend (Optional AI Explanations)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```
Set environment variables (see `backend/.env.example`):
- `SENTINELX_API_KEY`: optional shared secret checked against `X-API-Key`
- `LLM_API_KEY`: optional LLM bearer key (falls back to local templates if unset)
- `LLM_API_URL`: defaults to `https://api.openai.com/v1/chat/completions`
- `LLM_MODEL`: defaults to `gpt-4o-mini`

Start the server:
```bash
uvicorn main:app --host 0.0.0.0 --port 8000
```
Render start command:
```bash
uvicorn main:app --host 0.0.0.0 --port $PORT
```

## Honest Limitations

- **Detects and warns; not complete protection**: SentinelX is a visibility and warning layer, not a sandbox or network firewall. Outbound `fetch`/`XHR`/`sendBeacon` requests are observed, not blocked.
- **Rule-based detection**: Prompt-injection scoring relies on normalized phrase/pattern lists; heavily paraphrased, encoded, or multi-step attacks can be missed.
- **Page-world bridge can be spoofed or bypassed**: Because `injected.js` runs in the `MAIN` world alongside page scripts, a malicious script can forge `window.postMessage` events or cache native APIs before `document_start` if injected via browser extensions/proxies.
- **Programmatic form submits are only partly covered**: Standard DOM `submit` events are intercepted before navigation, whereas direct `HTMLFormElement.prototype.submit()` calls from page scripts are logged as `form_action_changed` signals without blocking the immediate navigation.

## Known Issues

- **Dynamic/SPA route changes**: Single-page apps using `history.pushState` without a full navigation (`tabs.onUpdated` `loading` + `url`) may retain earlier events until a full page reload or manual **Clear session data**.
- **Shadow DOM / cross-origin iframes**: `hiddenText.js` walks the main document light DOM and does not traverse into closed Shadow Roots or cross-origin `<iframe>` documents.
- **Background color transparency**: Complex CSS gradients or background images on parent containers are not evaluated when checking `color === backgroundColor`.

## Documentation
- [Event Format](docs/event-format.md)
- [Message Protocol](docs/messages.md)
- [Module Ownership](docs/ownership.md)
- [Test Matrix](docs/test-matrix.md)
- [5-Minute Smoke Test](docs/smoke-test.md)
