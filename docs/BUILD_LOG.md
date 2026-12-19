# SentinelX Build Log

- Repo: `SentinelX-`
- Freeze date: 24 Dec (year TODO: verify)
- Submission date: 26 Dec (year TODO: verify)

## How to add an entry

Append only. Add new entries at the bottom. Never rewrite old entries. Add one row for each meaningful change. Use only these status values: `Todo`, `Doing`, `Review`, `Done`, `Blocked`. For an AI-produced change, use `Agent (for Saif)` or another human-specific owner and name the human who accepted it.

## Entries

| Date | Time | Phase | Owner | Task | Files | Branch or PR | Test result | Status | Notes |
|---|---|---|---|---|---|---|---|---|---|
| 14 Dec 2026 | 22:39 +0530 | Phase 0 | Saif | Initial repository commit | Repository baseline | `main`, `60adf2d` | Not recorded | Done | Git history confirms the initial commit. |
| 15 Dec 2026 | 10:47 +0530 | Phase 0 | Saif | Initialize repo, manifest, contract files, extension/backend skeleton, test pages, and hello pipeline | `extension/`, `backend/`, `docs/`, `test-pages/`, `README.md`, `.agents/rules/sentinelx.md` | `main`, `d2dbd49` | Not recorded | Done | Requested hello tag `v0.0-hello` is not present in the current local tag list; TODO: verify whether it exists elsewhere. |
| 15 Dec 2026 | 10:48 +0530 | Phase 0 | Saif | Add smoke-test and test-matrix documentation | `docs/smoke-test.md`, `docs/test-matrix.md`, `README.md` | `main`, `c5e4836` | Documentation only; pending live test | Done | Contract and smoke-test expectations are recorded. |
| 15 Dec 2026 | 15:08 +0530 | Phase 1 | Saif | Implement injected hooks, scanners, patterns, `formGuard`, and `netGuard` integration | `extension/injected.js`, `extension/scanner/`, `extension/rules/`, `extension/guards/formGuard.js`, `extension/guards/netGuard.js`, `extension/content.js`, `extension/background.js` | `main`, `3f6e839` | `risk.test`: 25/25; `paste.test`: 15/15; `patterns.test`: 37/38, case 38 open; live test pending | Done | Test results supplied for this build. |
| 15 Dec 2026 | 15:22 +0530 | Phase 2 | Saif | Add content-script/debug interface and scanner utility updates | `extension/content.js`, `extension/popup/debug.html`, `extension/popup/debug.js`, `extension/rules/patterns.js`, `extension/rules/patterns.test.js`, `extension/scanner/hiddenText.js` | `main`, `8d982f7` | Node export test pending live test; browser tests pending live test | Done | Working tree also contains uncommitted changes in these areas and `tests/export.test.js`; preserve and audit them. |
| TODO | TODO | Phase 2 | TODO | Add or verify background handlers and content handlers as a separately accepted change | `extension/background.js`, `extension/content.js` | TODO | pending live test | Todo | Current committed history contains these files, but no separate phase-specific commit was found. |
| TODO | TODO | Phase 3 | TODO | Integrate overlays | `extension/ui/overlays.js`, `extension/guards/formGuard.js`, `extension/guards/pasteGuard.js` | TODO | pending live test | Todo | Verify warning modal, paste bar, and threat highlights in Chrome. |
| TODO | TODO | Phase 4 | TODO | Add `config.js`, explanation flow, and paste guard | `extension/config.js`, `extension/background.js`, `extension/guards/pasteGuard.js`, `backend/` | TODO | pending live test | Todo | Current files exist, but the git log does not separate this phase. |
| TODO | TODO | Open item | TODO | Close patterns case 38 negation guard | `extension/rules/patterns.js`, `extension/rules/patterns.test.js` | TODO | 37/38 currently reported | Doing | Keep the failing/open case visible until corrected and retested. |
| TODO | TODO | Open item | TODO | Run live smoke test | `docs/smoke-test.md` | TODO | pending live test | Todo | Pages A, B, C; badge, score, popup, warnings, clear, tab isolation, and console checks. |
| TODO | TODO | Open item | TODO | Run cross-owner audit | Repository | TODO | pending live test | Todo | Human owner and acceptance still need to be recorded. |
| TODO | TODO | Open item | TODO | Create false-positive sheet | TODO | TODO | pending live test | Todo | Add the agreed location/template to README and this log. |
| TODO | TODO | Open item | TODO | Complete privacy audit | Repository, especially `extension/injected.js`, `extension/background.js`, `backend/` | TODO | pending live test | Todo | Verify no form values, passwords, cookies, or request bodies are stored or sent. |
| TODO | TODO | Open item | TODO | Review and trim permissions | `extension/manifest.json` | TODO | pending live test | Todo | Confirm whether `<all_urls>`, `activeTab`, and `clipboardWrite` can be narrowed. |
| TODO | TODO | Open item | TODO | Complete freeze checklist | Repository | TODO | pending live test | Todo | Freeze 24 Dec; submission 26 Dec. Year and checklist owner are TODO. |
| 15 Dec 2026 | TODO | Documentation | Agent (for Saif) | Write README and build log from repository contracts and history | `README.md`, `docs/BUILD_LOG.md` | Working tree | pending live test | Review | Accepted by Saif; TODO: confirm team roles, dates' year, false-positive location, and live test results. |
| 15 Dec 2026 | 16:02 +0530 | Phase 2 | Saif | Update documentation and add Node test suite, redteam/CSP test pages, and debug utilities | `README.md`, `docs/BUILD_LOG.md`, `extension/popup/debug.html`, `extension/popup/debug.js`, `extension/rules/patterns.js`, `extension/rules/patterns.test.js`, `test-pages/`, `tests/chunked.test.js`, `tests/export.test.js` | `main`, `85fd040` | `export.test.js`: PASS; `chunked.test.js`: PASS | Done | Added `export.test.js` and `chunked.test.js` Node tests and test-pages server/fixtures. |
| 15 Dec 2026 | 16:03 +0530 | Phase 1 | Saif | Add prompt injection pattern scorer and unit tests | `extension/rules/patterns.js`, `extension/rules/patterns.test.js` | `main`, `65a9ce7` | Browser `patterns.test.html` pending live test | Done | Updated pattern scoring logic and test cases. |
| 15 Dec 2026 | 16:42 +0530 | Phase 1 | Saif | Add extension guards, rules, and known limits documentation | `docs/KNOWN_LIMITS.md`, `extension/guards/formGuard.js`, `extension/injected.js`, `extension/manifest.json`, `extension/rules/patterns.js`, `extension/scanner/hiddenText.js` | `main`, `6fbe6c7` | pending live test | Done | Documented known limits and updated extension guards/scanners. |
| 16 Dec 2026 | 03:36 -0800 | Bugfix | Razan | Fix Bug 1: keep first-load events using a per-page id | `extension/background.js`, `extension/content.js` | `main`, `cb1e363` | pending live test | Done | Preserves first-load events across page lifecycle via per-page ID. |
| 16 Dec 2026 | 13:03 -0800 | Bugfix | Razan | Fix Bug 2: do not let 2 s learning window allowlist risky early requests; update CSP test, add `early-sensitive.html`, and document limits | `extension/guards/netGuard.js`, `test-pages/csp-strict.js`, `test-pages/early-sensitive.html`, `docs/KNOWN_LIMITS.md` | `main`, `c3157b4`, `147d4c8`, `8ac6d67` | pending live test | Done | Prevents early-window allowlisting of risky requests; adds delayed-fetch CSP test and early-sensitive test page. |
| 16 Dec 2026 | 22:17 -0800 | Phase 4 | Razan | Harden `/explain`: load `.env`, fail closed without a key, check key before validation, sanitized 422, bounded cache | `backend/explain.py`, `backend/main.py`, `backend/requirements.txt` | `main`, `27d44d5` | pending backend test | Done | Hardens FastAPI `/explain` endpoint authentication, validation, and caching. |
| 18 Dec 2026 | 22:48 +0530 | Documentation | Agent (for Saif) | Append build log entries for commits `85fd040`–`27d44d5` and record Node test verification | `docs/BUILD_LOG.md` | Working tree | `export.test.js`: PASS; `chunked.test.js`: PASS | Review | Appended per append-only rule; awaiting Saif acceptance and live browser/backend tests. |
| 18 Dec 2026 | 23:15 +0530 | Pre-Freeze + P0/P1 | Agent (for Saif) | Generate icons/design/demo assets, complete pre-freeze docs & audits, build landing page, and implement P0 & P1 features | `extension/icons/`, `design/`, `demo/`, `website/`, `docs/`, `README.md`, `extension/` | `main` (working tree) | `patterns`: 52/52; `risk`: 25/25; `paste`: 15/15; `export`: PASS; `chunked`: PASS; backend `/explain`: 200/401 | Review | Live Chrome manual smoke test (`docs/smoke-test.md`) still requires reloading unpacked extension in Chrome. |
| 19 Dec 2026 | 09:05 +0530 | QA + Submission | Agent (for Saif) | Import v0 Next.js landing page + `/api/explain` proxy, verify live Chrome smoke test & 3 real sites, fix `agentGuard.js`/`formGuard.js`, update docs & `SUBMISSION.md` | `website/`, `extension/guards/`, `docs/`, `README.md`, `.gitignore` | `main` (working tree) | Smoke test (Pages A/B/C) + 3 real sites: PASS; `next build`: PASS; Node & unit tests: PASS | Review | Ready for 24 Dec freeze tag and final demo video link in `docs/SUBMISSION.md`. |

## Decisions

- Use one shared `self.SentinelX` namespace across extension modules.
- Use `REAL_SITE_MIN_POINTS = 1` on localhost/demo pages and `2` on non-local sites.
- MVP behavior is never-block: SentinelX warns and reports; it does not block requests or page actions.
- Store event sessions per tab under `events:<tabId>` in `chrome.storage.session`, with event evidence capped at 200 characters and event count capped at 200.

## Blockers

- Pattern case 38 remains open.
- A live Chrome smoke test has not been recorded in the repository.
- Cross-owner review, false-positive tracking, privacy audit, permission review, and freeze checklist are still unassigned.
- The `v0.0-hello` tag was requested but was not found in the current local tag list.
