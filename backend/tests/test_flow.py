import os, tempfile
d = tempfile.mkdtemp()
# The test databases are set up in conftest.py, before any module imports the app.
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from backend.schemas.ideas import ProjectIn, IdeationOutput
from backend.agents import ideation
from backend import llm
from backend.main import app
from backend.agents import research, validation, planner
from backend.schemas.validation import CRITERIA
from backend.schemas.research import ResearchResult

def fake_json(n=6):
    idea = lambda k: {"title": f"Idea {k}", "description": "d", "target_audience": "students",
                      "pros": ["p"], "cons": ["c"], "complexity": "low", "assumptions": ["a"]}
    return IdeationOutput(core_problem="x", who_experiences_it="y", why_it_matters="z",
                          ideas=[idea(k) for k in range(n)]).model_dump_json()

BODY = dict(problem_statement="Students struggle to find internships", industry="Education",
            geography="India", budget=1000, currency="USD", timeline="7 days", team_size=3,
            technical_expertise="intermediate")
client = TestClient(app)
# Every project route needs a logged-in account: the shared client logs in as one test user.
TEST_USER = client.post("/api/auth/signup", json={"email": "tester@example.com", "password": "test-pass-123"}).json()
client.headers["Authorization"] = f"Bearer {TEST_USER['token']}"

def fake_assess(idea, res, brief):
    return {"idea_id": idea["id"], "title": idea["title"], "criteria": {c: {"score": 3, "explanation": "e", "evidence_backed": False, "source_urls": []} for c in CRITERIA},
            "risks": ["r"], "feasibility_concerns": [], "business_model_weaknesses": [], "unanswered_questions": [], "experiments": [],
            "challenge": {"counterarguments": ["c"], "critical_assumptions": [], "invalidating_experiments": []}, "note": "n"}

def fake_bp(idea, res, assess, brief, decision):
    return {"problem": "p", "target_audience": "t", "value_proposition": "v", "must_have": ["m"], "should_have": [], "future": [], "excluded": [],
            "tech_stack": ["x"], "components": ["c"], "integrations": [], "dependencies": [],
            "roadmap": [{"week": 1, "goal": "g", "tasks": ["t"], "dependencies": [], "complexity": "low", "deliverables": []},
                        {"week": 3, "goal": "g2", "tasks": ["t"], "dependencies": [], "complexity": "low", "deliverables": []}],
            "interview_questions": ["q"], "customer_segments": ["s"], "experiments": [{"name": "n", "method": "m", "success_criteria": "s"}],
            "key_assumptions": ["a"], "monetization": ["m"], "acquisition_channels": ["a"], "business_risks": ["b"]}

@pytest.fixture(autouse=True)
def mock_stages(monkeypatch):
    monkeypatch.setattr(research, "research_idea", fake_research)
    monkeypatch.setattr(validation, "assess_idea", fake_assess)
    monkeypatch.setattr(planner, "build_blueprint", fake_bp)

def test_input_validation():
    with pytest.raises(ValidationError):
        ProjectIn(**{**BODY, "currency": "US"})
    assert client.post("/api/projects", json={"industry": "x"}).status_code == 422

def test_ideation_retries_on_bad_json(monkeypatch):
    outs = iter(["not json", fake_json()])
    monkeypatch.setattr(llm, "complete", lambda *a, **k: next(outs))
    assert len(ideation.generate_ideas({}).ideas) == 6

def test_ideation_fails_after_retries(monkeypatch):
    monkeypatch.setattr(llm, "complete", lambda *a, **k: "garbage")
    with pytest.raises(llm.LLMError):
        ideation.generate_ideas({})

def fake_research(idea, brief, **k):
    return ResearchResult(idea_id=idea["id"], idea_title=idea["title"], queries_used=["q"], iterations=1, competitors=[],
        claims=[], sources=[{"title": "t", "url": "https://x.com", "retrieved_at": "2026-01-01T00:00:00Z",
        "verification_status": "fetched_verified", "extracted_evidence": "e"}], missing_information=["m"], failures=[],
        duration_seconds=0.1).model_dump(mode="json")

def test_pause_resume_and_idempotency(monkeypatch):
    monkeypatch.setattr(research, "research_idea", fake_research)
    monkeypatch.setattr(llm, "complete", lambda *a, **k: fake_json())
    pid = client.post("/api/projects", json=BODY).json()["id"]
    assert client.post(f"/api/projects/{pid}/start").status_code == 202
    assert client.post(f"/api/projects/{pid}/start").status_code == 409
    st = client.get(f"/api/projects/{pid}/status").json()
    assert st["workflow_status"] == "awaiting_idea_selection" and st["paused_at"] == ["human_approval_1"]
    ids = [i["id"] for i in client.get(f"/api/projects/{pid}/ideas").json()]
    assert client.post(f"/api/projects/{pid}/approve-ideas", json={"selected_ids": ids[:4]}).status_code == 422
    assert client.post(f"/api/projects/{pid}/approve-ideas", json={"selected_ids": [9999]}).status_code == 422
    assert client.post(f"/api/projects/{pid}/approve-ideas", json={"selected_ids": ids[:2]}).status_code == 200
    rs = client.get(f"/api/projects/{pid}/research").json()
    assert len(rs) == 2 and rs[0]["sources"][0]["verification_status"] == "fetched_verified"
    assert client.get(f"/api/projects/{pid}").json()["workflow_status"] == "awaiting_mvp_direction"
    assert client.post(f"/api/projects/{pid}/approve-ideas", json={"selected_ids": ids[:2]}).status_code == 409
    assert client.get(f"/api/projects/{pid}/status").json()["paused_at"] == ["human_approval_2"]

def test_llm_failure_is_reported_and_retryable(monkeypatch):
    def boom(*a, **k): raise llm.LLMError("down")
    monkeypatch.setattr(llm, "complete", boom)
    pid = client.post("/api/projects", json=BODY).json()["id"]
    assert client.post(f"/api/projects/{pid}/start").status_code == 502
    assert client.get(f"/api/projects/{pid}").json()["workflow_status"] == "created"

def test_research_llm_failure_then_retry_resumes(monkeypatch):
    monkeypatch.setattr(llm, "complete", lambda *a, **k: fake_json())
    state = {"fail": True}
    def flaky(idea, brief, **k):
        if state["fail"]: raise llm.LLMError("down")
        return fake_research(idea, brief)
    monkeypatch.setattr(research, "research_idea", flaky)
    pid = client.post("/api/projects", json=BODY).json()["id"]
    client.post(f"/api/projects/{pid}/start")
    ids = [i["id"] for i in client.get(f"/api/projects/{pid}/ideas").json()]
    assert client.post(f"/api/projects/{pid}/approve-ideas", json={"selected_ids": ids[:1]}).status_code == 502
    assert client.post(f"/api/projects/{pid}/approve-ideas", json={"selected_ids": ids[:1]}).status_code == 409
    state["fail"] = False
    assert client.post(f"/api/projects/{pid}/retry-research").status_code == 200
    assert len(client.get(f"/api/projects/{pid}/research").json()) == 1
