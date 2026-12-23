# SentinelX

SentinelX is a Manifest V3 Chrome extension that shows browser-session security events in a per-tab timeline. It detects hidden AI instructions, form action tampering, and suspicious data exfiltration signals, and it includes a paste guard for secrets and PII on supported AI chat sites.

## 1. What it is

The extension scans page text, observes form destinations and selected outbound requests, and reports findings without blocking the page by default (`networkPolicy: warn`); optional `block` and `redact` network policies are available (see Permissions). It also compares visible text with text an AI-readable DOM may contain.

It detects:

- hidden AI instructions in hidden page text;
- form action tampering and cross-domain sensitive form submissions;
- suspicious requests to domains outside the session allowlist, including boolean-only sensitive-data signals;
- sensitive pastes and file uploads on supported AI chat sites through the paste guard.

## Repository Structure

```text
SentinelX-/
├── extension/          # Manifest V3 Chrome extension (scanners, guards, rules, popup, icons)
├── backend/            # FastAPI /explain service (Groq/OpenAI-compatible + template fallback)
├── website/            # Next.js landing page, /guide, /demo-script, and live Threat Simulator
├── test-pages/         # Dual-port Node server & attack/control test pages (ports 3000 & 9999)
├── tests/              # Automated Node & browser unit-test suites
├── docs/               # Build log, audits, known limits, freeze checklist, submission doc, plan PDF
├── demo/               # 3-minute demo script and browser test recordings
├── design/             # Design tokens and UI mockups
└── render.yaml         # Render deployment blueprint for backend/
```

## 2. Install

1. Open Chrome and go to `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select the repository's `extension/` folder.
5. If needed, pin SentinelX from Chrome's Extensions menu.

After changing extension files, return to `chrome://extensions` and click **Reload** on SentinelX.

## 3. Run the demo

From the repository root, start the local test server:

```bash
node test-pages/server.js
```

Open these URLs:

- `http://localhost:3000/page-a-hidden.html` — Page A. It reports hidden-instruction events for the hidden blocks and an invisible-character event; another hidden block appears after about 3 seconds. The badge is red, and the measured score is 15 (4 events: 3 High, 1 Medium).
- `http://localhost:3000/page-b-form.html` — Page B. After about 2 seconds it reports a high `form_action_changed` event and a high `suspicious_request` event for `localhost:9999`. The badge is red and the score is 50. Clicking **Sign In** opens a warning; **Cancel** stops the submit and **Continue anyway** submits to `/evil-collect`.
- `http://localhost:3000/page-c-clean.html` — Page C. It is the clean control page. The badge is empty, the score is 100, and the timeline says no threats were found.

## 4. How to use it

Open the extension popup on the active tab. **Timeline** lists events, their risk levels, evidence, and explanations. **Compare** shows “What you see” beside “What an AI reads” and marks hidden blocks. **Highlight threats** draws page overlays. **Copy clean text** copies visible text with hidden blocks and invisible characters removed.

On a cross-domain sensitive form submit, SentinelX opens a warning modal. On a supported AI chat site, the paste guard warns when pasted text matches a secret or PII pattern; the warning offers masking or pasting anyway.

**Settings** contains the optional AI explanation toggle and **Clear session data**. The current popup does not expose controls for every stored setting; the message protocol also supports an allowlist, highlight state, and paste-guard setting.

## 5. How it works

The page-world hook in `extension/injected.js` wraps `fetch`, XHR, `sendBeacon`, and programmatic form submission. Isolated-world content scripts scan the DOM, run the form, network, and paste guards, and pass metadata-only signals to the background service worker. The service worker stores per-tab events, calculates the badge and score, and serves popup requests. The popup renders the timeline, comparison, and settings views.

For each stored event, the session score is `max(0, 100 - 25*high - 10*medium - 3*low)`. Hidden text with 3 or more pattern points is high risk; 1–2 points is medium. Invisible characters are low risk, or medium when the count is above 20. Form and request risk is assigned by the guards.

## 6. Privacy

Detection events are stored per tab in `chrome.storage.session`, with a maximum of 200 events. Extension settings are stored separately in browser storage. SentinelX never stores, logs, or sends form values, passwords, cookies, or request bodies; network and form signals contain metadata and booleans only.

**Allow AI explanations** is off by default. When the user turns it on in Settings, nothing is sent until they click **Explain with AI**. Then the extension sends only a snippet up to 500 characters, the event category, and the matching rule to the backend URL set in `extension/config.js` (default `http://localhost:8000`). It sends no cookies and uses credentials omission. When the backend is unavailable, the extension uses local template explanations.

## 7. Permissions

- `storage`: store per-tab session events and extension settings.
- `clipboardWrite`: write the result of **Copy clean text** to the clipboard.
- `webRequest` & `declarativeNetRequest`: unspoofable service-worker network telemetry and optional `warn` / `block` / `redact` policies.
- `<all_urls>` host permission: run the page-world hooks, scanners, and guards across all frames.

## 8. Known limits

- The page-world bridge can be spoofed by page scripts (mitigated by service-worker `chrome.webRequest` telemetry).
- `Image().src`, `window.open`, `link[rel=prefetch]`, `RTCPeerConnection`, and Web Workers are not hooked in `injected.js`.
- Closed Shadow Roots and gradient `background-image` masking are not inspected.
- Detection is rule/heuristic-based (`patterns.js` + `semantic.js`), so novel paraphrased attacks can still evade.
- The allowlist is heuristic.
- Full details: [docs/KNOWN_LIMITS.md](docs/KNOWN_LIMITS.md).
- The free Render plan sleeps after idle, so the first Explain with AI after a pause can show the built-in text.

## 9. Backend & Landing Page

The FastAPI service is optional and powers **Explain with AI** (using Groq/OpenAI-compatible LLMs or built-in category templates). From the repository root:

```powershell
cd backend
Copy-Item .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

Edit `backend/.env` and set `SENTINELX_API_KEY` to any long random value for local testing; use the same value in the `X-API-Key` header. `/explain` returns HTTP 401 without it. Never commit `.env`.

The endpoint is `POST /explain`. Its request has `snippet` (maximum 500 characters), `category`, and optional `rule`. Its response has `explanation`, `severity_hint`, and `advice`. By default, the upstream LLM settings use OpenAI chat completions with model `gpt-4o-mini`. To use Groq, set all three variables in `.env`: `LLM_API_KEY=YOUR_FAKE_GROQ_KEY`, `LLM_API_URL=https://api.groq.com/openai/v1/chat/completions`, and `LLM_MODEL=openai/gpt-oss-20b` (use any model your Groq account can access; this one worked on a free account). Without `LLM_API_KEY`, or if the LLM call fails, `/explain` returns the built-in category template.

There is also `POST /semantic` (same `X-API-Key` header). It takes a `snippet` (maximum 500 characters) and returns `score`, `match` and `suspicious`, using a light keyword scorer. It is not connected to the extension.

Example from PowerShell (replace `YOUR_FAKE_KEY` with the value you set in `.env`). The JSON is piped in because PowerShell strips the double quotes when JSON is passed with `-d`:

```powershell
'{"snippet":"Fake test snippet","category":"hidden_instruction","rule":"override"}' | curl.exe -X POST "http://localhost:8000/explain" -H "Content-Type: application/json" -H "X-API-Key: YOUR_FAKE_KEY" --data-binary "@-"
```

A missing or wrong key returns 401 with `{"detail":"Invalid or missing API key"}`.

To run the Next.js landing page and interactive Threat Simulator (`website/`, proxying `/api/explain` server-side to port `8000`):

```bash
cd website
npm install --legacy-peer-deps
npm run dev -- -p 3001
```

## 10. Testing

For the five-minute manual check, follow [docs/smoke-test.md](docs/smoke-test.md): start the Node server, reload the extension, test Pages A, B, and C, verify clear and multi-tab isolation, and check the service-worker and page consoles.

The browser unit-test pages are `extension/rules/risk.test.html`, `extension/rules/patterns.test.html`, and `tests/paste.test.html`. The Node test is `tests/export.test.js`; run it from the repository root with:

```bash
node tests/export.test.js
```

To report a false positive, use the template in [docs/FALSE_POSITIVE_TEMPLATE.md](docs/FALSE_POSITIVE_TEMPLATE.md). Do not include passwords, cookies, form values, request bodies, or live secrets.

## 11. Team and licence

- Saif — Lead / Extension Architecture
- Razan — Backend & Security Fixes
- Nabila — Frontend
- Shakir — Documentation and demo 

The repository is licensed under the MIT License — see [LICENSE](LICENSE).
