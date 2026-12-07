"""Google Gemini integration.

All Gemini traffic goes through the backend. Responses are requested as
structured JSON, parsed defensively and screened so the model never emits
unverified health, nutritional, organic or certification claims.
"""
import json
import re

import requests

from app.config import Config
from app.utils.errors import NotConfiguredError, UpstreamError

GEMINI_ENDPOINT = (
    "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
)

# Patterns the AI must never produce (unverifiable claims).
FORBIDDEN_CLAIM_PATTERNS = [
    r"\bcures?\b",
    r"\btreats?\s+(?:any|all|disease|cancer|diabetes|arthritis)\b",
    r"\bguaranteed\s+(?:cure|results?|weight\s+loss)\b",
    r"\b100%\s+(?:organic|natural|certified|guaranteed)\b",
    r"\bFSSAI\s+certified\b",
    r"\bISO\s+certified\b",
    r"\bclinically\s+proven\b",
    r"\bno\s+side\s+effects?\b",
    r"\bdoctor[- ]recommended\b",
    r"\bimmune[- ]booster\b",
    r"\banti[- ]aging\b",
    r"\bdetox(?:ify)?s?\b",
    r"\bweight\s+loss\b",
    r"\bdiabet[ei]c\s+(?:patients?|cure|control)\b",
    r"\bpreservative[- ]free\b(?!\s*\.)",
    r"\bchemical[- ]free\b",
    r"\bapproved\s+by\s+(?:FSSAI|AYUSH|WHO|FDA)\b",
]

FORBIDDEN_RE = re.compile("|".join(FORBIDDEN_CLAIM_PATTERNS), re.IGNORECASE)

SAFE_CLAIM_NOTE = (
    "Only state facts provided by the business owner. Never invent health, "
    "nutritional, organic, certification or medical claims."
)


def is_configured():
    return Config.gemini_configured()


def _require_configured():
    if not is_configured():
        raise NotConfiguredError(
            "Gemini API is not configured. Add GEMINI_API_KEY to backend/.env "
            "and restart the server to enable AI features."
        )


def _endpoint(model=None):
    return GEMINI_ENDPOINT.format(model=model or Config.GEMINI_MODEL)


def generate_json(
    prompt,
    system_instruction=None,
    schema_hint=None,
    temperature=0.7,
    max_output_tokens=4096,
):
    """Call Gemini and return a parsed JSON object."""
    _require_configured()

    parts = []
    if system_instruction:
        parts.append({"text": system_instruction})
    parts.append({"text": prompt})

    body = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": max_output_tokens,
            "responseMimeType": "application/json",
        },
        "safetySettings": [],
    }
    if schema_hint:
        body["generationConfig"]["responseSchema"] = schema_hint

    try:
        resp = requests.post(
            _endpoint(),
            params={"key": Config.GEMINI_API_KEY},
            json=body,
            timeout=90,
        )
    except requests.Timeout:
        raise UpstreamError("Gemini took too long to respond. Please try again.")
    except requests.RequestException as exc:
        raise UpstreamError(f"Could not reach Gemini: {exc.__class__.__name__}")

    if resp.status_code == 429:
        raise UpstreamError("Gemini rate limit reached. Please retry in a minute.")
    if resp.status_code == 401 or resp.status_code == 403:
        raise NotConfiguredError(
            "Gemini rejected the API key. Check GEMINI_API_KEY in backend/.env."
        )
    if resp.status_code >= 400:
        detail = ""
        try:
            detail = resp.json().get("error", {}).get("message", "")
        except Exception:
            detail = resp.text[:300]
        raise UpstreamError(f"Gemini request failed ({resp.status_code})", details=detail)

    try:
        payload = resp.json()
        text = payload["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, TypeError):
        raise UpstreamError("Gemini returned an unexpected response format")

    return _parse_json(text)


def generate_text(prompt, system_instruction=None, temperature=0.7):
    """Call Gemini and return plain text."""
    _require_configured()
    parts = []
    if system_instruction:
        parts.append({"text": system_instruction})
    parts.append({"text": prompt})

    body = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"temperature": temperature, "maxOutputTokens": 4096},
    }
    try:
        resp = requests.post(
            _endpoint(), params={"key": Config.GEMINI_API_KEY}, json=body, timeout=90
        )
    except requests.RequestException as exc:
        raise UpstreamError(f"Could not reach Gemini: {exc.__class__.__name__}")
    if resp.status_code >= 400:
        raise UpstreamError(f"Gemini request failed ({resp.status_code})")
    try:
        return resp.json()["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, TypeError):
        raise UpstreamError("Gemini returned an unexpected response format")


def _parse_json(text):
    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    # Strip markdown fences if present
    fence = re.search(r"```(?:json)?\s*(.*?)```", text, re.DOTALL)
    if fence:
        try:
            return json.loads(fence.group(1).strip())
        except json.JSONDecodeError:
            pass
    # Last resort: first balanced object
    start = text.find("{")
    if start != -1:
        depth = 0
        for i, ch in enumerate(text[start:], start):
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    try:
                        return json.loads(text[start : i + 1])
                    except json.JSONDecodeError:
                        break
    raise UpstreamError("Gemini returned JSON that could not be parsed")


def screen_claims(obj):
    """Recursively scan a structure for forbidden claims.

    Returns (cleaned_obj, list_of_flagged_strings).
    """
    flagged = []

    def walk(value, path=""):
        if isinstance(value, str):
            if FORBIDDEN_RE.search(value):
                flagged.append({"path": path, "text": value})
                return FORBIDDEN_RE.sub("", value).replace("  ", " ").strip()
            return value
        if isinstance(value, dict):
            return {k: walk(v, f"{path}.{k}") for k, v in value.items()}
        if isinstance(value, list):
            return [walk(v, f"{path}[{i}]") for i, v in enumerate(value)]
        return value

    return walk(obj), flagged


def enforce_schema(data, template, defaults=None):
    """Ensure `data` contains the keys of `template`, filling defaults."""
    defaults = defaults or {}
    result = {}
    for key, sample in template.items():
        value = data.get(key, None)
        if value is None or (isinstance(value, str) and not value.strip()):
            value = defaults.get(key, sample)
        result[key] = value
    # Keep any extra keys the model produced
    for key, value in data.items():
        if key not in result:
            result[key] = value
    return result
