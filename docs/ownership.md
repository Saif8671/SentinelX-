# SentinelX Module Ownership

- `extension/manifest.json`: MV3 manifest declaring permissions, service worker, popup, and MAIN/isolated content scripts.
- `extension/config.js`: Backend URL and optional API key configuration.
- `extension/background.js`: Per-tab session event store (`events:<tabId>`), score/badge calculation, navigation reset, message router, and `EXPLAIN` backend client.
- `extension/injected.js`: MAIN-world wrappers for `fetch`, `XMLHttpRequest`, `navigator.sendBeacon`, and `HTMLFormElement.prototype.submit`. Emits metadata-only signals via `window.postMessage`.
- `extension/content.js`: Isolated-world coordinator wiring scanners, guards, `injected.js` bridge, and popup commands (`GET_COMPARE`, `SAFE_COPY`, `HIGHLIGHT`).
- `extension/rules/patterns.js`: Text normalization and 4-category prompt-injection pattern scoring.
- `extension/rules/risk.js`: Event builder (`makeEvent`) with 200-char evidence cap and `riskFromPoints`.
- `extension/rules/templates.js`: Local one-sentence explanation templates per event type.
- `extension/scanner/unicode.js`: Zero-width and Unicode tag character counter.
- `extension/scanner/hiddenText.js`: DOM hidden-element detector, `TreeWalker` scanner, and debounced `MutationObserver`.
- `extension/guards/formGuard.js`: Form action snapshot, attribute mutation watcher, and cross-domain submit warning.
- `extension/guards/netGuard.js`: Initial 2-second domain allowlist + runtime unknown-domain detector.
- `extension/guards/pasteGuard.js`: Sensitive secret/PII detector and paste warning on AI chat sites.
- `extension/ui/overlays.js`: Shadow DOM modals, paste warning bar, and threat highlight labels.
- `extension/popup/`: Popup UI (`popup.html`, `popup.css`, `popup.js`, `timeline.js`, `compare.js`, `mockData.js`, `debug.html`).
- `backend/`: FastAPI `/explain` service with 4s LLM timeout, hash cache, and template fallback.
- `test-pages/`: Local test pages (`page-a-hidden.html`, `page-b-form.html`, `page-c-clean.html`, `scratch.html`) and dual-port Node server (`server.js`).
