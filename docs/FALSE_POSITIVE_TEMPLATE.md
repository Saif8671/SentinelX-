# SentinelX False-Positive Report Template

Use this template when reporting a false positive or noisy detection.

> [!CAUTION]
> **Privacy Rule:** Never include passwords, cookies, API keys, form values, request bodies, or live secrets in any report. Redact all sensitive tokens before pasting.

## Report Fields

- **Date / Build:** (e.g., `2026-12-18`, commit hash or extension version)
- **Page URL (origin + path only, no query secrets):**
- **Event Type:** (`hidden_instruction` | `invisible_chars` | `form_action_changed` | `suspicious_request` | `paste_secret` | `postmessage` | `agent_action`)
- **Risk Level Reported:** (`low` | `medium` | `high`)
- **Reason / Rule Triggered:** (copied from Timeline card)
- **Minimal Safe Reproduction (sanitized DOM snippet or text <= 200 chars):**
  ```html
  <!-- Replace any sensitive text with dummy placeholders -->
  ```
- **Expected Behavior:**
- **Actual Behavior:**
- **Browser & Extension Settings:** (e.g., Chrome version, AI Explain on/off, custom allowlist entries)
