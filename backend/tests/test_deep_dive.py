import json
import pytest
from backend import llm, main
from backend.agents import deep_dive as dd
from backend.models.db import DeepDive
from backend.schemas.deep_dive import XFact, XMarket, XNumber, XLevel, XSom
from backend.tools import search, safe_fetch
from backend.tests.test_flow import client, BODY, fake_json, mock_stages  # noqa: F401 (autouse fixture)

PAGE = ("Acme Bookings costs $29 per month for the Pro plan. Acme was founded in 2016 and has 40 employees. "
        "Travellers on r/solotravel often ask how to reserve popular restaurants abroad.")

def ev_with_page():
    ev = dd.Evidence()
    ev.add("https://acme.com/pricing", "Acme pricing", PAGE, PAGE)
    return ev

# ---------- verification rules ----------

def test_fact_is_verified_only_with_a_matching_quote():
    ev = ev_with_page()
    ok = dd.settle(XFact(label="Price", value="$29/month", kind="fact", quote="costs $29 per month for the Pro plan", source_url="https://acme.com/pricing"), ev)
    assert ok["status"] == "verified" and ok["source_url"] == "https://acme.com/pricing"
    # Wrong URL cited, but the quote exists in another retrieved source: still verified, pointing at the right page.
    moved = dd.settle(XFact(value="2016", kind="fact", quote="Acme was founded in 2016 and has", source_url="https://elsewhere.com"), ev)
    assert moved["status"] == "verified" and moved["source_url"] == "https://acme.com/pricing"

def test_unverified_numbers_are_never_shown_as_facts():
    ev = ev_with_page()
    invented = dd.settle(XFact(label="Employees", value="250", kind="fact", quote="has 250 employees worldwide"), ev)
    assert invented == {"label": "Employees", "value": "", "status": "unavailable"}
    # Strict fields drop even a model 'estimate' of a hard number.
    assert dd.settle(XFact(value="about 300", kind="estimate"), ev, strict=True)["status"] == "unavailable"
    # Non-strict estimates and judgements stay, clearly labelled.
    assert dd.settle(XFact(value="$20-40/month", kind="estimate"), ev)["status"] == "estimate"
    assert dd.settle(XFact(value="Targets busy planners", kind="interpretation"), ev)["status"] == "interpretation"
    assert dd.settle(None, ev, strict=True, label="Funding")["status"] == "unavailable"

def test_excerpt_keeps_relevant_passages_within_budget():
    text = " ".join(["Filler sentence about nothing."] * 200 + ["Our pricing starts at $10 per month."])
    out = dd.excerpt(text, ["pricing"], 300)
    assert "pricing starts at $10" in out and len(out) <= 320

# ---------- market sizing ----------

def num(low, high, **k): return XNumber(low=low, high=high, **k)

def test_market_math_enforces_nesting_and_labels_estimates():
    m = XMarket(currency="usd", tam=XLevel(definition="All cafés", scope="US", customers=num(30000, 40000)),
                sam=XLevel(definition="Cafés with POS export", customers=num(35000, 50000)),   # wrongly larger than TAM
                som=XSom(timeframe_years=3, capture_pct=num(1, 2), rationale="Solo founder"),
                annual_revenue_per_customer=num(360, 600), confidence="high")
    out = dd.compute_market(m, dd.Evidence())
    tam, sam, som = out["levels"]
    assert out["currency"] == "USD" and tam["value"] == {"low": 30000 * 360, "high": 40000 * 600}
    assert sam["customers"]["high"] <= tam["customers"]["high"] and out["notes"]             # clamped, with an explanation
    assert som["value"]["high"] <= sam["value"]["high"] <= tam["value"]["high"]
    assert som["customers"]["low"] == pytest.approx(sam["customers"]["low"] * 0.01)
    assert out["confidence"] == "low"                                                        # nothing verified

def test_market_without_revenue_per_customer_is_insufficient_data():
    m = XMarket(tam=XLevel(customers=num(100, 200)), sam=XLevel(customers=num(50, 60)), som=XSom(capture_pct=num(5, 5)))
    out = dd.compute_market(m, dd.Evidence())
    assert all(level["status"] == "insufficient_data" and level["value"] is None for level in out["levels"])

def test_aggressive_capture_rate_is_flagged():
    m = XMarket(tam=XLevel(customers=num(100, 100)), sam=XLevel(customers=num(100, 100)),
                som=XSom(timeframe_years=2, capture_pct=num(25, 30)), annual_revenue_per_customer=num(10, 10))
    assert any("aggressive" in n for n in dd.compute_market(m, dd.Evidence())["notes"])

# ---------- endpoints ----------

def customers_reply():
    return json.dumps({"segments": [{"name": "Solo travellers", "description": "d"}], "early_adopters": "Frequent foodies",
        "needs": ["Book ahead"], "triggers": ["Planning a trip"],
        "channels": [{"type": "subreddit", "name": "r/solotravel", "detail": "Asks about bookings"},
                     {"type": "forum", "name": "Imaginary Travel Forum", "detail": "x"}],
        "search_keywords": ["book restaurant abroad"], "acquisition": [{"channel": "SEO", "tactic": "Guides"}],
        "first_10": ["Post in r/solotravel"], "first_100": ["Partner with creators"],
        "questions": [{"question": "Where can we find them?", "answer": "On **r/solotravel**.",
                       "facts": [{"label": "Community", "value": "r/solotravel", "kind": "fact", "quote": "Travellers on r/solotravel often ask"}]}]})

@pytest.fixture
def web(monkeypatch):
    monkeypatch.setattr(search, "web_search", lambda q, max_results=5, **k: [search.SearchResult("Acme", "https://acme.com/pricing", "Acme pricing")])
    monkeypatch.setattr(safe_fetch, "fetch_page", lambda url, **k: safe_fetch.Page(url, "Acme pricing", PAGE))
    monkeypatch.setattr(main, "_spawn", lambda fn, *a: fn(*a))   # run the research inline

def project_with_ideas(monkeypatch):
    monkeypatch.setattr(llm, "complete", lambda *a, **k: fake_json())
    pid = client.post("/api/projects", json=BODY).json()["id"]
    client.post(f"/api/projects/{pid}/start")
    return pid, client.get(f"/api/projects/{pid}/ideas").json()[0]["id"]

def test_customer_deep_dive_runs_and_verifies_channels(monkeypatch, web):
    pid, iid = project_with_ideas(monkeypatch)
    calls = []
    def fake(system, user, **k):
        calls.append(system)
        return json.dumps({"queries": ["travel reddit"]}) if "plan web searches" in system else customers_reply()
    monkeypatch.setattr(llm, "complete", fake)
    assert client.get(f"/api/projects/{pid}/ideas/{iid}/deep-dives").json()["customers"]["status"] == "idle"
    out = client.post(f"/api/projects/{pid}/ideas/{iid}/deep-dives/customers").json()["customers"]
    assert out["status"] == "ready", out["error"]
    channels = {c["name"]: c for c in out["data"]["channels"]}
    assert channels["r/solotravel"]["status"] == "verified" and channels["Imaginary Travel Forum"]["status"] == "interpretation"
    assert out["data"]["questions"][0]["facts"][0]["status"] == "verified"
    # A finished section is reused, not re-researched, unless forced.
    n = len(calls)
    client.post(f"/api/projects/{pid}/ideas/{iid}/deep-dives/customers")
    assert len(calls) == n
    client.post(f"/api/projects/{pid}/ideas/{iid}/deep-dives/customers?force=true")
    assert len(calls) > n

def test_failed_deep_dive_reports_the_error(monkeypatch, web):
    pid, iid = project_with_ideas(monkeypatch)
    def boom(*a, **k): raise llm.LLMError("Rate limited by Groq")
    monkeypatch.setattr(llm, "complete", boom)
    out = client.post(f"/api/projects/{pid}/ideas/{iid}/deep-dives/market").json()["market"]
    assert out["status"] == "failed" and "Rate limited" in out["error"]

def test_deep_dive_guards(monkeypatch, web):
    pid, iid = project_with_ideas(monkeypatch)
    assert client.post(f"/api/projects/{pid}/ideas/{iid}/deep-dives/nonsense").status_code == 404
    assert client.post(f"/api/projects/{pid}/ideas/{iid}/deep-dives/questions").status_code == 409   # needs research first

def test_interrupted_run_is_marked_failed(monkeypatch):
    pid, iid = project_with_ideas(monkeypatch)
    with main.Session() as db:
        db.add(DeepDive(project_id=pid, idea_id=iid, section="market", status="running", progress="Reading x")); db.commit()
    out = client.get(f"/api/projects/{pid}/ideas/{iid}/deep-dives").json()["market"]
    assert out["status"] == "failed" and "restarted" in out["error"]

def test_customer_schema_accepts_objects_where_text_is_expected():
    from backend.schemas.deep_dive import XCustomers
    x = XCustomers.model_validate({"early_adopters": {"name": "Foodies", "why": "Plan ahead"}, "first_10": [{"step": "Post on reddit"}],
                                   "segments": ["Solo travellers"], "acquisition": ["Write SEO guides"], "needs": "Book early"})
    assert x.early_adopters == "Foodies — Plan ahead" and x.first_10 == ["Post on reddit"]
    assert x.segments[0].name == "Solo travellers" and x.acquisition[0].tactic == "Write SEO guides" and x.needs == ["Book early"]

def test_capture_rate_given_as_fraction_is_read_as_percent_when_rationale_agrees():
    m = XMarket(tam=XLevel(customers=num(1000, 1000)), sam=XLevel(customers=num(1000, 1000)),
                som=XSom(capture_pct=num(0.002, 0.005), rationale="A realistic capture of 0.2-0.5% of SAM."),
                annual_revenue_per_customer=num(10, 10))
    som = dd.compute_market(m, dd.Evidence())["levels"][2]
    assert som["capture_pct"]["low"] == pytest.approx(0.2) and som["value"]["high"] == pytest.approx(1000 * 0.005 * 10)

def test_competitor_profile_accepts_plain_strings_as_unsourced_facts():
    from backend.schemas.deep_dive import XCompetitorProfile
    p = XCompetitorProfile.model_validate({"pricing_model": "Subscription", "price_points": "$29/month", "features": [{"name": "Alerts"}],
                                           "employees": 50, "headline": {"value": "Never miss a table", "kind": "FACT"}})
    assert p.pricing_model.value == "Subscription" and p.pricing_model.kind == "interpretation"
    assert p.price_points[0].value == "$29/month" and p.features == ["Alerts"] and p.headline.kind == "fact"
    # A bare number with no source never survives as a hard fact.
    assert dd.settle(p.employees, dd.Evidence(), strict=True)["status"] == "unavailable"

def test_page_titles_count_as_retrieved_text():
    ev = dd.Evidence()
    ev.add("https://quantara.example", "Bakery, pastry and chocolate software · Quantara", "Plan production.", "Plan production.")
    assert dd._locate("Bakery, pastry and chocolate software · Quantara", None, ev) == "https://quantara.example"
