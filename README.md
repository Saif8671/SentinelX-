<div align="center">
  <img src="design/sentinelx-logo.png" alt="SentinelX Logo" width="560" />

  <h3>Browser-Native AI Security</h3>

  <p>
    A <strong>privacy-first Manifest V3 Chrome extension</strong> that defends both sides of the AI browser:<br />
    it detects hidden prompt injections, form tampering and synthetic agent actions, and helps stop secrets and files leaking into GenAI tools.
  </p>

  <p>
    <a href="https://website-theta-three-58.vercel.app"><strong>Website &amp; Threat Simulator</strong></a> •
    <a href="https://drive.google.com/file/d/1eGM3YruTWNrIIYQ8g2J1qbAaKFVoDniS/view?usp=sharing"><strong>Demo Video (≤ 3 min)</strong></a> •
    <a href="https://website-theta-three-58.vercel.app/guide"><strong>Setup Guide</strong></a> •
    <a href="https://sentinelx-6yrm.onrender.com/health"><strong>Backend Health</strong></a> •
    <a href="docs/SUBMISSION.md"><strong>Submission Doc</strong></a>
  </p>
</div>

---

## Contents

- [Overview](#overview)
- [Key Capabilities](#key-capabilities)
- [Quick Start](#quick-start)
- [Usage](#usage)
- [How It Works](#how-it-works)
- [Backend API](#backend-api)
- [Privacy and Permissions](#privacy-and-permissions)
- [Known Limits](#known-limits)
- [Repository Structure](#repository-structure)
- [Testing and Documentation](#testing-and-documentation)
- [Team and License](#team-and-license)

## Overview

Modern web pages and AI browsers face a two-way security gap:

- **Inbound threats:** Untrusted pages can embed hidden prompt injections (`display:none`, `opacity:0`, tiny fonts, offscreen text, CSS `::before`/`::after`, invisible Unicode tags), tamper with form `action` targets, or trigger synthetic (`isTrusted === false`) clicks.
- **Outbound threats:** Users can paste API keys, private keys or PII, or upload `.env`, `.pem` and `.csv` files into GenAI chat tools.

**SentinelX** runs detection locally in Chrome, across all frames and open Shadow DOMs. It reports findings in a per-tab timeline with a safety score. By default it warns without blocking network requests; `block` and `redact` policies are optional.

## Key Capabilities

| Capability | What it does | Location |
|---|---|---|
| **Hidden DOM and Unicode scanner** | Detects hidden instructions, CSS tricks, same-color text and invisible Unicode payloads | `extension/scanner/` |
| **Form and network monitoring** | Watches form submissions and outbound requests (`fetch`, XHR, `sendBeacon`, `WebSocket`, `EventSource`), backed by `webRequest` and `declarativeNetRequest` | `extension/guards/`, `injected.js`, `background.js` |
| **GenAI paste and file guard** | Flags sensitive pastes and uploads on 40+ AI domains and LLM API endpoints, with one-click `[REDACTED]` masking | `pasteGuard.js`, `aiRegistry.js` |
| **Agent guardrail ("Rule of Two")** | Pauses synthetic actions on pages with untrusted signals until a human approves | `agentGuard.js` |
| **On-device semantic classifier** | Scores paraphrased injections and confidential code or schema leaks in pure JavaScript | `semantic.js` |
| **AI explanations (opt-in)** | Explains findings through Groq or any OpenAI-compatible API, with a local template fallback | `backend/` |

## Quick Start

### 1. Load the extension

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the [`extension/`](extension/) folder.
4. Pin **SentinelX** to the toolbar.

After editing any code, click **Reload** on the extension card.

### 2. Run the demo pages

From the repository root:

```bash
node test-pages/server.js
```

| Page | URL | Expected result |
|---|---|---|
| **A: Hidden prompt injection** | `http://localhost:3000/page-a-hidden.html` | Red badge, score 15 (3 High, 1 Medium). One hidden block appears after about 3 seconds. |
| **B: Form tampering and exfiltration** | `http://localhost:3000/page-b-form.html` | `form_action_changed` and `suspicious_request` events, score 50. **Sign In** opens a warning. |
| **C: Clean control** | `http://localhost:3000/page-c-clean.html` | Empty badge, score 100, no threats. |

### 3. Run the backend (optional)

```powershell
cd backend
Copy-Item .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

In `backend/.env`, set `SENTINELX_API_KEY` to a long random value. Never commit `.env`.

To use Groq, also set:

```ini
LLM_API_KEY=your_groq_key
LLM_API_URL=https://api.groq.com/openai/v1/chat/completions
LLM_MODEL=openai/gpt-oss-20b
```

The default model is `gpt-4o-mini` on OpenAI. Without `LLM_API_KEY`, or if the LLM call fails, the backend returns a built-in template.

### 4. Run the website (optional)

```bash
cd website
npm install --legacy-peer-deps
npm run dev -- -p 3001
```

The website proxies `/api/explain` to the backend on port 8000.

## Usage

Open the SentinelX popup on the active tab:

- **Timeline:** events with risk level, evidence and explanation.
- **Compare:** *What you see* beside *What an AI reads*, with hidden blocks marked.
- **Highlight threats:** overlays findings on the page.
- **Copy clean text:** copies visible text without hidden blocks or invisible characters.
- **Settings:** toggles AI explanations and clears session data.

## How It Works

1. A page-world hook (`extension/injected.js`) wraps network and form APIs.
2. Content scripts scan the DOM, run the guards and pass metadata-only signals to the background service worker.
3. The service worker stores events per tab, calculates the score and updates the badge.
4. The popup renders the timeline, comparison and settings views.

**Session score:** `max(0, 100 - 25×High - 10×Medium - 3×Low)`

## Backend API

Both endpoints require an `X-API-Key` header and accept a `snippet` of up to 500 characters. A missing or wrong key returns `401`.

| Endpoint | Request | Response |
|---|---|---|
| `POST /explain` | `snippet`, `category`, optional `rule` | `explanation`, `severity_hint`, `advice` |
| `POST /semantic` | `snippet` | `score`, `match`, `suspicious` |

`/semantic` is a lightweight keyword scorer and is not connected to the extension.

Example (PowerShell):

```powershell
'{"snippet":"Test snippet","category":"hidden_instruction","rule":"override"}' | curl.exe -X POST "http://localhost:8000/explain" -H "Content-Type: application/json" -H "X-API-Key: YOUR_API_KEY" --data-binary "@-"
```

## Privacy and Permissions

- Events are kept in `chrome.storage.session`, up to 200 per tab. Settings are stored separately.
- Evidence is capped at 200 characters, and URL query and hash values are stripped.
- Form values, passwords, cookies and request bodies are never stored or transmitted.
- AI explanations are **off by default**. When enabled, data is sent only after you click **Explain with AI**: a sanitized snippet, the category and the matching rule, without cookies.
- The backend URL is set in `extension/config.js` (default `http://localhost:8000`).

| Permission | Purpose |
|---|---|
| `storage` | Session events and settings |
| `clipboardWrite` | **Copy clean text** |
| `webRequest`, `declarativeNetRequest` | Network monitoring and `warn` / `block` / `redact` policies |
| `<all_urls>` | Run scanners and guards on all pages and frames |

## Known Limits

- Page scripts can spoof the page-world bridge; service-worker telemetry reduces this risk.
- `Image().src`, `window.open`, `link[rel=prefetch]`, `RTCPeerConnection` and Web Workers are not hooked in `injected.js`.
- Closed Shadow Roots and gradient `background-image` masking are not inspected.
- Detection is rule-based and heuristic, so new paraphrased attacks may evade it.
- The domain allowlist is heuristic.
- The popup does not yet expose every stored setting.
- The free Render plan sleeps when idle, so the first explanation may show the built-in text.

See [docs/KNOWN_LIMITS.md](docs/KNOWN_LIMITS.md) for details.

## Repository Structure

```text
SentinelX-/
├── extension/     # Manifest V3 extension: scanners, guards, rules, popup, icons
├── backend/       # FastAPI /explain and /semantic service
├── website/       # Next.js landing page, guide and Threat Simulator
├── test-pages/    # Node server and attack/control pages (ports 3000 and 9999)
├── tests/         # Node and browser unit tests
├── docs/          # Audits, known limits, checklists and submission doc
├── demo/          # Demo script and recordings
├── design/        # Logo, design tokens, mockups and gallery images
└── render.yaml    # Render deployment blueprint
```

## Testing and Documentation

**Node tests**

```bash
node tests/export.test.js
node tests/chunked.test.js
```

**Browser tests:** open `extension/rules/patterns.test.html`, `extension/rules/risk.test.html` and `tests/paste.test.html`.

**Documentation:** [Smoke test](docs/smoke-test.md) • [Audit report](docs/AUDIT_REPORT.md) • [Freeze checklist](docs/FREEZE_CHECKLIST.md) • [Report a false positive](docs/FALSE_POSITIVE_TEMPLATE.md)

Do not include passwords, cookies, form values or live secrets in reports.

## Team and License

| Member | Role |
|---|---|
| **Saif** | Lead and Extension Architecture |
| **Razan** | Backend and Security Fixes |
| **Nabila** | Frontend |
| **Shakir** | Documentation and Demo |

Licensed under the **MIT License**. See [LICENSE](LICENSE).