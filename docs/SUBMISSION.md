# SentinelX — ForgeHacks Submission Document

## 1. Project Title & Short Description
- **Project Title:** SentinelX
- **Short Description:**  
  Modern web pages and AI browsers face a two-way security gap: hidden prompt injections and tampered forms can hijack AI assistants reading the web, while users accidentally paste API keys, PII, and sensitive files into GenAI tools. **SentinelX** is a privacy-first Manifest V3 Chrome extension (with an optional FastAPI + Groq explanation backend and Next.js interactive simulator) that detects hidden DOM prompt injections, invisible Unicode characters, form tampering, suspicious outbound requests, and sensitive pastes/file uploads in real time—without ever storing or transmitting form values, passwords, cookies, or request bodies.

---

## 2. Track Selection
- **Selected Track:** `[TODO: Choose one of the four official ForgeHacks tracks]` *(Recommended fit: AI / Cybersecurity / Privacy)*

---

## 3. Links & Deliverables
- **Public Demo Video (≤ 3 minutes):** `[TODO: Paste YouTube / Vimeo URL]` *(Script ready in [`demo/demo-script.md`](../demo/demo-script.md))*
- **GitHub Repository:** `https://github.com/Saif8671/SentinelX-` *(if private, share with `team@forgehacks.dev`)*
- **Live Testing / Deployment Link:** https://website-theta-three-58.vercel.app *(Backend API: https://sentinelx-6yrm.onrender.com/health)*

---

## 4. Written Project Description

### Problem Statement & Target Users
As organizations and everyday users rely on AI assistants, summarization tools, and autonomous browser agents inside Chrome, the browser has become the primary AI security boundary:
1. **Inbound Threats (Indirect Prompt Injection & Agent Hijacking):** Malicious or compromised web pages can embed hidden instructions (`display:none`, `opacity:0`, `transform:scale(0)`, CSS `::before`/`::after`, same-color text, or invisible Unicode tag characters) that humans cannot see—but AI parsers and browser agents read and execute. Pages can also tamper with form destinations or trigger synthetic (`isTrusted === false`) clicks.
2. **Outbound Threats (GenAI Data Leaks):** Users routinely paste API keys (`sk-`, `AKIA`, `ghp_`, `AIza`), private keys, passwords, PII, or upload `.env`/`.pem`/`.csv` files directly into AI chat interfaces.

**Target Users:** Developers, researchers, AI power users, and security-conscious teams using Chrome and GenAI tools daily.

---

### Technical Approach & How We Used AI
SentinelX uses a **hybrid architecture**—fast, deterministic, offline-capable detection in the browser paired with on-demand LLM explanations:

1. **Two-World MV3 Extension + Service-Worker Enforcement (`extension/`):**
   - **Page-world hooks (`injected.js`):** Wraps `fetch`, `XMLHttpRequest`, `navigator.sendBeacon`, `WebSocket`, `EventSource`, and `HTMLFormElement.submit`/`requestSubmit`, emitting metadata-only boolean sensitivity signals via `window.postMessage`.
   - **Service-worker enforcement (`background.js`):** Uses `chrome.webRequest` for unspoofable outbound request telemetry, `chrome.declarativeNetRequest` for `warn` / `block` / `redact` network policies, `chrome.management` for the Extension Risk Auditor, and per-tab `chrome.storage.session` storage (capped at 200 events/tab) with score calculation (`max(0, 100 - 25*high - 10*medium - 3*low)`).
   - **Full-frame & Shadow DOM Scanners (`content.js`, `hiddenText.js`, `unicode.js`):** Runs across `all_frames: true` and open Shadow DOMs with chunked idle scanning (`>2000` elements) and SPA `history.pushState`/`replaceState` route resets.
   - **Guards (`formGuard.js`, `netGuard.js`, `pasteGuard.js`, `agentGuard.js`):**
     - `pasteGuard.js` + `aiRegistry.js`: Monitors 40+ AI SaaS domains and LLM API endpoints for sensitive clipboard pastes (with one-click `[REDACTED]` masking) and sensitive file uploads/drops.
     - `agentGuard.js`: Enforces an Agentic **"Rule of Two" Human-in-the-Loop (HITL)** approval modal when synthetic actions (`isTrusted === false`) occur on pages with untrusted DOM signals.
2. **How We Used AI (Thoughtful, Privacy-Preserving Integration):**
   - **On-Demand Threat Explanations (Groq `llama-3.1-8b-instant` via FastAPI `/explain`):** Rather than sending every page's raw DOM to an LLM (which would be slow, expensive, and a privacy risk), detection runs 100% locally. Only when a user clicks **Explain with AI** (in the extension or the Next.js Threat Simulator), a sanitized snippet (`<= 500` chars), category, and matched rule are sent to `backend/main.py` -> `explain.py` (with `X-API-Key` auth, bounded 500-entry cache, and local template fallback if offline).
   - **On-Device Semantic Scorer (`extension/rules/semantic.js`):** Pure-JS local classifier that catches paraphrased prompt injections (persona shifts, goal hijacks, covert exfiltration) and semantic DLP (SQL schemas, confidential docs, source code) with zero raw text leaving the browser.

---

### How the Solution Creates Real-World Impact
- **Zero Migration Friction:** Works inside standard Google Chrome—no need to switch to a custom enterprise browser.
- **Privacy by Design:** Never stores, logs, or transmits form values, passwords, cookies, or request bodies; evidence is capped at 200 characters and URLs strip query/hash secrets.
- **Transparent User Control:** Shows users *"What you see"* side-by-side with *"What an AI reads"*, highlights hidden threats directly on the page via Shadow DOM overlays, and lets users **Copy clean text** with hidden blocks and invisible Unicode stripped.

---

### What We Built During the Hackathon
*(Baseline initialized on 14–15 Dec 2026; built and hardened through 19 Dec 2026)*
- Full Manifest V3 extension (`extension/`) with custom generated icons, `background.js`, `injected.js`, `content.js`, scanners (`hiddenText.js`, `unicode.js`), rule engine (`patterns.js`, `risk.js`, `templates.js`, `aiRegistry.js`, `semantic.js`), guards (`formGuard.js`, `netGuard.js`, `pasteGuard.js`, `agentGuard.js`), Shadow DOM overlays (`overlays.js`), and Popup UI (`Timeline`, `Compare`, `Settings`).
- Hardened FastAPI `/explain` backend (`backend/main.py`, `explain.py`) integrated with Groq (`llama-3.1-8b-instant`), `.env` config, fail-closed `X-API-Key` auth, and bounded cache.
- Next.js interactive landing page (`website/`) with a Live Threat Simulator wired to `/api/explain` server-side proxy.
- Local dual-port test server & 7 attack/control test pages (`test-pages/`), automated JS/Node unit tests (`patterns.test.js` 52/52, `risk.test.js` 25/25, `paste.test.js` 15/15, `export.test.js`, `chunked.test.js`), and live Chrome smoke test verification.

---

## 5. Architecture Diagram

```mermaid
flowchart LR
    subgraph Browser["Chrome Tab (All Frames + Shadow DOM)"]
        Page["Web Page / AI Chat"]
        Injected["injected.js (MAIN world)\nfetch, XHR, Beacon, WS, EventSource, submit"]
        Scanners["hiddenText.js + unicode.js\npatterns.js + semantic.js"]
        Guards["formGuard + netGuard + pasteGuard + agentGuard\nShadow DOM Modals & Overlays"]
    end

    subgraph SW["MV3 Service Worker (background.js)"]
        WR["chrome.webRequest + declarativeNetRequest\n(Warn / Block / Redact)"]
        Store["Per-Tab Session Store\nScore & Badge + Extension Auditor"]
    end

    subgraph Backend["Optional Local Services"]
        API["FastAPI /explain (backend/main.py)\nX-API-Key + Cache + Templates"]
        Groq["Groq LLM (llama-3.1-8b-instant)"]
        Web["Next.js Landing & Simulator (website/)\n/api/explain proxy"]
    end

    Page --> Injected -->|"metadata-only postMessage"| Guards
    Page --> Scanners --> Store
    Guards --> Store
    WR --> Store
    Store -->|"sanitized <=500 char snippet"| API
    Web --> API
    API --> Groq
```

---

## 6. Screenshots & Local Testing Guide
- **Screenshots:** `[TODO: Add screenshots of Popup Timeline, Compare view, Page B Shadow DOM Modal, and website/ Live Threat Simulator]`
- **Quick Local Test:**
  1. Load `extension/` as an unpacked extension in `chrome://extensions` (Developer Mode).
  2. Run `node test-pages/server.js` and visit `http://localhost:3000/page-c-clean.html`, `page-a-hidden.html`, and `page-b-form.html`.
  3. (Optional) Start `backend/` (`uvicorn main:app --host 0.0.0.0 --port 8000`) and `website/` (`npm run dev -- -p 3001`) to test the live Groq-backed Threat Simulator.
