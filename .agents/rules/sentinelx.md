# SentinelX rules
Project: Chrome extension (Manifest V3) + FastAPI backend. Detects hidden prompt
injection, form/network tampering and sensitive pastes; shows them in a timeline.

## Hard rules
- Plain JavaScript, HTML, CSS only in extension/. No frameworks, no build step, no new packages without asking.
- Every detection creates an event: {id, type, risk, title, reason, evidence, location, time}.
  type: hidden_instruction | invisible_chars | form_action_changed | suspicious_request | paste_secret | postmessage
  risk: low | medium | high. evidence max 200 chars, never form values.
- Detection is rule-based. The backend LLM only explains a flagged snippet.
- PRIVACY: never store, log or send form values, passwords, cookies or request bodies.
- Popup talks to background only via: GET_EVENTS, CLEAR_EVENTS, GET_COMPARE, HIGHLIGHT{on}, SAFE_COPY, EXPLAIN{eventId}, GET_SETTINGS, SET_SETTINGS{settings}.
- In-page UI must use Shadow DOM. No alert/confirm in final code.
- The page-world bridge uses source: 'sentinelx-injected' (with the hyphen) on both sides.
- Risk: hidden text 3+ pattern points = High, 1-2 = Medium. Invisible chars only = Low (Medium if >20).
- Score = max(0, 100 - 25*high - 10*medium - 3*low).
- Keep code simple and commented. After each change, tell me how to reload the extension and how to test.