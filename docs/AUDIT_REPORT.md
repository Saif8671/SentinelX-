# SentinelX Pre-Freeze Audits (Privacy, Permissions & Cross-Owner)

**Audit Date:** 2026-12-18  
**Baseline Commit:** `27d44d5`

---

## 1. Privacy Audit
- **Event Storage (`extension/background.js`, `extension/rules/risk.js`):**
  - Events are stored per tab in `chrome.storage.session` (`events:<tabId>`), capped at `MAX_EVENTS_PER_TAB = 200`.
  - `makeEvent()` caps `evidence` at 200 characters and strips query/hash parameters from `location`.
- **Network & Form Signals (`extension/injected.js`, `extension/guards/formGuard.js`, `extension/guards/netGuard.js`):**
  - Signals emit metadata and boolean sensitivity flags only (`sensitive: true/false`); form field values, passwords, cookies, and raw request bodies are **not** stored, logged, or transmitted.
- **Paste & Upload Guard (`extension/guards/pasteGuard.js`):**
  - Secret/PII matching runs 100% locally in the browser; matched secrets are never sent to the backend or stored in session events.
- **Optional `/explain` Backend (`backend/main.py`, `backend/explain.py`):**
  - Off by default (`aiExplain: false`). When enabled by the user, only a snippet (`<= 500` chars), `category`, and optional `rule` are sent with `credentials: 'omit'`.
  - Hardened with fail-closed `X-API-Key` auth (`hmac.compare_digest`), sanitized 422 responses, and a bounded 500-entry cache.

## 2. Permission Review (`extension/manifest.json`)
- **Baseline MVP Permissions:**
  - `storage`: Required for per-tab `chrome.storage.session` events and `chrome.storage.sync` settings.
  - `clipboardWrite`: Required for **Copy clean text** (`SAFE_COPY`).
  - `host_permissions: ["<all_urls>"]`: Required so DOM scanners and guards run on arbitrary web pages.
- **P0/P1 Startup Expansion (Approved):**
  - `webRequest` & `declarativeNetRequest`: Required for unspoofable network observation and Warn/Block policy enforcement in the MV3 service worker.
  - `management`: Required for the Extension Risk Auditor to inventory installed extensions and flag over-privileged permission combinations.

## 3. Cross-Owner Audit
- **Extension Core & Rules:** `patterns.test.js` (52/52 PASS), `risk.test.js` (25/25 PASS), `paste.test.js` (15/15 PASS), `tests/export.test.js` (PASS), `tests/chunked.test.js` (PASS).
- **Backend (`/explain`):** Verified `GET /health` (`200`), unauthenticated `POST /explain` (`401`), authenticated `POST /explain` (`200` with template fallback).
- **Remaining:** Live Chrome manual smoke test (`docs/smoke-test.md`) to be run after loading the unpacked extension in `chrome://extensions`.
