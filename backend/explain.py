import asyncio
import hashlib
import json
import os
from typing import Dict

import httpx

TEMPLATES: Dict[str, Dict[str, str]] = {
    "hidden_instruction": {
        "explanation": "Hidden text on this page contains instruction-like phrases that may attempt to manipulate an AI assistant reading the page.",
        "severity_hint": "High if multiple instruction/exfiltration patterns appear; Medium for a single pattern.",
        "advice": "Use Copy clean text or inspect the highlighted block before letting an AI summarize this page."
    },
    "invisible_chars": {
        "explanation": "This page contains invisible Unicode characters that can hide instructions from human readers while remaining visible to parsers or AI models.",
        "severity_hint": "Low for small counts; Medium when more than 20 invisible characters are present.",
        "advice": "Copy clean text to strip invisible characters before pasting into an AI tool."
    },
    "form_action_changed": {
        "explanation": "A form destination on this page was modified after load or points to a different domain, which can redirect submitted data.",
        "severity_hint": "High when the form collects passwords, emails, or payment fields.",
        "advice": "Verify the destination domain carefully before submitting any form."
    },
    "suspicious_request": {
        "explanation": "A script on this page sent a network request to a domain outside the initial page allowlist.",
        "severity_hint": "High if sensitive field indicators or cookies were detected; otherwise Medium.",
        "advice": "Avoid entering credentials or personal data on pages making unexpected third-party requests."
    },
    "paste_secret": {
        "explanation": "A clipboard paste into an AI chat site matched a sensitive secret or personal identifier pattern.",
        "severity_hint": "High risk of accidental credential or PII exposure.",
        "advice": "Use Mask it to redact the sensitive value before sending your message."
    },
    "postmessage": {
        "explanation": "A cross-frame or page-level postMessage event matched a monitored security rule.",
        "severity_hint": "Review the message origin and target context.",
        "advice": "Avoid interacting with untrusted embedded frames."
    },
}

DEFAULT_TEMPLATE = {
    "explanation": "SentinelX flagged this snippet based on local security rules.",
    "severity_hint": "Review the flagged location and context.",
    "advice": "Proceed with caution on untrusted pages."
}

# In-memory cache keyed by SHA-256 hash of (category, rule, snippet)
_CACHE: Dict[str, Dict[str, str]] = {}
_CACHE_LIMIT = 500


def _cache_key(category: str, rule: str, snippet: str) -> str:
    raw = f"{category}|{rule}|{snippet}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def get_template(category: str) -> Dict[str, str]:
    return dict(TEMPLATES.get(category, DEFAULT_TEMPLATE))


def _cache_result(key: str, result: Dict[str, str]) -> None:
    _CACHE[key] = result
    if len(_CACHE) > _CACHE_LIMIT:
        _CACHE.pop(next(iter(_CACHE)))


async def explain_snippet(snippet: str, category: str, rule: str) -> Dict[str, str]:
    key = _cache_key(category, rule, snippet)
    if key in _CACHE:
        return _CACHE[key]

    api_key = os.getenv("LLM_API_KEY", "").strip()
    api_url = os.getenv("LLM_API_URL", "https://api.openai.com/v1/chat/completions").strip()
    model = os.getenv("LLM_MODEL", "gpt-4o-mini").strip()

    if not api_key:
        result = get_template(category)
        _cache_result(key, result)
        return result

    system_prompt = (
        "You are a concise browser security assistant. Explain why the flagged snippet "
        "is risky in 1-2 sentences. Reply strictly as JSON with keys: "
        "explanation, severity_hint, advice."
    )
    user_prompt = f"Category: {category}\nRule: {rule}\nSnippet: {snippet}"

    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await asyncio.wait_for(
                client.post(
                    api_url,
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": model,
                        "temperature": 0.2,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                    },
                ),
                timeout=4.0,
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"]
            parsed = json.loads(content)
            result = {
                "explanation": str(parsed.get("explanation") or get_template(category)["explanation"]),
                "severity_hint": str(parsed.get("severity_hint") or get_template(category)["severity_hint"]),
                "advice": str(parsed.get("advice") or get_template(category)["advice"]),
            }
            _cache_result(key, result)
            return result
    except Exception:
        result = get_template(category)
        return result
