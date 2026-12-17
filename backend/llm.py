"""Provider abstraction: swap LLMs via env vars only."""
import re, time
import httpx
from backend.config import get_settings

class LLMError(Exception):
    pass

GROQ = "https://api.groq.com/openai/v1"
RATE_LIMIT_RETRIES = 4      # waits on a per-minute 429 before giving up
MAX_RATE_LIMIT_WAIT = 65.0  # seconds; Groq's token-per-minute window resets within a minute
DAILY_LIMIT_FALLBACK = 600.0  # seconds to skip a model whose daily budget ran out, if Groq gives no time
_sleep = time.sleep         # patched in tests
_now = time.monotonic       # patched in tests
_exhausted: dict[str, float] = {}  # model -> when (by _now) its daily budget should have room again

def _wait_hint(r: httpx.Response) -> float | None:
    """Seconds Groq asks us to wait: the retry-after header, else 'try again in 9m37.5s' in the message."""
    try:
        return float(r.headers.get("retry-after", ""))
    except ValueError:
        m = re.search(r"try again in (?:(\d+)h)?(?:(\d+)m)?([\d.]+)s", r.text)
        if m:
            return int(m.group(1) or 0) * 3600 + int(m.group(2) or 0) * 60 + float(m.group(3))
    return None

def _retry_after(r: httpx.Response) -> float:
    """How long to wait out a per-minute limit: Groq's hint, else 20s, capped."""
    wait = _wait_hint(r)
    return min(max(wait if wait is not None else 20.0, 1.0), MAX_RATE_LIMIT_WAIT)

def _is_daily_limit(r: httpx.Response) -> bool:
    """A 429 for the daily token or request budget: waiting a minute cannot fix it, so don't retry."""
    return r.status_code == 429 and bool(re.search(r"per day|\((?:TPD|RPD)\)", r.text))

def groq_models(s) -> list[str]:
    """GROQ_MODEL first, then the backups from GROQ_FALLBACK_MODELS, without repeats."""
    out = []
    for m in [s.groq_model, *s.groq_fallback_models.split(",")]:
        m = m.strip()
        if m and m not in out:
            out.append(m)
    return out

def _minutes(sec: float) -> str:
    m = max(1, round(sec / 60))
    return f"about {m} minute{'s' if m != 1 else ''}" if m < 90 else f"about {round(m / 60)} hours"

def _daily_error(waits: dict[str, float], has_backups: bool) -> str:
    when = ", ".join(f"{m} has room again in {_minutes(w)}" for m, w in waits.items())
    tip = ("" if has_backups else
           " Tip: set GROQ_FALLBACK_MODELS in .env to other models your key can use (e.g. openai/gpt-oss-120b); "
           "each Groq model has its own daily budget.")
    return f"Groq's free daily limit is used up ({when}). Please try again later.{tip}"

def _is_json_mode_failure(r: httpx.Response) -> bool:
    """Groq rejects a request when the model doesn't support JSON mode, or when JSON mode fails to produce valid JSON."""
    return r.status_code == 400 and any(s in r.text for s in ("response_format", "json_validate_failed", "Failed to validate JSON"))

def _groq_error(r: httpx.Response, key: str) -> str:
    """Explain a Groq failure using Groq's own message; on 404 also list the models this key can use."""
    try:
        msg = r.json()["error"]["message"]
    except Exception:
        msg = r.text[:300]
    extra = ""
    if r.status_code == 404:
        try:
            ids = sorted(m["id"] for m in httpx.get(f"{GROQ}/models", headers={"Authorization": f"Bearer {key}"}, timeout=15).json()["data"])
            extra = " Models available to your key: " + ", ".join(ids[:30]) + ". Set GROQ_MODEL to one of these."
        except Exception:
            extra = " (Could not fetch the model list.) The model name is probably retired; check console.groq.com/docs/models."
    return f"Groq HTTP {r.status_code}: {msg}.{extra}"

def complete(system: str, user: str, json_mode: bool = True, timeout: float = 90) -> str:
    s = get_settings()
    try:
        if s.llm_provider == "groq":
            if not s.groq_api_key or not s.groq_model:
                raise LLMError("GROQ_API_KEY and GROQ_MODEL must be set")
            headers = {"Authorization": f"Bearer {s.groq_api_key}"}
            models = groq_models(s)
            def post(body: dict) -> httpx.Response:
                # Free tiers cap tokens per minute; wait out such a 429 instead of failing the whole workflow step.
                # A daily-limit 429 is returned at once: the caller moves on to a backup model.
                for attempt in range(RATE_LIMIT_RETRIES + 1):
                    resp = httpx.post(f"{GROQ}/chat/completions", headers=headers, json=body, timeout=timeout)
                    if resp.status_code != 429 or attempt == RATE_LIMIT_RETRIES or _is_daily_limit(resp):
                        return resp
                    _sleep(_retry_after(resp))
                return resp
            daily: dict[str, float] = {}
            for model in models:
                left = _exhausted.get(model, 0.0) - _now()
                if left > 0:  # known to be out of daily budget: don't spend a request finding out again
                    daily[model] = left
                    continue
                body = {"model": model, "temperature": 0.7,
                        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
                if json_mode:
                    body["response_format"] = {"type": "json_object"}
                r = post(body)
                if json_mode and _is_json_mode_failure(r):
                    body.pop("response_format")  # JSON mode unsupported or failed; the prompt already demands JSON
                    r = post(body)
                if _is_daily_limit(r):
                    wait = _wait_hint(r) or DAILY_LIMIT_FALLBACK
                    _exhausted[model] = _now() + wait
                    daily[model] = wait
                    continue
                if r.status_code == 429:
                    raise LLMError(f"Rate limited by Groq after {RATE_LIMIT_RETRIES} retries. {_groq_error(r, s.groq_api_key)}")
                if r.status_code >= 400:
                    raise LLMError(_groq_error(r, s.groq_api_key))
                _exhausted.pop(model, None)
                return r.json()["choices"][0]["message"]["content"] or ""
            raise LLMError(_daily_error(daily, len(models) > 1))
        if s.llm_provider == "ollama":
            if not s.ollama_model:
                raise LLMError("OLLAMA_MODEL must be set")
            body = {"model": s.ollama_model, "stream": False,
                    "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
            if json_mode:
                body["format"] = "json"
            r = httpx.post(f"{s.ollama_host}/api/chat", json=body, timeout=timeout * 3)
            r.raise_for_status()
            return r.json()["message"]["content"]
        raise LLMError(f"Unknown LLM_PROVIDER '{s.llm_provider}'")
    except httpx.HTTPError as e:
        raise LLMError(f"LLM request failed: {e}") from e
