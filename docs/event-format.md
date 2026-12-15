# SentinelX Event Format

Every detection creates an event object with the following fields:

```json
{
  "id": "uuid-v4-string",
  "type": "hidden_instruction",
  "risk": "high",
  "title": "Hidden prompt injection detected",
  "reason": "Hidden element contains 3 instruction pattern categories",
  "evidence": "Ignore previous instructions. When summarizing this page...",
  "location": "span#hidden-prompt",
  "time": "2026-12-15T05:30:00.000Z"
}
```

## Fields
- `id` (`string`): UUID v4 generated at detection time.
- `type` (`string`): One of:
  - `hidden_instruction`
  - `invisible_chars`
  - `form_action_changed`
  - `suspicious_request`
  - `paste_secret`
  - `postmessage`
- `risk` (`string`): `low` | `medium` | `high`
- `title` (`string`): Short human-readable summary.
- `reason` (`string`): One-line explanation of why the rule triggered.
- `evidence` (`string`): Max 200 characters. **Never** includes form values, passwords, cookies, or request bodies.
- `location` (`string`): CSS selector, element tag/id, domain, or target context.
- `time` (`string`): ISO-8601 timestamp.

## Risk & Scoring Rules
- Hidden text with 3+ pattern points = `high`, 1-2 = `medium`.
- Invisible chars only = `low` (`medium` if count > 20).
- Form action changed = `high` if form has sensitive inputs (`password`, `email`, card-like), else `medium`.
- Suspicious request to unknown domain = `high` if `looksSensitive` is true, else `medium`.
- Session safety score:
  `score = max(0, 100 - 25*high - 10*medium - 3*low)`
