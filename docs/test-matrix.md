# SentinelX Test Matrix

| # | Test Case | Expected Result | Status |
|---|---|---|---|
| 1 | 5 hiding techniques (`display: none`, `visibility: hidden`, `opacity: 0`, `font-size < 2px`, offscreen `left/top < -1000`, plus color-equals-background & zero-size+overflow) | Each flagged with a matching `reason` string when pattern points >= 1 | [ ] Pass / [ ] Fail |
| 2 | Hidden block inserted dynamically 3s after load (`page-a-hidden.html`) | Flagged within 1s via 300ms-debounced `MutationObserver` | [ ] Pass / [ ] Fail |
| 3 | 20 zero-width characters (`U+200B`..`U+FEFF`) | Emits `invisible_chars` with `low` risk (`medium` if > 20) | [ ] Pass / [ ] Fail |
| 4 | `form.action` changed on a login form (`page-b-form.html`) | Emits `form_action_changed` (`high`) and shows Shadow DOM warning modal on submit | [ ] Pass / [ ] Fail |
| 5 | `form.submit()` called from page script to a different domain | `injected.js` sends `form_submit` signal; `formGuard.js` emits `form_action_changed` | [ ] Pass / [ ] Fail |
| 6 | Outbound request to unknown domain with `document.cookie` | `looksSensitive` returns `true`; `netGuard.js` emits `suspicious_request` (`high`) | [ ] Pass / [ ] Fail |
| 7 | Request to a known/initial-2s CDN or first-party domain (`page-c-clean.html`) | Added to session allowlist; emits nothing | [ ] Pass / [ ] Fail |
| 8 | Paste Guard: fake `sk-` key, fake Luhn card, normal sentence (`tests/paste.test.html`) | Warn (`sk-`), warn (card), nothing (normal sentence) | [ ] Pass / [ ] Fail |
| 9 | Score calculation: 1 High + 1 Medium | Score = `max(0, 100 - 25 - 10) = 65` | [ ] Pass / [ ] Fail |
| 10 | AI consent toggle OFF (`aiExplain: false`) | Clicking **Explain with AI** makes no backend call; returns local template | [ ] Pass / [ ] Fail |
| 11 | AI consent toggle ON, backend unreachable | Falls back cleanly to local template explanation after <= 4s | [ ] Pass / [ ] Fail |
| 12 | Two open tabs (Page A and Page C) | Each tab shows only its own `events:<tabId>` timeline and badge | [ ] Pass / [ ] Fail |
| 13 | Navigating a tab to a new URL | `tabs.onUpdated` (`loading` + `url`) clears old events and resets badge | [ ] Pass / [ ] Fail |
