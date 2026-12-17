import httpx, pytest
from backend import llm
from backend.config import Settings

REQ = httpx.Request("POST", "https://x")
def resp(code, **kw): return httpx.Response(code, request=REQ, **kw)

@pytest.fixture(autouse=True)
def groq_env(monkeypatch):
    monkeypatch.setattr(llm, "get_settings", lambda: Settings(llm_provider="groq", groq_api_key="k", groq_model="old-model",
                                                            groq_fallback_models=""))
    monkeypatch.setattr(llm, "_exhausted", {})

def test_404_shows_groq_message_and_available_models(monkeypatch):
    monkeypatch.setattr(httpx, "post", lambda *a, **k: resp(404, json={"error": {"message": "The model `old-model` does not exist"}}))
    monkeypatch.setattr(httpx, "get", lambda *a, **k: resp(200, json={"data": [{"id": "openai/gpt-oss-20b"}, {"id": "openai/gpt-oss-120b"}]}))
    with pytest.raises(llm.LLMError) as e:
        llm.complete("s", "u")
    m = str(e.value)
    assert "old-model" in m and "openai/gpt-oss-20b" in m and "GROQ_MODEL" in m

def test_json_mode_rejected_falls_back_without_it(monkeypatch):
    calls = []
    def post(url, headers, json, timeout):
        calls.append("response_format" in json)
        return resp(400, text="response_format not supported") if json.get("response_format") else resp(200, json={"choices": [{"message": {"content": "{}"}}]})
    monkeypatch.setattr(httpx, "post", post)
    assert llm.complete("s", "u") == "{}" and calls == [True, False]

OK = {"choices": [{"message": {"content": "{}"}}]}
TPM = {"error": {"message": "Rate limit reached ... on tokens per minute (TPM): Limit 8000. Please try again in 25.3s."}}

@pytest.fixture
def sleeps(monkeypatch):
    waits = []
    monkeypatch.setattr(llm, "_sleep", waits.append)
    return waits

def test_rate_limit_gives_up_with_groq_message(monkeypatch, sleeps):
    monkeypatch.setattr(httpx, "post", lambda *a, **k: resp(429, json=TPM))
    with pytest.raises(llm.LLMError, match="Rate limited") as e:
        llm.complete("s", "u")
    assert "tokens per minute" in str(e.value)
    assert len(sleeps) == llm.RATE_LIMIT_RETRIES

def test_rate_limit_waits_retry_after_then_succeeds(monkeypatch, sleeps):
    out = iter([resp(429, headers={"retry-after": "7"}, json=TPM), resp(200, json=OK)])
    monkeypatch.setattr(httpx, "post", lambda *a, **k: next(out))
    assert llm.complete("s", "u") == "{}" and sleeps == [7.0]

def test_rate_limit_wait_parsed_from_message_and_capped(monkeypatch, sleeps):
    out = iter([resp(429, json=TPM), resp(429, text="Please try again in 3m2s"), resp(200, json=OK)])
    monkeypatch.setattr(httpx, "post", lambda *a, **k: next(out))
    assert llm.complete("s", "u") == "{}"
    assert sleeps == [25.3, llm.MAX_RATE_LIMIT_WAIT]

def test_json_validate_failure_retries_without_json_mode(monkeypatch, sleeps):
    calls = []
    def post(url, headers, json, timeout):
        calls.append("response_format" in json)
        if json.get("response_format"):
            return resp(400, json={"error": {"message": "Failed to validate JSON. Please adjust your prompt.", "code": "json_validate_failed"}})
        return resp(200, json=OK)
    monkeypatch.setattr(httpx, "post", post)
    assert llm.complete("s", "u") == "{}" and calls == [True, False]

def test_other_400_is_not_retried(monkeypatch, sleeps):
    calls = []
    def post(url, headers, json, timeout):
        calls.append(1)
        return resp(400, json={"error": {"message": "context length exceeded"}})
    monkeypatch.setattr(httpx, "post", post)
    with pytest.raises(llm.LLMError, match="context length"):
        llm.complete("s", "u")
    assert calls == [1]

TPD = {"error": {"message": "Rate limit reached for model `m` ... on tokens per day (TPD): Limit 200000, Used 199549, "
                            "Requested 1826. Please try again in 9m37.5s."}}

@pytest.fixture
def backups(monkeypatch):
    monkeypatch.setattr(llm, "get_settings", lambda: Settings(llm_provider="groq", groq_api_key="k", groq_model="a",
                                                            groq_fallback_models=" b , a,c"))

@pytest.fixture
def clock(monkeypatch):
    t = [1000.0]
    monkeypatch.setattr(llm, "_now", lambda: t[0])
    return t

def test_models_are_primary_then_unique_backups(backups):
    assert llm.groq_models(llm.get_settings()) == ["a", "b", "c"]

def test_daily_limit_switches_to_backup_without_waiting(monkeypatch, sleeps, backups, clock):
    calls = []
    def post(url, headers, json, timeout):
        calls.append(json["model"])
        return resp(429, json=TPD) if json["model"] == "a" else resp(200, json=OK)
    monkeypatch.setattr(httpx, "post", post)
    assert llm.complete("s", "u") == "{}"
    assert calls == ["a", "b"] and sleeps == []
    assert llm.complete("s", "u") == "{}"
    assert calls == ["a", "b", "b"]          # the exhausted model is skipped, not asked again
    clock[0] += 9 * 60 + 38                  # after the time Groq gave, the main model is tried again
    assert llm.complete("s", "u") == "{}" and calls[3:] == ["a", "b"]

def test_all_models_out_of_daily_budget_fails_fast_with_plain_message(monkeypatch, sleeps, backups, clock):
    monkeypatch.setattr(httpx, "post", lambda *a, **k: resp(429, json=TPD))
    with pytest.raises(llm.LLMError) as e:
        llm.complete("s", "u")
    m = str(e.value)
    assert "daily limit" in m and "about 10 minutes" in m and all(x in m for x in "abc")
    assert "GROQ_FALLBACK_MODELS" not in m and sleeps == []

def test_daily_limit_without_backups_suggests_them(monkeypatch, sleeps, clock):
    calls = []
    monkeypatch.setattr(httpx, "post", lambda *a, **k: calls.append(1) or resp(429, json=TPD))
    with pytest.raises(llm.LLMError, match="GROQ_FALLBACK_MODELS"):
        llm.complete("s", "u")
    assert calls == [1] and sleeps == []

def test_per_minute_limit_still_waits_on_same_model(monkeypatch, sleeps, backups, clock):
    calls = []
    out = iter([resp(429, json=TPM), resp(200, json=OK)])
    monkeypatch.setattr(httpx, "post", lambda url, headers, json, timeout: calls.append(json["model"]) or next(out))
    assert llm.complete("s", "u") == "{}" and calls == ["a", "a"] and sleeps == [25.3]
