import os, tempfile, json
d = tempfile.mkdtemp()
# Test databases: see conftest.py.
import pytest
from pydantic import ValidationError
from backend import llm
from backend.agents import validation
REAL_ASSESS = validation.assess_idea   # captured before the autouse fixture mocks it
from backend.schemas.validation import CRITERIA, Weights, BudgetAssumptions
from backend.services import scoring, budget
from backend.tests.test_flow import client, BODY, fake_json, fake_research, mock_stages  # noqa: F401 (autouse fixture)
from backend import llm as _llm

def crit(score): return {c: {"score": score, "explanation": "e", "evidence_backed": c == "feasibility", "source_urls": []} for c in CRITERIA}

def test_weighted_score_is_deterministic_and_weight_sensitive():
    c = crit(3); c["feasibility"]["score"] = 5
    equal = scoring.weighted_score(c, {k: 1 for k in CRITERIA})
    heavy = scoring.weighted_score(c, {**{k: 1 for k in CRITERIA}, "feasibility": 10})
    assert equal == round((3 * 5 + 5) / 6, 2) and heavy > equal
    assert scoring.weighted_score(c, {k: 1 for k in CRITERIA}) == equal

def test_ranking_orders_by_score():
    a = {"1": {"idea_id": 1, "title": "lo", "criteria": crit(2)}, "2": {"idea_id": 2, "title": "hi", "criteria": crit(4)}}
    r = scoring.rank(a, {k: 1 for k in CRITERIA})
    assert [x["title"] for x in r] == ["hi", "lo"] and r[0]["evidence_backed_criteria"] == 1

def test_weights_validation():
    with pytest.raises(ValidationError): Weights(weights={"feasibility": 1})
    with pytest.raises(ValidationError): Weights(weights={k: 0 for k in CRITERIA})

def test_budget_math():
    a = BudgetAssumptions(hourly_rate=10, monthly_hosting=20, monthly_marketing=30, one_time_tools=100, contingency_pct=10, months_of_runway=2)
    b = budget.compute_budget(a, weeks=4, team_size=2, project_budget=5000, currency="USD")
    assert b["dev_hours"] == 160 and b["development_cost"] == 1600 and b["one_time_total"] == 1700
    assert b["monthly_operating"] == 50 and b["total"] == round((1700 + 100) * 1.1, 2) and b["within_budget"]
    z = budget.compute_budget(BudgetAssumptions(), 4, 2, 5000, "USD")
    assert z["all_prices_zero"] and z["total"] == 0

RES = {"competitors": [], "claims": [], "sources": [{"url": "https://real.com", "verification_status": "fetched_verified"}], "missing_information": []}
def llm_scores(score, urls):
    return json.dumps({"scores": {c: {"score": score, "explanation": "x", "source_urls": urls} for c in CRITERIA},
                       "challenge": {"counterarguments": ["it may fail"]}})

def test_validation_caps_unbacked_claims_and_drops_fake_citations(monkeypatch):
    monkeypatch.setattr(llm, "complete", lambda *a, **k: llm_scores(5, ["https://invented.com"]))
    r = REAL_ASSESS({"id": 1, "title": "t"}, RES, {})
    assert r["criteria"]["demand_evidence"]["score"] == 3 and not r["criteria"]["demand_evidence"]["evidence_backed"]
    assert r["criteria"]["differentiation"]["score"] == 3 and r["criteria"]["feasibility"]["score"] == 5
    assert all(c["source_urls"] == [] for c in r["criteria"].values())

def test_validation_accepts_verified_citation(monkeypatch):
    monkeypatch.setattr(llm, "complete", lambda *a, **k: llm_scores(4, ["https://real.com"]))
    r = REAL_ASSESS({"id": 1, "title": "t"}, RES, {})
    assert r["criteria"]["demand_evidence"]["evidence_backed"] and r["criteria"]["demand_evidence"]["score"] == 4

def test_validation_rejects_incomplete_output(monkeypatch):
    monkeypatch.setattr(llm, "complete", lambda *a, **k: json.dumps({"scores": {}, "challenge": {}}))
    with pytest.raises(llm.LLMError): REAL_ASSESS({"id": 1, "title": "t"}, RES, {})

def _to_checkpoint_2(monkeypatch):
    monkeypatch.setattr(_llm, "complete", lambda *a, **k: fake_json())
    pid = client.post("/api/projects", json=BODY).json()["id"]
    client.post(f"/api/projects/{pid}/start")
    ids = [i["id"] for i in client.get(f"/api/projects/{pid}/ideas").json()]
    assert client.post(f"/api/projects/{pid}/approve-ideas", json={"selected_ids": ids[:2]}).status_code == 200
    return pid, ids

def test_full_flow_checkpoint_2_and_blueprint(monkeypatch):
    pid, ids = _to_checkpoint_2(monkeypatch)
    v = client.get(f"/api/projects/{pid}/validation").json()
    assert len(v["assessments"]) == 2 and len(v["ranking"]) == 2
    w = {k: 1 for k in CRITERIA}
    assert client.post(f"/api/projects/{pid}/validation/score", json={"weights": w}).status_code == 200
    assert client.post(f"/api/projects/{pid}/validation/score", json={"weights": {"x": 1}}).status_code == 422
    assert client.get(f"/api/projects/{pid}/blueprint").status_code == 404
    assert client.post(f"/api/projects/{pid}/approve-mvp", json={"idea_id": ids[5], "reasoning": "because"}).status_code == 422
    ok = client.post(f"/api/projects/{pid}/approve-mvp", json={"idea_id": ids[1], "reasoning": "my own pick", "constraints": "no mobile"})
    assert ok.status_code == 200 and ok.json()["workflow_status"] == "blueprint_ready"
    assert client.post(f"/api/projects/{pid}/approve-mvp", json={"idea_id": ids[1], "reasoning": "again"}).status_code == 409
    bp = client.get(f"/api/projects/{pid}/blueprint").json()
    assert bp["budget"]["dev_hours"] == 3 * BODY["team_size"] * 20          # weeks = last roadmap week (3)
    upd = client.post(f"/api/projects/{pid}/budget", json={"hourly_rate": 10, "contingency_pct": 0}).json()
    assert upd["budget"]["development_cost"] == 3 * BODY["team_size"] * 20 * 10
    assert client.get(f"/api/projects/{pid}/blueprint").json()["budget"]["development_cost"] == upd["budget"]["development_cost"]

def test_planning_failure_and_retry(monkeypatch):
    from backend.agents import planner
    pid, ids = _to_checkpoint_2(monkeypatch)
    good = planner.build_blueprint
    def boom(*a, **k): raise llm.LLMError("down")
    monkeypatch.setattr(planner, "build_blueprint", boom)
    assert client.post(f"/api/projects/{pid}/approve-mvp", json={"idea_id": ids[0], "reasoning": "go ahead"}).status_code == 502
    monkeypatch.setattr(planner, "build_blueprint", good)
    assert client.post(f"/api/projects/{pid}/retry-planning").status_code == 200

def test_llm_check_reports_failure_without_crashing(monkeypatch):
    def boom(*a, **k): raise llm.LLMError("no key")
    monkeypatch.setattr(llm, "complete", boom)
    r = client.get("/api/llm/check").json()
    assert r["ok"] is False and "no key" in r["error"]
    monkeypatch.setattr(llm, "complete", lambda *a, **k: '{"ok": true}')
    assert client.get("/api/llm/check").json()["ok"] is True
