# SentinelX /explain backend: handover note

Last updated: Dec 20, 2026. Written from backend/main.py on main (commit cfd64e5). No keys are written here; the API key is shared privately.

## Where it runs
- Official backend (Saif): https://sentinelx-6yrm.onrender.com
- My own test deployment: https://sentinelx-explain.onrender.com (no LLM key, so it only returns the built-in templates)
- Render free plan: the service sleeps after about 15 minutes idle, so the first request can take 30 to 60 seconds. Open /health two minutes before a demo.

## Endpoints
| Method | Path | Needs key | Purpose |
|---|---|---|---|
| GET | /health | no | Returns {"status":"ok"} |
| POST | /explain | yes | Explains one finding in plain language |

Header: `X-API-Key: <the key>`. If the key is missing, wrong, or not set on the server, the answer is 401 (the server fails closed).

## Request (POST /explain, JSON)
| Field | Type | Rule |
|---|---|---|
| snippet | string | required, 1 to 500 characters, not blank |
| category | string | required, 1 to 64 characters, not blank. The built-in templates are keyed by it, so use the labels the extension sends |
| rule | string | optional, up to 200 characters |

## Response (200, JSON)
| Field | Type | Note |
|---|---|---|
| explanation | string | plain-language explanation |
| severity_hint | string | short severity sentence |
| advice | string | recommended action |
| highlight | string | optional, empty string if not set |

If there is no LLM key, or the LLM call fails, is slow or is rejected, the server returns the built-in template for the category instead of an error.

## Errors
| Status | When |
|---|---|
| 401 | missing, wrong or unconfigured API key |
| 413 | request body too large (the byte limit is set in main.py) |
| 422 | invalid body, for example a snippet over 500 characters. The answer contains only the location and message, never the snippet text |

## Examples
PowerShell on Windows (curl.exe, JSON piped in because PowerShell strips double quotes with -d):

```powershell
'{"snippet":"example text","category":"CATEGORY_FROM_EXTENSION"}' | curl.exe -s -X POST https://sentinelx-6yrm.onrender.com/explain -H "Content-Type: application/json" -H "X-API-Key: YOUR_KEY" --data-binary "@-"
```

Bash:

```bash
curl -s -X POST https://sentinelx-6yrm.onrender.com/explain \
  -H "Content-Type: application/json" \
  -H "X-API-Key: YOUR_KEY" \
  -d '{"snippet":"example text","category":"CATEGORY_FROM_EXTENSION"}'
```

Response shape (the words differ per call):

```json
{"explanation": "...", "severity_hint": "...", "advice": "...", "highlight": ""}
```

## Server settings (environment variables, set on the host, never in the repo)
- SENTINELX_API_KEY: the key clients must send in X-API-Key.
- LLM_API_KEY, LLM_API_URL, LLM_MODEL: the LLM. Without LLM_API_URL and LLM_MODEL the backend defaults to OpenAI (gpt-4o-mini), so a Groq key alone is rejected and the template is shown. For Groq: LLM_API_URL=https://api.groq.com/openai/v1/chat/completions and LLM_MODEL=openai/gpt-oss-20b (worked on a free account, 100 requests per day).
- LLM_FALLBACK_API_URL, LLM_FALLBACK_API_KEY, LLM_FALLBACK_MODEL: optional second LLM endpoint if the first fails (added by Saif).

## Using it from the extension
extension/config.js currently has BACKEND_URL http://localhost:8000 and a development key. To use the official backend, BACKEND_URL must be set to the URL above and API_KEY to the real key. A key in config.js ships inside the extension, so anyone who unpacks it can read it. The extension waits 10 seconds for the answer; a sleeping free-plan service may take longer, and then the built-in text is shown.

## Not checked in this note
- The exact 413 byte limit (not read from the code).
- The 413 and CORS behaviour of Saif's latest version (tested only on my earlier deployment).
