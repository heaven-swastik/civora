"""3-Tier 100% Free LLM Provider Wrapper (deterministic -> ollama -> groq/gemini free tier)."""
from __future__ import annotations

import json
import sys
import httpx
from app.config import settings

_last_fallback_reason: str | None = None


def get_last_fallback_reason() -> str | None:
    return _last_fallback_reason


def active_provider_info() -> tuple[str, bool]:
    p = settings.llm_provider.lower().strip()
    if p == "groq" and settings.groq_api_key:
        return "groq", False
    if p == "gemini" and settings.gemini_api_key:
        return "gemini", False
    if p == "ollama":
        return "ollama", False
    return "deterministic", True


def call_free_llm_json(system_prompt: str, user_prompt: str, force_deterministic: bool = False) -> tuple[dict | None, str, bool]:
    """Try configured free provider; ALWAYS fail safely to (None, 'deterministic', True)."""
    global _last_fallback_reason
    if force_deterministic:
        _last_fallback_reason = "forced_deterministic"
        return None, "deterministic", True

    provider, is_det = active_provider_info()
    if is_det:
        _last_fallback_reason = "no_llm_provider_configured"
        return None, "deterministic", True

    try:
        if provider == "ollama":
            model = settings.llm_model or settings.ollama_model
            resp = httpx.post(
                f"{settings.ollama_base_url.rstrip('/')}/api/generate",
                json={
                    "model": model,
                    "prompt": f"{system_prompt}\n\n{user_prompt}\nRespond strictly in valid JSON.",
                    "format": "json",
                    "stream": False,
                },
                timeout=settings.llm_timeout_sec,
            )
            resp.raise_for_status()
            _last_fallback_reason = None
            return json.loads(resp.json().get("response", "{}")), f"ollama:{model}", False

        if provider == "groq":
            model = settings.llm_model or "openai/gpt-oss-20b"
            payload = {
                "model": model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "response_format": {"type": "json_object"},
                "temperature": 0.45,
            }
            headers = {"Authorization": f"Bearer {settings.groq_api_key}"}
            resp = httpx.post("https://api.groq.com/openai/v1/chat/completions", headers=headers, json=payload, timeout=settings.llm_timeout_sec)
            if resp.status_code == 429:
                import time as _t
                _t.sleep(0.9)
                resp = httpx.post("https://api.groq.com/openai/v1/chat/completions", headers=headers, json=payload, timeout=settings.llm_timeout_sec)
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]
            _last_fallback_reason = None
            return json.loads(content), f"groq:{model}", False

        if provider == "gemini":
            model = settings.llm_model or "gemini-2.0-flash"
            resp = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={settings.gemini_api_key}",
                json={
                    "contents": [{"parts": [{"text": f"{system_prompt}\n\n{user_prompt}\nReturn JSON only."}]}],
                    "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
                },
                timeout=settings.llm_timeout_sec,
            )
            resp.raise_for_status()
            text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
            _last_fallback_reason = None
            return json.loads(text), f"gemini:{model}", False

    except httpx.HTTPStatusError as exc:
        reason = f"{provider} HTTP {exc.response.status_code}"
        _last_fallback_reason = reason
        print(f"[llm_provider] Fallback to deterministic ({reason})", file=sys.stderr)
        return None, "deterministic", True
    except Exception as exc:
        # Never print API keys or full URLs containing query keys
        reason = f"{provider} {type(exc).__name__}"
        _last_fallback_reason = reason
        print(f"[llm_provider] Fallback to deterministic ({reason})", file=sys.stderr)
        return None, "deterministic", True

    _last_fallback_reason = "unsupported_provider"
    return None, "deterministic", True
